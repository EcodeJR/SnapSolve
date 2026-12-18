require("dotenv").config();
const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const helmet = require("helmet");
const { randomUUID } = require("node:crypto");
const { AppError, assertConfig } = require("./lib/core");
const { security } = require("./lib/security");
const {
  connectToDatabase,
  ensureIndexes,
  closeDatabase,
} = require("./db/mongodb");
function createApp(db) {
  const app = express();
  const origins = [
    process.env.FRONTEND_URL_DEV || "http://localhost:5173",
    process.env.FRONTEND_URL_PROD,
  ].filter(Boolean);
  app.disable("x-powered-by");
  if (process.env.TRUST_PROXY_HOPS)
    app.set("trust proxy", Number(process.env.TRUST_PROXY_HOPS));
  app.use((req, res, next) => {
    req.requestId = randomUUID();
    res.set("X-Request-ID", req.requestId);
    res.set("Cache-Control", "no-store");
    next();
  });
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) =>
        callback(null, !origin || origins.includes(origin)),
      credentials: true,
      allowedHeaders: ["Content-Type", "X-CSRF-Token", "Idempotency-Key"],
      exposedHeaders: ["X-Request-ID"],
    }),
  );
  app.get("/health/live", (req, res) => res.json({ status: "ok" }));
  app.get("/health/ready", async (req, res) => {
    try {
      await db.command({ ping: 1 });
      res.json({
        status: "ready",
        aiConfigured: Boolean(process.env.AI_API_KEY && process.env.AI_MODEL),
      });
    } catch {
      res.status(503).json({ status: "unavailable" });
    }
  });
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());
  app.use(security(db, origins));
  app.use("/auth", require("./routes/auth")(db));
  app.use("/main", require("./routes/index")(db));
  app.use("/main/classes", require("./routes/classes")(db));
  app.use((req, res, next) =>
    next(new AppError(404, "NOT_FOUND", "Endpoint unavailable.")),
  );
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    const status =
      error.status ||
      (error.code === "LIMIT_FILE_SIZE"
        ? 413
        : error.name === "MulterError"
          ? 400
          : 500);
    const safe = error instanceof AppError;
    const message = safe
      ? error.message
      : status === 413
        ? "Image or request is too large."
        : status === 400
          ? "Invalid request."
          : "The service could not complete this request. Please retry.";
    console.warn(
      JSON.stringify({
        event: "request_failed",
        requestId: req.requestId,
        code: safe ? error.code : error.code || "INTERNAL",
        status,
      }),
    );
    res.status(status).json({
      error: {
        code: safe ? error.code : "REQUEST_FAILED",
        message,
        requestId: req.requestId,
      },
    });
  });
  return app;
}
let hostedApp;
async function handler(req, res) {
  req.url = req.url.replace(/^\/api(?=\/)/, "");
  try {
    assertConfig();
    if (!hostedApp) {
      const db = await connectToDatabase();
      await ensureIndexes(db);
      hostedApp = createApp(db);
    }
    return hostedApp(req, res);
  } catch {
    res.statusCode = 503;
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify({
        error: {
          code: "STARTUP",
          message: "Service configuration is unavailable.",
        },
      }),
    );
  }
}
if (require.main === module) {
  (async () => {
    assertConfig();
    const db = await connectToDatabase();
    await ensureIndexes(db);
    const server = createApp(db).listen(process.env.PORT || 3000, () =>
      console.info("SnapSolve listening"),
    );
    process.on("SIGTERM", () =>
      server.close(async () => {
        await closeDatabase();
        process.exit(0);
      }),
    );
  })().catch((error) => {
    console.error(
      "Startup failed: " +
        error.message.replace(/mongodb(?:\+srv)?:\/\/\S+/gi, "[redacted]"),
    );
    process.exitCode = 1;
  });
}
module.exports = handler;
module.exports.createApp = createApp;
