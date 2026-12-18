const crypto = require("node:crypto");
const { ObjectId } = require("mongodb");
const { z } = require("zod");
class AppError extends Error {
  constructor(status, code, message) {
    super(message);
    Object.assign(this, { status, code });
  }
}
const wrap = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
const hash = (value) => crypto.createHash("sha256").update(value).digest("hex");
const randomToken = () => crypto.randomBytes(32).toString("hex");
const id = (value) => {
  if (typeof value !== "string" || !/^[a-f\d]{24}$/i.test(value))
    throw new AppError(400, "INVALID_ID", "Invalid item ID.");
  return new ObjectId(value);
};
const text = (max = 6000) => z.string().trim().min(1).max(max);
const email = z.string().trim().toLowerCase().email().max(254);
const password = z
  .string()
  .min(12)
  .max(72)
  .refine((value) => Buffer.byteLength(value) <= 72, "Use at most 72 bytes.");
function parse(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success)
    throw new AppError(
      400,
      "INVALID_INPUT",
      result.error.issues
        .map(
          (issue) => (issue.path.join(".") || "Input") + ": " + issue.message,
        )
        .join(" "),
    );
  return result.data;
}
async function owned(db, collection, value, owner) {
  const record = await db
    .collection(collection)
    .findOne({ _id: id(value), owner });
  if (!record)
    throw new AppError(404, "NOT_FOUND", "This item is unavailable.");
  return record;
}
function assertConfig(env = process.env) {
  if (
    !env.JWT_SECRET_KEY ||
    env.JWT_SECRET_KEY.length < 32 ||
    /your_secret|replace-with|changeme/i.test(env.JWT_SECRET_KEY)
  )
    throw new Error(
      "JWT_SECRET_KEY must contain at least 32 characters and must not be a placeholder.",
    );
  if (!env.MONGODB_URI) throw new Error("MONGODB_URI is required.");
  if (env.AI_API_KEY && !env.AI_MODEL)
    throw new Error("AI_MODEL is required when AI_API_KEY is set.");
  if (env.NODE_ENV === "production" && !env.FRONTEND_URL_PROD)
    throw new Error("FRONTEND_URL_PROD is required in production.");
}
module.exports = {
  AppError,
  wrap,
  hash,
  randomToken,
  id,
  text,
  email,
  password,
  parse,
  owned,
  assertConfig,
  z,
};
