const { AppError, hash, randomToken, id } = require("./core");
const cookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
});
async function issueSession(db, res, user) {
  const token = randomToken(),
    csrf = randomToken();
  await db.collection("sessions").insertOne({
    _id: hash(token),
    owner: String(user._id),
    authVersion: user.authVersion || 0,
    csrf,
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + 3 * 86400000),
  });
  res.cookie("snapsolve_session", token, {
    ...cookieOptions(),
    maxAge: 3 * 86400000,
  });
  return csrf;
}
function publicUser(user) {
  return {
    id: String(user._id),
    name: user.username || user.firstname || "Learner",
    email: user.email,
    verified: Boolean(user.verifiedAt),
    preferences: user.preferences || {},
  };
}
function security(db, origins) {
  return async (req, res, next) => {
    try {
      const mutates = !["GET", "HEAD", "OPTIONS"].includes(req.method);
      if (mutates && req.get("origin") && !origins.includes(req.get("origin")))
        throw new AppError(403, "ORIGIN", "Request origin is not allowed.");
      const token = req.cookies?.snapsolve_session;
      if (token) {
        const session = await db
          .collection("sessions")
          .findOne({ _id: hash(token), expiresAt: { $gt: new Date() } });
        const account = session
          ? await db
              .collection("users")
              .findOne(
                { _id: id(session.owner) },
                {
                  projection: { authVersion: 1, deletingAt: 1, suspendedAt: 1 },
                },
              )
          : null;
        if (
          !session ||
          !account ||
          account.deletingAt ||
          account.suspendedAt ||
          (account.authVersion || 0) !== (session.authVersion || 0)
        ) {
          res.clearCookie("snapsolve_session", cookieOptions());
          throw new AppError(
            401,
            "SESSION_EXPIRED",
            "Your session expired. Sign in again.",
          );
        }
        req.session = session;
        req.owner = session.owner;
        if (mutates && req.get("x-csrf-token") !== session.csrf)
          throw new AppError(
            403,
            "CSRF",
            "Refresh this page before continuing.",
          );
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}
const requireUser = (req, res, next) =>
  req.owner
    ? next()
    : next(
        new AppError(
          401,
          "AUTH_REQUIRED",
          "Sign in to save and reopen your work.",
        ),
      );
async function consume(db, scope, limit, windowMs) {
  const window = Math.floor(Date.now() / windowMs),
    key = hash(scope + ":" + window),
    expiresAt = new Date((window + 1) * windowMs);
  let result;
  try {
    result = await db
      .collection("limits")
      .findOneAndUpdate(
        { _id: key },
        { $inc: { count: 1 }, $setOnInsert: { expiresAt } },
        { upsert: true, returnDocument: "after" },
      );
  } catch (error) {
    if (error.code !== 11000) throw error;
    result = await db
      .collection("limits")
      .findOneAndUpdate(
        { _id: key },
        { $inc: { count: 1 } },
        { returnDocument: "after" },
      );
  }
  if (result.count > limit)
    throw new AppError(
      429,
      "RATE_LIMIT",
      "Limit reached. Try again after " + expiresAt.toISOString() + ".",
    );
  return { used: result.count, limit, resetsAt: expiresAt };
}
const limiter = (db, name, limit, windowMs) => async (req, res, next) => {
  try {
    await consume(db, name + ":" + req.ip, limit, windowMs);
    next();
  } catch (error) {
    next(error);
  }
};
async function withGeneration(db, req, res, work) {
  const operations = require("./operations");
  const config = await operations.settings(db);
  if (config.maintenanceEnabled || !config.aiEnabled)
    throw new AppError(
      503,
      "SERVICE_PAUSED",
      config.maintenanceEnabled
        ? config.maintenanceMessage
        : "Study generation is temporarily paused. Saved work remains available.",
    );
  const identity =
    req.owner || "guest:" + hash(req.ip + process.env.JWT_SECRET_KEY);
  const key = req.get("idempotency-key");
  if (!key || !/^[\w-]{16,80}$/.test(key))
    throw new AppError(400, "REQUEST_ID", "A valid request ID is required.");
  const jobId = hash(identity + ":" + req.path + ":" + key);
  const fingerprint = hash(
    JSON.stringify(req.body) + (req.file ? hash(req.file.buffer) : ""),
  );
  const existing = await db.collection("jobs").findOne({ _id: jobId });
  if (existing) {
    if (existing.fingerprint !== fingerprint)
      throw new AppError(
        409,
        "REQUEST_CHANGED",
        "Use a new request ID for changed input.",
      );
    if (existing.status === "complete") return res.json(existing.result);
    if (existing.status === "failed")
      throw new AppError(
        409,
        "RETRY_REQUIRED",
        "This request failed. Retry with a new request ID.",
      );
    throw new AppError(
      409,
      "IN_PROGRESS",
      "This request is still being processed.",
    );
  }
  try {
    await db.collection("jobs").insertOne({
      _id: jobId,
      fingerprint,
      owner: identity,
      status: "pending",
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 86400000),
    });
  } catch (error) {
    if (error.code === 11000)
      throw new AppError(
        409,
        "IN_PROGRESS",
        "This request is already processing.",
      );
    throw error;
  }
  let lease = false;
  try {
    try {
      await db
        .collection("leases")
        .insertOne({ _id: identity, expiresAt: new Date(Date.now() + 90000) });
      lease = true;
    } catch (error) {
      if (error.code === 11000) {
        await db
          .collection("leases")
          .deleteOne({ _id: identity, expiresAt: { $lt: new Date() } });
        throw new AppError(
          429,
          "BUSY",
          "Wait for your current request to finish, then retry.",
        );
      }
      throw error;
    }
    if (
      req.owner &&
      !(await db
        .collection("users")
        .findOne({
          _id: id(req.owner),
          deletingAt: { $exists: false },
          suspendedAt: { $exists: false },
        }))
    )
      throw new AppError(
        401,
        "SESSION_EXPIRED",
        "Your session has expired. Sign in again.",
      );
    await consume(db, "ai:global", config.globalDailyLimit, 86400000);
    await consume(
      db,
      "ai:" + identity,
      req.owner ? config.userDailyLimit : config.guestDailyLimit,
      86400000,
    );
    if (req.owner) await consume(db, "ai:ip:" + req.ip, 150, 86400000);
    const result = await operations.context.run({ db, config }, work);
    await db
      .collection("jobs")
      .updateOne(
        { _id: jobId },
        { $set: { status: "complete", result, finishedAt: new Date() } },
      );
    res.json(result);
  } catch (error) {
    await db.collection("jobs").updateOne(
      { _id: jobId },
      {
        $set: {
          status: "failed",
          code: error.code || "INTERNAL",
          finishedAt: new Date(),
        },
      },
    );
    throw error;
  } finally {
    if (lease) await db.collection("leases").deleteOne({ _id: identity });
  }
}
module.exports = {
  cookieOptions,
  issueSession,
  publicUser,
  security,
  requireUser,
  consume,
  limiter,
  withGeneration,
};
