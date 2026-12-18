require("dotenv").config();
const { GridFSBucket } = require("mongodb");
const { connectToDatabase, closeDatabase } = require("../db/mongodb");
const { purgeAccount } = require("../lib/account");
async function cleanup(db, apply = false) {
  let candidates = 0;
  const bucket = new GridFSBucket(db, { bucketName: "assets" });
  for await (const file of db.collection("assets.files").find({
    "metadata.pending": true,
    "metadata.createdAt": { $lt: new Date(Date.now() - 86400000) },
  })) {
    if (await db.collection("artifacts").findOne({ assetId: String(file._id) }))
      continue;
    candidates++;
    if (apply) await bucket.delete(file._id);
  }
  let pendingDeletions = 0;
  for await (const account of db
    .collection("users")
    .find({ deletingAt: { $lt: new Date(Date.now() - 300000) } })) {
    pendingDeletions++;
    if (apply) await purgeAccount(db, String(account._id));
  }
  return { apply, orphanedImages: candidates, pendingDeletions };
}
if (require.main === module)
  (async () => {
    const apply = process.argv.includes("--apply"),
      target = process.argv
        .find((value) => value.startsWith("--database="))
        ?.slice(11);
    if (apply && (!target || target !== process.env.MONGODB_DB))
      throw new Error(
        "Apply requires explicit matching --database and MONGODB_DB.",
      );
    console.log(
      JSON.stringify(await cleanup(await connectToDatabase(), apply)),
    );
  })()
    .catch(() => {
      console.error("Cleanup failed. Check configuration and database access.");
      process.exitCode = 1;
    })
    .finally(closeDatabase);
module.exports = { cleanup };
