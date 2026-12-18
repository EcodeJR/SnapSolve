const { AppError, id, hash, email } = require("./core");
const { sendMail } = require("./mail");
const roles = ["owner", "operator", "viewer"];
function audienceFilter(audience) {
  const filter = {
    suspendedAt: { $exists: false },
    deletingAt: { $exists: false },
    email: { $type: "string", $regex: /^[^@\s]+@[^@\s]+\.[^@\s]+$/ },
  };
  if (audience === "staff") filter.adminRole = { $in: roles };
  else if (audience === "learners") filter.adminRole = { $nin: roles };
  else if (audience !== "all")
    throw new AppError(
      400,
      "AUDIENCE",
      "Choose all accounts, learners, or staff.",
    );
  return filter;
}
async function recipientCount(db, audience) {
  return (
    (
      await db
        .collection("users")
        .aggregate([
          { $match: audienceFilter(audience) },
          { $group: { _id: { $toLower: "$email" } } },
          { $count: "total" },
        ])
        .toArray()
    )[0]?.total || 0
  );
}
async function campaignDetails(db, value) {
  const campaign = await db.collection("mailCampaigns").findOne(
    { _id: id(value) },
    {
      projection: {
        requestKey: 0,
        cursor: 0,
        maxUserId: 0,
        lockUntil: 0,
        lockId: 0,
      },
    },
  );
  if (!campaign)
    throw new AppError(404, "NOT_FOUND", "Email campaign unavailable.");
  const counts = Object.fromEntries(
    (
      await db
        .collection("mailRecipients")
        .aggregate([
          { $match: { campaignId: value } },
          { $group: { _id: "$status", count: { $sum: 1 } } },
        ])
        .toArray()
    ).map((row) => [row._id, row.count]),
  );
  return { ...campaign, counts };
}
async function createCampaign(db, actor, input) {
  const existing = await db
    .collection("mailCampaigns")
    .findOne({ createdBy: actor, requestKey: input.requestKey });
  if (existing) {
    if (
      existing.fingerprint !==
      hash(JSON.stringify([input.audience, input.subject, input.message]))
    )
      throw new AppError(
        409,
        "REQUEST_CHANGED",
        "This send request was already used for another message. Start a new draft.",
      );
    return campaignDetails(db, String(existing._id));
  }
  const count = await recipientCount(db, input.audience);
  if (!count)
    throw new AppError(
      400,
      "EMPTY_AUDIENCE",
      "There are no eligible recipients in this audience.",
    );
  if (count !== input.expectedCount)
    throw new AppError(
      409,
      "AUDIENCE_CHANGED",
      "The audience changed. Preview the message again before sending.",
    );
  const max = await db
    .collection("users")
    .find(audienceFilter(input.audience))
    .sort({ _id: -1 })
    .limit(1)
    .next();
  if (!max)
    throw new AppError(
      409,
      "AUDIENCE_CHANGED",
      "The audience changed. Preview the message again before sending.",
    );
  const document = {
    audience: input.audience,
    subject: input.subject,
    message: input.message,
    plannedRecipients: count,
    requestKey: input.requestKey,
    fingerprint: hash(
      JSON.stringify([input.audience, input.subject, input.message]),
    ),
    createdBy: actor,
    status: "preparing",
    maxUserId: max._id,
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + 30 * 86400000),
  };
  let result;
  try {
    result = await db.collection("mailCampaigns").insertOne(document);
  } catch (error) {
    if (error.code === 11000) return createCampaign(db, actor, input);
    throw error;
  }
  return campaignDetails(db, String(result.insertedId));
}
async function processCampaign(db, value, deliver = sendMail) {
  const lockId = require("node:crypto").randomUUID();
  const campaign = await db.collection("mailCampaigns").findOneAndUpdate(
    {
      _id: id(value),
      status: { $in: ["preparing", "sending"] },
      $or: [
        { lockUntil: { $exists: false } },
        { lockUntil: { $lt: new Date() } },
      ],
    },
    { $set: { lockUntil: new Date(Date.now() + 120000), lockId } },
    { returnDocument: "after" },
  );
  if (!campaign) {
    const details = await campaignDetails(db, value);
    if (["complete", "cancelled"].includes(details.status)) return details;
    throw new AppError(
      409,
      "CAMPAIGN_BUSY",
      "A batch is still running. Wait before resuming.",
    );
  }
  try {
    if (campaign.status === "preparing") {
      const users = await db
        .collection("users")
        .find(
          {
            ...audienceFilter(campaign.audience),
            $or: [
              { createdAt: { $lte: campaign.createdAt } },
              { createdAt: { $exists: false } },
            ],
            _id: {
              $lte: campaign.maxUserId,
              ...(campaign.cursor ? { $gt: campaign.cursor } : {}),
            },
          },
          { projection: { email: 1 } },
        )
        .sort({ _id: 1 })
        .limit(100)
        .toArray();
      if (users.length)
        await db.collection("mailRecipients").bulkWrite(
          users.map((user) => {
            const address = user.email.trim().toLowerCase();
            return {
              updateOne: {
                filter: { _id: hash(value + ":" + address) },
                update: {
                  $setOnInsert: {
                    campaignId: value,
                    owner: String(user._id),
                    email: address,
                    status: "pending",
                    expiresAt: campaign.expiresAt,
                  },
                },
                upsert: true,
              },
            };
          }),
        );
      await db.collection("mailCampaigns").updateOne(
        { _id: campaign._id, lockId, status: "preparing" },
        {
          $set: {
            ...(users.length ? { cursor: users.at(-1)._id } : {}),
            status: users.length < 100 ? "sending" : "preparing",
          },
        },
      );
      return campaignDetails(db, value);
    }
    // A previous worker that lost its lease may already have sent its message.
    // Mark it uncertain instead of ever automatically sending it again.
    await db
      .collection("mailRecipients")
      .updateMany(
        { campaignId: value, status: "sending" },
        { $set: { status: "uncertain", code: "DELIVERY_UNKNOWN" } },
      );
    if (
      !(await db
        .collection("mailCampaigns")
        .findOne({ _id: campaign._id, status: "sending", lockId }))
    )
      return campaignDetails(db, value);
    const recipient = await db
      .collection("mailRecipients")
      .findOneAndUpdate(
        { campaignId: value, status: "pending" },
        { $set: { status: "sending", startedAt: new Date() } },
        { returnDocument: "after" },
      );
    if (recipient) {
      const user = await db.collection("users").findOne({
        ...audienceFilter(campaign.audience),
        _id: id(recipient.owner),
      });
      if (
        !user ||
        user.email.trim().toLowerCase() !== recipient.email ||
        !email.safeParse(recipient.email).success
      )
        await db
          .collection("mailRecipients")
          .updateOne(
            { _id: recipient._id },
            { $set: { status: "skipped", code: "ACCOUNT_CHANGED" } },
          );
      else {
        try {
          await deliver({
            to: recipient.email,
            subject: campaign.subject,
            text: campaign.message,
          });
          await db
            .collection("mailRecipients")
            .updateOne(
              { _id: recipient._id },
              { $set: { status: "accepted", finishedAt: new Date() } },
            );
        } catch (error) {
          const definite = ["MAIL_UNAVAILABLE", "MAIL_REJECTED"].includes(
            error.code,
          );
          await db.collection("mailRecipients").updateOne(
            { _id: recipient._id },
            {
              $set: {
                status: definite ? "failed" : "uncertain",
                code: definite ? error.code : "DELIVERY_UNKNOWN",
                finishedAt: new Date(),
              },
            },
          );
          // Provider/transport failures pause the campaign instead of exhausting the audience.
          if (!definite)
            throw new AppError(
              503,
              "CAMPAIGN_PAUSED",
              "Mail provider response was uncertain. Sending paused; review email activity before resuming.",
            );
        }
      }
    }
    if (
      !(await db
        .collection("mailRecipients")
        .countDocuments({ campaignId: value, status: "pending" }))
    )
      await db
        .collection("mailCampaigns")
        .updateOne(
          { _id: campaign._id, lockId, status: "sending" },
          { $set: { status: "complete", finishedAt: new Date() } },
        );
    return campaignDetails(db, value);
  } finally {
    await db
      .collection("mailCampaigns")
      .updateOne(
        { _id: campaign._id, lockId },
        { $unset: { lockUntil: "", lockId: "" } },
      );
  }
}
module.exports = {
  audienceFilter,
  recipientCount,
  createCampaign,
  processCampaign,
  campaignDetails,
};
