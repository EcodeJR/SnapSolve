require("dotenv").config({
  path: require("node:path").resolve(__dirname, "../.env"),
});
const {
  connectToDatabase,
  closeDatabase,
  ensureIndexes,
} = require("../db/mongodb");
async function run() {
  const args = process.argv.slice(2),
    value = (flag) => args[args.indexOf(flag) + 1];
  const address = args.includes("--email")
    ? (value("--email") || "").trim().toLowerCase()
    : "";
  if (!address || address.startsWith("--"))
    throw new Error(
      "Usage: node scripts/admin-access.js --email YOUR_ACCOUNT [--apply]",
    );
  const db = await connectToDatabase();
  if (args.includes("--database") && value("--database") !== db.databaseName)
    throw new Error(
      "The optional --database value does not match the configured backend database.",
    );
  console.info("Using configured backend database: " + db.databaseName);
  const user = await db
    .collection("users")
    .findOne({ $or: [{ normalizedEmail: address }, { email: address }] });
  if (!user || user.suspendedAt || user.deletingAt || !user.passwordHash)
    throw new Error("Create an active password account in SnapSolve first.");
  if (!args.includes("--apply")) {
    console.info(
      "Dry run: this existing account would receive owner access. Add --apply to confirm.",
    );
    return;
  }
  await ensureIndexes(db);
  const audit = await db.collection("adminAudit").insertOne({
    actor: "bootstrap-cli",
    action: "team.bootstrap",
    target: String(user._id),
    status: "pending",
    createdAt: new Date(),
  });
  await db
    .collection("users")
    .updateOne({ _id: user._id }, { $set: { adminRole: "owner" } });
  await db
    .collection("adminAudit")
    .updateOne({ _id: audit.insertedId }, { $set: { status: "complete" } });
  console.info(
    "Owner access granted. Sign in to the admin app using the existing account password.",
  );
}
run()
  .catch((error) => {
    console.error(
      error.message.replace(/mongodb(?:\+srv)?:\/\/\S+/gi, "[redacted]"),
    );
    process.exitCode = 1;
  })
  .finally(closeDatabase);
