const { AsyncLocalStorage } = require("node:async_hooks");
const context = new AsyncLocalStorage();
function defaults() {
  return {
    aiEnabled: true,
    signupEnabled: true,
    maintenanceEnabled: false,
    maintenanceMessage:
      "SnapSolve is receiving a little care. Please try again shortly.",
    globalDailyLimit: Number(process.env.AI_DAILY_LIMIT || 500),
    userDailyLimit: Number(process.env.USER_DAILY_LIMIT || 30),
    guestDailyLimit: 5,
    aiModel: process.env.AI_MODEL || "",
  };
}
async function settings(db) {
  const saved = await db
    .collection("appSettings")
    .findOne({ _id: "operations" });
  const { _id, updatedAt, updatedBy, ...values } = saved || {};
  return { ...defaults(), ...values };
}
module.exports = { context, defaults, settings };
