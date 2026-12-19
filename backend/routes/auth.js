const express = require("express");
const bcrypt = require("bcryptjs");
const {
  AppError,
  wrap,
  parse,
  text,
  email,
  password,
  z,
  hash,
  randomToken,
  id,
} = require("../lib/core");
const {
  issueSession,
  publicUser,
  cookieOptions,
  requireUser,
  limiter,
} = require("../lib/security");
const { sendMail } = require("../lib/mail");
const dummyPasswordHash = bcrypt.hashSync(
  "non-account-password-for-timing-only",
  12,
);
module.exports = function authRoutes(db) {
  const router = express.Router();
  router.post(
    "/signup",
    limiter(db, "signup", 8, 3600000),
    wrap(async (req, res) => {
      const config = await require("../lib/operations").settings(db);
      if (!config.signupEnabled || config.maintenanceEnabled)
        throw new AppError(
          503,
          "SIGNUP_PAUSED",
          "Account creation is temporarily paused. Please try again later.",
        );
      const input = parse(
        z.object({ email, password, username: text(60).optional() }),
        req.body,
      );
      const existing = await db.collection("users").findOne({
        $or: [{ normalizedEmail: input.email }, { email: input.email }],
      });
      if (existing)
        throw new AppError(
          409,
          "SIGNUP_UNAVAILABLE",
          "Unable to create this account. Try signing in or recovering access.",
        );
      const user = {
        email: input.email,
        normalizedEmail: input.email,
        username: input.username || input.email.split("@")[0],
        passwordHash: await bcrypt.hash(input.password, 12),
        createdAt: new Date(),
        preferences: { onboarding: { version: 1, status: "new", step: 0 } },
      };
      try {
        user._id = (await db.collection("users").insertOne(user)).insertedId;
      } catch (error) {
        if (error.code === 11000)
          throw new AppError(
            409,
            "SIGNUP_UNAVAILABLE",
            "Unable to create this account. Try signing in.",
          );
        throw error;
      }
      const csrf = await issueSession(db, res, user);
      // Await delivery inside the hosted request; a failed welcome email must
      // never turn an already-created account into a failed signup.
      try {
        await sendMail(require("../lib/welcome-email").welcomeMessage(user));
      } catch {
        console.warn(
          JSON.stringify({
            event: "welcome_delivery_failed",
            requestId: req.requestId,
          }),
        );
      }
      res.status(201).json({ user: publicUser(user), csrf });
    }),
  );
  router.post(
    "/signin",
    limiter(db, "signin", 15, 900000),
    wrap(async (req, res) => {
      const input = parse(
        z.object({ email, password: z.string().min(1).max(200) }),
        req.body,
      );
      const user = await db.collection("users").findOne({
        $or: [{ normalizedEmail: input.email }, { email: input.email }],
      });
      const valid = await bcrypt.compare(
        input.password,
        user?.passwordHash || dummyPasswordHash,
      );
      if (!user || !valid)
        throw new AppError(
          401,
          "INVALID_CREDENTIALS",
          "Email or password is incorrect.",
        );
      if (user.suspendedAt)
        throw new AppError(
          403,
          "ACCOUNT_SUSPENDED",
          "This account is suspended. Contact support for help.",
        );
      if (user.deletingAt)
        throw new AppError(
          409,
          "DELETION_PENDING",
          "Account deletion is in progress. Contact support.",
        );
      await db
        .collection("users")
        .updateOne(
          { _id: user._id },
          { $set: { normalizedEmail: input.email } },
        );
      const csrf = await issueSession(db, res, user);
      res.json({ user: publicUser(user), csrf });
    }),
  );
  router.get(
    "/me",
    wrap(async (req, res) => {
      if (!req.owner) return res.json({ user: null, csrf: null });
      const user = await db.collection("users").findOne({ _id: id(req.owner) });
      if (!user || user.deletingAt)
        throw new AppError(401, "SESSION_EXPIRED", "Sign in again.");
      res.json({ user: publicUser(user), csrf: req.session.csrf });
    }),
  );
  router.post(
    "/logout",
    wrap(async (req, res) => {
      if (req.session)
        await db.collection("sessions").deleteOne({ _id: req.session._id });
      res.clearCookie("snapsolve_session", cookieOptions());
      res.json({ message: "Signed out." });
    }),
  );
  router.post(
    "/logout-all",
    requireUser,
    wrap(async (req, res) => {
      await db
        .collection("users")
        .updateOne({ _id: id(req.owner) }, { $inc: { authVersion: 1 } });
      await db.collection("sessions").deleteMany({ owner: req.owner });
      res.clearCookie("snapsolve_session", cookieOptions());
      res.json({ message: "All sessions revoked." });
    }),
  );
  router.post(
    "/forgot-password",
    limiter(db, "recovery", 5, 900000),
    wrap(async (req, res) => {
      const input = parse(z.object({ email }), req.body);
      const user = await db.collection("users").findOne({
        $or: [{ normalizedEmail: input.email }, { email: input.email }],
      });
      if (user) {
        const token = randomToken();
        await db.collection("users").updateOne(
          { _id: user._id },
          {
            $set: {
              resetHash: hash(token),
              resetExpiry: new Date(Date.now() + 3600000),
            },
            $unset: { resetToken: "", resetTokenExpiry: "" },
          },
        );
        const base =
          process.env.FRONTEND_URL_PROD ||
          process.env.FRONTEND_URL_DEV ||
          "http://localhost:5173";
        await sendMail({
          to: user.email,
          subject: "Reset your SnapSolve password",
          action: {
            label: "Reset my password",
            url: base + "/reset-password/" + token,
          },
          text:
            "Use this one-time link within one hour: " +
            base +
            "/reset-password/" +
            token +
            "\nIf you did not request this, ignore this email.",
        }).catch(() =>
          console.warn(
            JSON.stringify({
              event: "recovery_delivery_failed",
              requestId: req.requestId,
            }),
          ),
        );
      }
      res.json({
        message:
          "If this address has an account, a reset link will arrive shortly. Check your spam folder too.",
      });
    }),
  );
  router.post(
    "/reset-password/:token",
    limiter(db, "reset", 10, 900000),
    wrap(async (req, res) => {
      const input = parse(z.object({ password }), req.body);
      if (!/^[a-f\d]{64}$/.test(req.params.token))
        throw new AppError(
          400,
          "INVALID_RESET",
          "This link is expired or already used. Request a new one.",
        );
      const passwordHash = await bcrypt.hash(input.password, 12);
      const user = await db.collection("users").findOneAndUpdate(
        {
          resetHash: hash(req.params.token),
          resetExpiry: { $gt: new Date() },
        },
        {
          $set: { passwordHash },
          $inc: { authVersion: 1 },
          $unset: { resetHash: "", resetExpiry: "" },
        },
        { returnDocument: "after" },
      );
      if (!user)
        throw new AppError(
          400,
          "INVALID_RESET",
          "This link is expired or already used. Request a new one.",
        );
      await db.collection("sessions").deleteMany({ owner: String(user._id) });
      res.clearCookie("snapsolve_session", cookieOptions());
      res.json({
        message: "Password updated. Sign in with your new password.",
      });
    }),
  );
  router.post(
    "/verification",
    requireUser,
    limiter(db, "verification", 3, 3600000),
    wrap(async (req, res) => {
      const token = randomToken();
      const user = await db.collection("users").findOneAndUpdate(
        { _id: id(req.owner) },
        {
          $set: {
            verificationHash: hash(token),
            verificationExpiry: new Date(Date.now() + 86400000),
          },
        },
        { returnDocument: "after" },
      );
      const base =
        process.env.FRONTEND_URL_PROD ||
        process.env.FRONTEND_URL_DEV ||
        "http://localhost:5173";
      await sendMail({
        to: user.email,
        subject: "Verify your SnapSolve email",
        action: {
          label: "Verify my email",
          url: base + "/verify-email/" + token,
        },
        text: "Verify within 24 hours: " + base + "/verify-email/" + token,
      });
      res.json({ message: "Verification email sent." });
    }),
  );
  router.post(
    "/verify",
    limiter(db, "verify", 10, 900000),
    wrap(async (req, res) => {
      const { token } = parse(
        z.object({ token: z.string().regex(/^[a-f\d]{64}$/) }),
        req.body,
      );
      const result = await db.collection("users").updateOne(
        {
          verificationHash: hash(token),
          verificationExpiry: { $gt: new Date() },
        },
        {
          $set: { verifiedAt: new Date() },
          $unset: { verificationHash: "", verificationExpiry: "" },
        },
      );
      if (!result.modifiedCount)
        throw new AppError(
          400,
          "INVALID_VERIFICATION",
          "Verification link expired or already used.",
        );
      res.json({ message: "Email verified. You can continue studying." });
    }),
  );
  return router;
};
