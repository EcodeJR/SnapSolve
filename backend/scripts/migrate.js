require("dotenv").config();
const { GridFSBucket, ObjectId } = require("mongodb");
const {
  connectToDatabase,
  closeDatabase,
  ensureIndexes,
} = require("../db/mongodb");
function recordDate(record) {
  for (const value of [record.createdAt, record.timestamp]) {
    if (value == null) continue;
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isFinite(date.getTime())) return date;
  }
  return record._id instanceof ObjectId ? record._id.getTimestamp() : null;
}
async function migrate(db, { apply = false } = {}) {
  const report = { apply, users: 0, artifacts: 0, duplicateEmails: [] },
    seen = new Set();
  const users = await db.collection("users").find({}).toArray();
  for (const user of users) {
    const normalized =
      typeof user.email === "string" ? user.email.trim().toLowerCase() : null;
    if (!normalized) continue;
    if (seen.has(normalized)) report.duplicateEmails.push(normalized);
    seen.add(normalized);
  }
  if (report.duplicateEmails.length)
    throw new Error(
      "Duplicate normalized emails found. Resolve account ownership before applying migration. No accounts were changed.",
    );
  const bucket = new GridFSBucket(db, { bucketName: "assets" });
  for (const user of users) {
    if (typeof user.email !== "string") continue;
    report.users++;
    if (apply)
      await db.collection("users").updateOne(
        { _id: user._id },
        {
          $set: { normalizedEmail: user.email.trim().toLowerCase() },
          $unset: { resetToken: "", resetTokenExpiry: "" },
        },
      );
  }
  async function save(record) {
    report.artifacts++;
    if (apply)
      await db
        .collection("artifacts")
        .updateOne(
          { _id: record._id },
          { $setOnInsert: record },
          { upsert: true },
        );
  }
  for await (const document of db.collection("Documents").find({})) {
    await save({
      _id: document._id,
      owner: String(document.userId),
      kind: "writing",
      title: (document.textContent || "Legacy writing").slice(0, 80),
      payload: {
        original: document.textContent || "",
        revised: document.correctedText || document.textContent || "",
        summary: "Imported legacy feedback. Review before using.",
        suggestions: [],
        legacySuggestions: document.suggestions || [],
      },
      createdAt: recordDate(document),
      updatedAt: recordDate(document),
      legacySource: "Documents",
      schemaVersion: 1,
    });
  }
  for await (const guide of db.collection("StudyGuides").find({})) {
    await save({
      _id: guide._id,
      owner: String(guide.userId),
      kind: "study",
      title: guide.topic || "Legacy guide",
      payload: {
        topic: guide.topic,
        studyNotes: guide.studyNotes || "",
        resources: [],
        quiz: Array.isArray(guide.quiz) ? guide.quiz : [],
        verification: "Legacy AI material — not checked for filler questions",
      },
      createdAt: recordDate(guide),
      updatedAt: recordDate(guide),
      legacySource: "StudyGuides",
      schemaVersion: 1,
    });
  }
  for await (const history of db.collection("Chat_History").find({})) {
    for (const message of history.messages || []) {
      const legacyId =
        message._id instanceof ObjectId
          ? message._id
          : new ObjectId(
              require("../lib/core")
                .hash(String(history._id) + ":" + JSON.stringify(message))
                .slice(0, 24),
            );
      const existing = await db
        .collection("artifacts")
        .findOne({ _id: legacyId });
      if (existing) continue;
      let assetId;
      if (apply && message.imageId) {
        const old = await db
          .collection("Solutions")
          .findOne({ _id: message.imageId });
        if (old?.image) {
          try {
            const buffer = await require("sharp")(
              Buffer.from(old.image, "base64"),
              { limitInputPixels: 20000000 },
            )
              .rotate()
              .jpeg({ quality: 85 })
              .toBuffer();
            const stream = bucket.openUploadStream("legacy-question.jpg", {
              metadata: {
                owner: String(history.userId),
                createdAt: recordDate(message),
                pending: false,
              },
            });
            await new Promise((resolve, reject) => {
              stream.on("finish", resolve);
              stream.on("error", reject);
              stream.end(buffer);
            });
            assetId = String(stream.id);
          } catch {
            throw new Error(
              "A legacy image could not be imported. Source records are preserved; inspect the image before retrying.",
            );
          }
        }
      }
      await save({
        _id: legacyId,
        owner: String(history.userId),
        kind: message.type === "image" ? "problem" : "note",
        title: (message.title || message.message || "Legacy note").slice(
          0,
          100,
        ),
        payload:
          message.type === "image"
            ? {
                problem: message.message || "",
                explanation: message.botResponse || "",
                answer: "See legacy explanation",
                steps: [],
                hints: [],
                verification: "Legacy AI explanation — unverified",
              }
            : {
                content: message.botResponse || "",
                question: message.message || "",
              },
        ...(assetId ? { assetId } : {}),
        createdAt: recordDate(message),
        updatedAt: recordDate(message),
        legacySource: "Chat_History",
        schemaVersion: 1,
      });
    }
  }
  if (apply) await ensureIndexes(db);
  return report;
}
if (require.main === module)
  (async () => {
    const apply = process.argv.includes("--apply"),
      target = process.argv
        .find((value) => value.startsWith("--database="))
        ?.slice(11);
    if (apply && (!target || target !== process.env.MONGODB_DB))
      throw new Error(
        "Apply requires --database=NAME exactly matching explicit MONGODB_DB. Take a backup first.",
      );
    const db = await connectToDatabase();
    console.log(JSON.stringify(await migrate(db, { apply }), null, 2));
  })()
    .catch((error) => {
      console.error(
        error.message.replace(/mongodb(?:\+srv)?:\/\/\S+/gi, "[redacted]"),
      );
      process.exitCode = 1;
    })
    .finally(closeDatabase);
module.exports = { migrate, recordDate };
