const { GridFSBucket } = require("mongodb");
const { id } = require("./core");
const collections = [
  "artifacts",
  "conversations",
  "messages",
  "attempts",
  "quizAttempts",
  "mistakes",
  "reviews",
  "subjects",
  "sources",
  "revisions",
  "memberships",
  "submissions",
  "assignments",
];
async function exportAccount(db, owner, res) {
  res.set("Content-Type", "application/json");
  res.set(
    "Content-Disposition",
    'attachment; filename="snapsolve-export.json"',
  );
  const write = async (text) => {
    if (!res.write(text))
      await new Promise((resolve) => res.once("drain", resolve));
  };
  const profile = await db.collection("users").findOne(
    { _id: id(owner) },
    {
      projection: {
        email: 1,
        username: 1,
        firstname: 1,
        lastname: 1,
        preferences: 1,
        createdAt: 1,
      },
    },
  );
  await write(
    '{"exportedAt":' +
      JSON.stringify(new Date()) +
      ',"schemaVersion":1,"profile":' +
      JSON.stringify(profile),
  );
  for (const name of [...collections, "classes"]) {
    await write("," + JSON.stringify(name) + ":[");
    let first = true;
    for await (const document of db
      .collection(name)
      .find({ owner }, { projection: { owner: 0, codeHash: 0 } })) {
      await write((first ? "" : ",") + JSON.stringify(document));
      first = false;
    }
    await write("]");
  }
  await write(',"legacy":{');
  let firstLegacy = true;
  for (const name of [
    "Documents",
    "StudyGuides",
    "Chat_History",
    "Solutions",
  ]) {
    await write((firstLegacy ? "" : ",") + JSON.stringify(name) + ":[");
    firstLegacy = false;
    let firstRecord = true;
    for await (const document of db
      .collection(name)
      .find(
        { userId: { $in: [owner, id(owner)] } },
        { projection: { userId: 0 } },
      )) {
      await write((firstRecord ? "" : ",") + JSON.stringify(document));
      firstRecord = false;
    }
    await write("]");
  }
  await write('},"images":[');
  let first = true;
  const bucket = new GridFSBucket(db, { bucketName: "assets" });
  for await (const file of db
    .collection("assets.files")
    .find({ "metadata.owner": owner })) {
    // Each image is bounded by upload validation; the account is streamed one image at a time.
    const chunks = [];
    for await (const chunk of bucket.openDownloadStream(file._id))
      chunks.push(chunk);
    await write(
      (first ? "" : ",") +
        JSON.stringify({
          id: String(file._id),
          mimeType: "image/jpeg",
          base64: Buffer.concat(chunks).toString("base64"),
        }),
    );
    first = false;
  }
  await write("]}");
  res.end();
}
async function purgeAccount(db, owner) {
  const bucket = new GridFSBucket(db, { bucketName: "assets" });
  await db.collection("sessions").deleteMany({ owner });
  await db.collection("adminSessions").deleteMany({ owner });
  for await (const file of db
    .collection("assets.files")
    .find({ "metadata.owner": owner }))
    await bucket.delete(file._id);
  for await (const classroom of db.collection("classes").find({ owner })) {
    for (const name of ["memberships", "assignments", "submissions"])
      await db.collection(name).deleteMany({ classId: String(classroom._id) });
  }
  for (const name of [...collections, "classes", "shares", "jobs"])
    await db.collection(name).deleteMany({ owner });
  await db
    .collection("Chat_History")
    .deleteMany({ userId: { $in: [owner, id(owner)] } });
  for (const name of ["Documents", "StudyGuides", "Solutions"])
    await db
      .collection(name)
      .deleteMany({ userId: { $in: [owner, id(owner)] } });
  await db.collection("users").deleteOne({ _id: id(owner) });
}
module.exports = { exportAccount, purgeAccount };
