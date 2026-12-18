const express = require("express");
const bcrypt = require("bcryptjs");
const {
  AppError,
  wrap,
  parse,
  text,
  email,
  z,
  id,
  hash,
  randomToken,
} = require("../lib/core");
const { cookieOptions, limiter } = require("../lib/security");
const { settings } = require("../lib/operations");
const { sendMail } = require("../lib/mail");
const { purgeAccount } = require("../lib/account");
const campaigns = require("../lib/mail-campaigns");
const { renderEmail } = require("../lib/email-template");
const mailDraft = z.object({
  audience: z.enum(["test", "user", "all", "learners", "staff"]),
  userId: z.string().max(24).optional(),
  subject: text(160),
  message: text(10000),
});
const roles = ["owner", "operator", "viewer"];
const accountFields = {
  email: 1,
  username: 1,
  firstname: 1,
  createdAt: 1,
  verifiedAt: 1,
  suspendedAt: 1,
  adminRole: 1,
  deletingAt: 1,
};
const reasonSchema = { reason: text(500) };
const actionSchema = z.object({ ...reasonSchema, password: text(200) });
const dummy = bcrypt.hashSync("admin-non-account-timing-password", 12);
const listSchema = z
  .object({
    page: z.coerce.number().int().min(1).max(10000).default(1),
    q: z.string().trim().max(120).default(""),
    status: z.string().max(30).optional(),
    type: z.string().max(30).optional(),
  })
  .strict();
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function identity(user) {
  return {
    id: String(user._id),
    name: user.username || user.firstname || user.email,
    email: user.email,
    role: user.adminRole,
  };
}
async function audited(db, req, action, target, details, work) {
  const record = await db.collection("adminAudit").insertOne({
    actor: req.admin.id,
    actorEmail: req.admin.email,
    action,
    target,
    details,
    status: "pending",
    createdAt: new Date(),
    requestId: req.requestId,
  });
  try {
    const result = await work();
    await db
      .collection("adminAudit")
      .updateOne({ _id: record.insertedId }, { $set: { status: "complete" } });
    return result;
  } catch (error) {
    await db
      .collection("adminAudit")
      .updateOne(
        { _id: record.insertedId },
        { $set: { status: "failed", code: error.code || "INTERNAL" } },
      );
    throw error;
  }
}
module.exports = function adminRoutes(db) {
  const router = express.Router();
  const origins = [
    process.env.ADMIN_URL_PROD,
    ...(process.env.NODE_ENV !== "production"
      ? [
          process.env.ADMIN_URL_DEV || "http://localhost:5175",
          "http://127.0.0.1:5175",
        ]
      : []),
  ].filter(Boolean);
  router.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (
      !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      (!req.get("origin") || !origins.includes(req.get("origin")))
    )
      return next(
        new AppError(
          403,
          "ADMIN_ORIGIN",
          "Admin origin is not allowed. Configure ADMIN_URL_PROD.",
        ),
      );
    next();
  });
  router.post(
    "/auth/signin",
    limiter(db, "admin-login", 8, 900000),
    wrap(async (req, res) => {
      const input = parse(z.object({ email, password: text(200) }), req.body);
      const user = await db.collection("users").findOne({
        $or: [{ normalizedEmail: input.email }, { email: input.email }],
      });
      const valid = await bcrypt.compare(
        input.password,
        user?.passwordHash || dummy,
      );
      if (
        !valid ||
        !roles.includes(user?.adminRole) ||
        user.suspendedAt ||
        user.deletingAt
      )
        throw new AppError(
          401,
          "ADMIN_LOGIN",
          "Email or password is incorrect, or admin access is unavailable.",
        );
      const token = randomToken(),
        csrf = randomToken();
      await db.collection("adminSessions").insertOne({
        _id: hash(token),
        owner: String(user._id),
        csrf,
        authVersion: user.authVersion || 0,
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 8 * 3600000),
      });
      res.cookie("snapsolve_admin", token, {
        ...cookieOptions(),
        maxAge: 8 * 3600000,
      });
      req.admin = identity(user);
      await audited(
        db,
        req,
        "admin.signin",
        String(user._id),
        {},
        async () => {},
      );
      res.json({ user: req.admin, csrf });
    }),
  );
  router.use(
    wrap(async (req, res, next) => {
      const session =
        req.cookies?.snapsolve_admin &&
        (await db.collection("adminSessions").findOne({
          _id: hash(req.cookies.snapsolve_admin),
          expiresAt: { $gt: new Date() },
        }));
      const user =
        session &&
        (await db.collection("users").findOne({ _id: id(session.owner) }));
      if (
        !user ||
        !roles.includes(user.adminRole) ||
        user.suspendedAt ||
        user.deletingAt ||
        (user.authVersion || 0) !== session.authVersion
      ) {
        res.clearCookie("snapsolve_admin", cookieOptions());
        throw new AppError(
          401,
          "ADMIN_SESSION",
          "Sign in to the admin console.",
        );
      }
      req.admin = identity(user);
      req.adminSession = session;
      if (
        !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
        req.get("x-csrf-token") !== session.csrf
      )
        throw new AppError(
          403,
          "CSRF",
          "Refresh the admin console before continuing.",
        );
      next();
    }),
  );
  router.use(limiter(db, "admin-console", 300, 60000));
  const operator = (req, res, next) =>
    req.admin.role === "viewer"
      ? next(new AppError(403, "ADMIN_ROLE", "Operator access is required."))
      : next();
  const owner = (req, res, next) =>
    req.admin.role !== "owner"
      ? next(new AppError(403, "ADMIN_ROLE", "Owner access is required."))
      : next();
  async function reauth(req) {
    const user = await db
      .collection("users")
      .findOne({ _id: id(req.admin.id) });
    if (!(await bcrypt.compare(req.body.password || "", user.passwordHash)))
      throw new AppError(401, "REAUTH", "Your admin password is incorrect.");
  }
  async function paged(req, collection, filter, projection) {
    const { page } = parse(listSchema, req.query);
    const [items, total] = await Promise.all([
      db
        .collection(collection)
        .find(filter, { projection })
        .sort({ _id: -1 })
        .skip((page - 1) * 25)
        .limit(25)
        .toArray(),
      db.collection(collection).countDocuments(filter),
    ]);
    return { items, total, page, pages: Math.max(1, Math.ceil(total / 25)) };
  }
  router.get("/auth/me", (req, res) =>
    res.json({ user: req.admin, csrf: req.adminSession.csrf }),
  );
  router.post(
    "/auth/signout",
    wrap(async (req, res) => {
      await db
        .collection("adminSessions")
        .deleteOne({ _id: req.adminSession._id });
      res.clearCookie("snapsolve_admin", cookieOptions());
      res.json({ message: "Signed out." });
    }),
  );
  router.get(
    "/overview",
    wrap(async (req, res) => {
      const since = new Date(Date.now() - 7 * 86400000);
      const names = ["users", "artifacts", "attempts", "classes", "sources"];
      const counts = Object.fromEntries(
        await Promise.all(
          names.map(async (name) => [
            name,
            await db.collection(name).countDocuments({}),
          ]),
        ),
      );
      const [newUsers, activeUsers, openTickets, jobs, recent, daily] =
        await Promise.all([
          db.collection("users").countDocuments({ createdAt: { $gte: since } }),
          db
            .collection("sessions")
            .distinct("owner", { expiresAt: { $gt: new Date() } }),
          db
            .collection("supportTickets")
            .countDocuments({ status: { $ne: "closed" } }),
          db
            .collection("jobs")
            .aggregate([
              {
                $match: {
                  createdAt: { $gte: new Date(Date.now() - 86400000) },
                },
              },
              { $group: { _id: "$status", count: { $sum: 1 } } },
            ])
            .toArray(),
          db
            .collection("adminAudit")
            .find(
              {},
              {
                projection: {
                  actorEmail: 1,
                  action: 1,
                  status: 1,
                  createdAt: 1,
                  target: 1,
                },
              },
            )
            .sort({ _id: -1 })
            .limit(6)
            .toArray(),
          db
            .collection("attempts")
            .aggregate([
              { $match: { createdAt: { $gte: since } } },
              {
                $group: {
                  _id: {
                    $dateToString: { format: "%Y-%m-%d", date: "$createdAt" },
                  },
                  count: { $sum: 1 },
                },
              },
              { $sort: { _id: 1 } },
            ])
            .toArray(),
        ]);
      res.json({
        counts,
        newUsers,
        activeUsers: activeUsers.length,
        openTickets,
        jobs,
        recent,
        daily,
        settings: await settings(db),
      });
    }),
  );
  router.get(
    "/users",
    wrap(async (req, res) => {
      const { q } = parse(listSchema, req.query),
        filter = {};
      if (q)
        filter.$or = [
          { email: { $regex: escapeRegex(q), $options: "i" } },
          { username: { $regex: escapeRegex(q), $options: "i" } },
        ];
      if (req.query.status === "suspended")
        filter.suspendedAt = { $exists: true };
      if (req.query.status === "admins") filter.adminRole = { $in: roles };
      res.json(await paged(req, "users", filter, accountFields));
    }),
  );
  router.get(
    "/users/:id",
    wrap(async (req, res) => {
      const user = await db
        .collection("users")
        .findOne({ _id: id(req.params.id) }, { projection: accountFields });
      if (!user) throw new AppError(404, "NOT_FOUND", "User unavailable.");
      const counts = Object.fromEntries(
        await Promise.all(
          ["artifacts", "attempts", "sources", "classes", "sessions"].map(
            async (name) => [
              name,
              await db.collection(name).countDocuments({
                owner: req.params.id,
                ...(name === "sessions"
                  ? { expiresAt: { $gt: new Date() } }
                  : {}),
              }),
            ],
          ),
        ),
      );
      res.json({ user, counts });
    }),
  );
  router.post(
    "/users/:id/action",
    operator,
    limiter(db, "admin-user-action", 30, 3600000),
    wrap(async (req, res) => {
      const input = parse(
        actionSchema.extend({
          action: z.enum(["suspend", "restore", "revoke-sessions", "delete"]),
        }),
        req.body,
      );
      await reauth(req);
      const target = await db
        .collection("users")
        .findOne({ _id: id(req.params.id) });
      if (!target) throw new AppError(404, "NOT_FOUND", "User unavailable.");
      if (target.adminRole)
        throw new AppError(
          409,
          "ADMIN_ACCOUNT",
          "Remove admin access through Team before changing this account.",
        );
      if (input.action === "delete" && req.admin.role !== "owner")
        throw new AppError(
          403,
          "ADMIN_ROLE",
          "Only owners can delete accounts.",
        );
      await audited(
        db,
        req,
        "user." + input.action,
        req.params.id,
        { reason: input.reason },
        async () => {
          if (input.action === "suspend") {
            const result = await db
              .collection("users")
              .updateOne(
                { _id: target._id, adminRole: { $exists: false } },
                { $set: { suspendedAt: new Date() }, $inc: { authVersion: 1 } },
              );
            if (!result.matchedCount)
              throw new AppError(
                409,
                "ACCOUNT_CHANGED",
                "The account changed. Refresh and retry.",
              );
          }
          if (input.action === "restore")
            await db
              .collection("users")
              .updateOne({ _id: target._id }, { $unset: { suspendedAt: "" } });
          if (input.action !== "restore") {
            await db
              .collection("sessions")
              .deleteMany({ owner: req.params.id });
            await db
              .collection("adminSessions")
              .deleteMany({ owner: req.params.id });
          }
          if (input.action === "delete") {
            await db.collection("leases").deleteOne({
              _id: req.params.id,
              expiresAt: { $lt: new Date() },
            });
            try {
              await db.collection("leases").insertOne({
                _id: req.params.id,
                expiresAt: new Date(Date.now() + 90000),
              });
            } catch (error) {
              if (error.code === 11000)
                throw new AppError(
                  409,
                  "BUSY",
                  "A study request is running. Retry shortly.",
                );
              throw error;
            }
            try {
              const result = await db
                .collection("users")
                .updateOne(
                  { _id: target._id, adminRole: { $exists: false } },
                  { $set: { deletingAt: new Date() } },
                );
              if (!result.matchedCount)
                throw new AppError(
                  409,
                  "ACCOUNT_CHANGED",
                  "The account changed. Refresh and retry.",
                );
              await purgeAccount(db, req.params.id);
            } finally {
              await db.collection("leases").deleteOne({ _id: req.params.id });
            }
          }
        },
      );
      res.json({ message: "User action completed." });
    }),
  );
  router.post(
    "/users/:id/role",
    owner,
    limiter(db, "admin-role", 10, 3600000),
    wrap(async (req, res) => {
      const input = parse(
        actionSchema.extend({ role: z.enum([...roles, "none"]) }),
        req.body,
      );
      await reauth(req);
      // Serialize role edits so concurrent requests cannot remove the last owner.
      try {
        await db
          .collection("adminLocks")
          .insertOne({ _id: "team", expiresAt: new Date(Date.now() + 30000) });
      } catch (error) {
        if (error.code === 11000)
          throw new AppError(
            409,
            "BUSY",
            "Another team change is in progress. Retry shortly.",
          );
        throw error;
      }
      try {
        const target = await db
          .collection("users")
          .findOne({ _id: id(req.params.id) });
        if (!target || target.suspendedAt || target.deletingAt)
          throw new AppError(409, "ACCOUNT", "Choose an active account.");
        if (
          target.adminRole === "owner" &&
          input.role !== "owner" &&
          (await db.collection("users").countDocuments({
            adminRole: "owner",
            suspendedAt: { $exists: false },
            deletingAt: { $exists: false },
          })) <= 1
        )
          throw new AppError(
            409,
            "LAST_OWNER",
            "Keep at least one active owner.",
          );
        await audited(
          db,
          req,
          "team.role",
          req.params.id,
          { role: input.role, reason: input.reason },
          async () => {
            const result = await db.collection("users").updateOne(
              {
                _id: target._id,
                suspendedAt: { $exists: false },
                deletingAt: { $exists: false },
              },
              input.role === "none"
                ? { $unset: { adminRole: "" } }
                : { $set: { adminRole: input.role } },
            );
            if (!result.matchedCount)
              throw new AppError(
                409,
                "ACCOUNT_CHANGED",
                "The account changed. Refresh and retry.",
              );
            await db
              .collection("adminSessions")
              .deleteMany({ owner: req.params.id });
          },
        );
        res.json({
          message: "Team access updated. Existing admin sessions were revoked.",
        });
      } finally {
        await db.collection("adminLocks").deleteOne({ _id: "team" });
      }
    }),
  );
  router.get("/settings", (req, res, next) =>
    settings(db)
      .then((value) => res.json(value))
      .catch(next),
  );
  router.patch(
    "/settings",
    owner,
    wrap(async (req, res) => {
      const input = parse(
        actionSchema.extend({
          settings: z
            .object({
              aiEnabled: z.boolean(),
              signupEnabled: z.boolean(),
              maintenanceEnabled: z.boolean(),
              maintenanceMessage: text(300),
              globalDailyLimit: z.number().int().min(1).max(100000),
              userDailyLimit: z.number().int().min(1).max(10000),
              guestDailyLimit: z.number().int().min(0).max(100),
              aiModel: z
                .string()
                .trim()
                .max(120)
                .regex(/^[a-zA-Z0-9./_-]*$/),
            })
            .strict(),
        }),
        req.body,
      );
      await reauth(req);
      await audited(
        db,
        req,
        "settings.update",
        "operations",
        {
          reason: input.reason,
          before: await settings(db),
          after: input.settings,
        },
        async () =>
          db.collection("appSettings").updateOne(
            { _id: "operations" },
            {
              $set: {
                ...input.settings,
                updatedAt: new Date(),
                updatedBy: req.admin.id,
              },
            },
            { upsert: true },
          ),
      );
      res.json({ message: "Settings are live for new requests." });
    }),
  );
  router.get(
    "/ai",
    wrap(async (req, res) => {
      const jobs = await paged(
        req,
        "jobs",
        req.query.status &&
          ["pending", "complete", "failed"].includes(req.query.status)
          ? { status: req.query.status }
          : {},
        { owner: 1, status: 1, code: 1, createdAt: 1, finishedAt: 1 },
      );
      const since = new Date(Date.now() - 7 * 86400000);
      const usage = await db
        .collection("aiEvents")
        .aggregate([
          { $match: { createdAt: { $gte: since } } },
          {
            $group: {
              _id: "$model",
              requests: { $sum: 1 },
              inputTokens: { $sum: "$inputTokens" },
              outputTokens: { $sum: "$outputTokens" },
              durationMs: { $avg: "$durationMs" },
              failures: {
                $sum: { $cond: [{ $eq: ["$status", "failed"] }, 1, 0] },
              },
            },
          },
        ])
        .toArray();
      const quota = await db.collection("limits").findOne({
        _id: hash("ai:global:" + Math.floor(Date.now() / 86400000)),
      });
      res.json({
        ...jobs,
        usage,
        dailyUsed: quota?.count || 0,
        settings: await settings(db),
        configured: Boolean(process.env.AI_API_KEY),
        retention:
          "Jobs expire after 24 hours; provider metrics after 30 days. Token counts are not billing totals.",
      });
    }),
  );
  router.get(
    "/emails",
    wrap(async (req, res) =>
      res.json({
        ...(await paged(
          req,
          "mailEvents",
          req.query.status === "failed" ? { status: "failed" } : {},
          { to: 1, subject: 1, status: 1, createdAt: 1, code: 1 },
        )),
        configured: Boolean(process.env.EMAIL_USER && process.env.EMAIL_PASS),
        sender: process.env.EMAIL_USER || null,
      }),
    ),
  );
  router.post(
    "/emails",
    operator,
    limiter(db, "admin-mail", 15, 3600000),
    wrap(async (req, res) => {
      const input = parse(
        z.object({
          userId: text(24).optional(),
          test: z.boolean().optional(),
          subject: text(160),
          message: text(10000),
          ...reasonSchema,
        }),
        req.body,
      );
      const target = input.test
        ? req.admin
        : await db.collection("users").findOne({ _id: id(input.userId || "") });
      if (!target || target.deletingAt)
        throw new AppError(404, "NOT_FOUND", "Recipient unavailable.");
      await audited(
        db,
        req,
        input.test ? "email.test" : "email.send",
        input.test ? req.admin.id : input.userId,
        { reason: input.reason, subject: input.subject },
        async () =>
          sendMail({
            to: target.email,
            subject: input.subject,
            text: input.message,
          }),
      );
      res.json({
        message:
          "Email accepted by the mail provider. Delivery is not guaranteed.",
      });
    }),
  );
  router.post(
    "/emails/preview",
    operator,
    wrap(async (req, res) => {
      const draft = parse(mailDraft, req.body);
      const bulk = ["all", "learners", "staff"].includes(draft.audience);
      if (bulk && req.admin.role !== "owner")
        throw new AppError(
          403,
          "ADMIN_ROLE",
          "Owner access is required for audience emails.",
        );
      const recipient =
        draft.audience === "user"
          ? await db
              .collection("users")
              .findOne({
                _id: id(draft.userId || ""),
                suspendedAt: { $exists: false },
                deletingAt: { $exists: false },
              })
          : null;
      if (draft.audience === "user" && !recipient)
        throw new AppError(
          404,
          "NOT_FOUND",
          "Choose an active recipient account.",
        );
      res.json({
        recipients: bulk
          ? await campaigns.recipientCount(db, draft.audience)
          : 1,
        html: renderEmail({ subject: draft.subject, text: draft.message }, true)
          .html,
      });
    }),
  );
  router.get(
    "/emails/campaigns",
    owner,
    wrap(async (req, res) => {
      const result = await paged(
        req,
        "mailCampaigns",
        {},
        {
          subject: 1,
          audience: 1,
          status: 1,
          plannedRecipients: 1,
          createdAt: 1,
        },
      );
      const groups = await db
        .collection("mailRecipients")
        .aggregate([
          {
            $match: {
              campaignId: { $in: result.items.map((item) => String(item._id)) },
            },
          },
          {
            $group: {
              _id: { campaign: "$campaignId", status: "$status" },
              count: { $sum: 1 },
            },
          },
        ])
        .toArray();
      res.json({
        ...result,
        items: result.items.map((item) => ({
          ...item,
          counts: Object.fromEntries(
            groups
              .filter((group) => group._id.campaign === String(item._id))
              .map((group) => [group._id.status, group.count]),
          ),
        })),
      });
    }),
  );
  router.get(
    "/emails/campaigns/:id",
    owner,
    wrap(async (req, res) =>
      res.json(await campaigns.campaignDetails(db, req.params.id)),
    ),
  );
  router.post(
    "/emails/campaigns",
    owner,
    limiter(db, "admin-campaign-create", 10, 3600000),
    wrap(async (req, res) => {
      const input = parse(
        mailDraft.extend({
          audience: z.enum(["all", "learners", "staff"]),
          expectedCount: z.number().int().positive(),
          requestKey: z.string().uuid(),
          ...reasonSchema,
          password: text(200),
        }),
        req.body,
      );
      await reauth(req);
      const campaign = await audited(
        db,
        req,
        "email.campaign.create",
        input.audience,
        {
          reason: input.reason,
          subject: input.subject,
          expectedCount: input.expectedCount,
        },
        () => campaigns.createCampaign(db, req.admin.id, input),
      );
      res
        .status(201)
        .json({
          campaign,
          message:
            "Campaign queued. Start sending to process the saved audience.",
        });
    }),
  );
  router.post(
    "/emails/campaigns/:id/process",
    owner,
    limiter(db, "admin-campaign-process", 60, 60000),
    wrap(async (req, res) => {
      if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS)
        throw new AppError(
          503,
          "MAIL_UNAVAILABLE",
          "Configure the backend email provider before starting this campaign.",
        );
      res.json(await campaigns.processCampaign(db, req.params.id));
    }),
  );
  router.post(
    "/emails/campaigns/:id/cancel",
    owner,
    wrap(async (req, res) => {
      const input = parse(z.object(reasonSchema), req.body);
      await audited(
        db,
        req,
        "email.campaign.cancel",
        req.params.id,
        { reason: input.reason },
        async () => {
          const result = await db
            .collection("mailCampaigns")
            .updateOne(
              {
                _id: id(req.params.id),
                status: { $in: ["preparing", "sending"] },
              },
              { $set: { status: "cancelled", finishedAt: new Date() } },
            );
          if (!result.matchedCount)
            throw new AppError(
              409,
              "CAMPAIGN_STATE",
              "The campaign already ended or is unavailable.",
            );
        },
      );
      res.json({
        message:
          "Campaign cancelled. A message already in flight may still finish.",
      });
    }),
  );
  router.get(
    "/support",
    wrap(async (req, res) =>
      res.json(
        await paged(
          req,
          "supportTickets",
          ["open", "in-progress", "closed"].includes(req.query.status)
            ? { status: req.query.status }
            : {},
          {
            name: 1,
            email: 1,
            topic: 1,
            status: 1,
            createdAt: 1,
            updatedAt: 1,
          },
        ),
      ),
    ),
  );
  router.get(
    "/support/:id",
    operator,
    wrap(async (req, res) => {
      const ticket = await db
        .collection("supportTickets")
        .findOne({ _id: id(req.params.id) });
      if (!ticket) throw new AppError(404, "NOT_FOUND", "Ticket unavailable.");
      await audited(db, req, "support.read", req.params.id, {}, async () => {});
      res.json(ticket);
    }),
  );
  router.patch(
    "/support/:id",
    operator,
    wrap(async (req, res) => {
      const input = parse(
        z.object({
          status: z.enum(["open", "in-progress", "closed"]),
          note: z.string().trim().max(2000),
          ...reasonSchema,
        }),
        req.body,
      );
      await audited(
        db,
        req,
        "support.update",
        req.params.id,
        { reason: input.reason, status: input.status },
        async () => {
          const result = await db.collection("supportTickets").updateOne(
            { _id: id(req.params.id) },
            {
              $set: { status: input.status, updatedAt: new Date() },
              $push: {
                notes: {
                  text: input.note,
                  actor: req.admin.email,
                  at: new Date(),
                },
              },
            },
          );
          if (!result.matchedCount)
            throw new AppError(404, "NOT_FOUND", "Ticket unavailable.");
        },
      );
      res.json({ message: "Ticket updated." });
    }),
  );
  router.post(
    "/support/:id/reply",
    operator,
    limiter(db, "admin-reply", 20, 3600000),
    wrap(async (req, res) => {
      const input = parse(
        z.object({ message: text(10000), ...reasonSchema }),
        req.body,
      );
      const ticket = await db
        .collection("supportTickets")
        .findOne({ _id: id(req.params.id) });
      if (!ticket) throw new AppError(404, "NOT_FOUND", "Ticket unavailable.");
      await audited(
        db,
        req,
        "support.reply",
        req.params.id,
        { reason: input.reason },
        async () => {
          await sendMail({
            to: ticket.email,
            subject: "Re: SnapSolve support: " + ticket.topic,
            text: input.message,
          });
          await db.collection("supportTickets").updateOne(
            { _id: ticket._id },
            {
              $set: { status: "in-progress", updatedAt: new Date() },
              $push: {
                replies: {
                  text: input.message,
                  actor: req.admin.email,
                  at: new Date(),
                },
              },
            },
          );
        },
      );
      res.json({ message: "Reply accepted by the mail provider." });
    }),
  );
  router.get(
    "/content",
    wrap(async (req, res) => {
      const type = ["artifacts", "sources", "shares", "classes"].includes(
        req.query.type,
      )
        ? req.query.type
        : "artifacts";
      const projection = {
        title: 1,
        kind: 1,
        owner: 1,
        createdAt: 1,
        expiresAt: 1,
        artifactId: 1,
        disabledAt: 1,
      };
      res.json({ ...(await paged(req, type, {}, projection)), type });
    }),
  );
  router.post(
    "/content/:type/:id/action",
    operator,
    wrap(async (req, res) => {
      const type = parse(z.enum(["shares", "classes"]), req.params.type);
      const input = parse(
        z.object({ action: z.enum(["disable", "restore"]), ...reasonSchema }),
        req.body,
      );
      await audited(
        db,
        req,
        type + "." + input.action,
        req.params.id,
        { reason: input.reason },
        async () => {
          const result =
            type === "shares"
              ? await db.collection(type).deleteOne({ _id: id(req.params.id) })
              : await db
                  .collection(type)
                  .updateOne(
                    { _id: id(req.params.id) },
                    input.action === "disable"
                      ? { $set: { disabledAt: new Date() } }
                      : { $unset: { disabledAt: "" } },
                  );
          if (!(result.deletedCount || result.matchedCount))
            throw new AppError(404, "NOT_FOUND", "Record unavailable.");
        },
      );
      res.json({
        message:
          type === "shares" ? "Public link revoked." : "Class access updated.",
      });
    }),
  );
  router.get(
    "/audit",
    wrap(async (req, res) =>
      res.json(
        await paged(
          req,
          "adminAudit",
          {},
          {
            actorEmail: 1,
            actor: 1,
            action: 1,
            target: 1,
            status: 1,
            details: 1,
            createdAt: 1,
            requestId: 1,
          },
        ),
      ),
    ),
  );
  router.get(
    "/sessions",
    owner,
    wrap(async (req, res) => {
      const result = await paged(
        req,
        "adminSessions",
        { expiresAt: { $gt: new Date() } },
        { owner: 1, createdAt: 1, expiresAt: 1 },
      );
      const users = await db
        .collection("users")
        .find(
          { _id: { $in: result.items.map((item) => id(item.owner)) } },
          { projection: { email: 1 } },
        )
        .toArray();
      res.json({
        ...result,
        items: result.items.map((item) => ({
          ...item,
          email:
            users.find((user) => String(user._id) === item.owner)?.email ||
            "Deleted account",
          current: item._id === req.adminSession._id,
        })),
      });
    }),
  );
  router.post(
    "/sessions/:id/revoke",
    owner,
    wrap(async (req, res) => {
      const input = parse(actionSchema, req.body);
      await reauth(req);
      const tokenHash = parse(
        z.string().regex(/^[a-f0-9]{64}$/),
        req.params.id,
      );
      await audited(
        db,
        req,
        "session.revoke",
        tokenHash.slice(0, 12),
        { reason: input.reason },
        async () =>
          db.collection("adminSessions").deleteOne({ _id: tokenHash }),
      );
      res.json({ message: "Admin session revoked." });
    }),
  );
  router.get(
    "/system",
    wrap(async (req, res) => {
      let database = "unavailable";
      try {
        await db.command({ ping: 1 });
        database = "connected";
      } catch {}
      const counts = Object.fromEntries(
        await Promise.all(
          [
            "assets.files",
            "sessions",
            "adminSessions",
            "shares",
            "supportTickets",
          ].map(async (name) => [
            name,
            await db.collection(name).countDocuments({}),
          ]),
        ),
      );
      const storage = await db
        .collection("assets.files")
        .aggregate([{ $group: { _id: null, bytes: { $sum: "$length" } } }])
        .toArray();
      res.json({
        database,
        node: process.version,
        environment: process.env.NODE_ENV || "development",
        aiConfigured: Boolean(process.env.AI_API_KEY && process.env.AI_MODEL),
        emailConfigured: Boolean(
          process.env.EMAIL_USER && process.env.EMAIL_PASS,
        ),
        adminOriginConfigured: Boolean(process.env.ADMIN_URL_PROD),
        counts,
        imageBytes: storage[0]?.bytes || 0,
        checkedAt: new Date(),
        plan: "Free beta",
        maintenance: await settings(db),
        recentErrors: await db
          .collection("requestEvents")
          .find(
            {},
            {
              projection: {
                code: 1,
                status: 1,
                method: 1,
                route: 1,
                requestId: 1,
                createdAt: 1,
              },
            },
          )
          .sort({ _id: -1 })
          .limit(20)
          .toArray(),
      });
    }),
  );
  return router;
};
