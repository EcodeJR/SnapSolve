const { MongoClient } = require("mongodb");
let connection;
let client;
async function connectToDatabase() {
  if (!connection) {
    client = new MongoClient(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 8000,
      maxPoolSize: 10,
    });
    connection = client
      .connect()
      .then(() => client.db(process.env.MONGODB_DB || "Snapsolve"))
      .catch(async (error) => {
        connection = undefined;
        await client.close().catch(() => {});
        throw error;
      });
  }
  return connection;
}
async function closeDatabase() {
  if (client) await client.close();
  connection = undefined;
}
async function ensureIndexes(db) {
  await Promise.all([
    db.collection("users").createIndex(
      { normalizedEmail: 1 },
      {
        unique: true,
        partialFilterExpression: { normalizedEmail: { $type: "string" } },
      },
    ),
    ...[
      "sessions",
      "limits",
      "leases",
      "jobs",
      "adminSessions",
      "adminLocks",
      "mailEvents",
      "aiEvents",
      "supportTickets",
      "requestEvents",
    ].map((name) =>
      db
        .collection(name)
        .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    ),
    ...[
      "artifacts",
      "attempts",
      "quizAttempts",
      "reviews",
      "subjects",
      "sources",
      "mistakes",
      "conversations",
    ].map((name) =>
      db.collection(name).createIndex({ owner: 1, createdAt: -1, _id: -1 }),
    ),
    db
      .collection("messages")
      .createIndex({ owner: 1, conversationId: 1, createdAt: 1 }),
    db.collection("reviews").createIndex({ owner: 1, dueAt: 1 }),
    db.collection("adminAudit").createIndex({ createdAt: -1 }),
    db.collection("supportTickets").createIndex({ status: 1, createdAt: -1 }),
    db.collection("classes").createIndex({ codeHash: 1 }, { unique: true }),
    db
      .collection("memberships")
      .createIndex({ owner: 1, classId: 1 }, { unique: true }),
    db
      .collection("submissions")
      .createIndex({ owner: 1, assignmentId: 1 }, { unique: true }),
    db.collection("attempts").createIndex(
      { owner: 1, clientId: 1 },
      {
        unique: true,
        partialFilterExpression: { clientId: { $type: "string" } },
      },
    ),
    db
      .collection("quizAttempts")
      .createIndex({ owner: 1, clientId: 1 }, { unique: true }),
    db.collection("shares").createIndex({ tokenHash: 1 }, { unique: true }),
    db
      .collection("shares")
      .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ]);
}
module.exports = { connectToDatabase, closeDatabase, ensureIndexes };
