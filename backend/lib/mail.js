const nodemailer = require("nodemailer");
const { AppError } = require("./core");
const { renderEmail, logo } = require("./email-template");
async function sendMail(options) {
  const db = require("./operations").context.getStore()?.db;
  let event;
  if (db)
    event = await db.collection("mailEvents").insertOne({
      to: options.to,
      subject: options.subject,
      ...(options.category ? { category: options.category } : {}),
      status: "pending",
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 30 * 86400000),
    });
  try {
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS)
      throw new AppError(
        503,
        "MAIL_UNAVAILABLE",
        "Email is temporarily unavailable. Please try again later.",
      );
    const transport = nodemailer.createTransport({
      service: "gmail",
      auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
      connectionTimeout: 8000,
      socketTimeout: 15000,
    });
    const result = await transport.sendMail({
      ...options,
      ...renderEmail(options),
      from: { name: "SnapSolve", address: process.env.EMAIL_USER },
      attachments: [
        {
          filename: "snapsolve-logo.png",
          content: logo,
          cid: "snapsolve-brand-logo",
          contentType: "image/png",
          contentDisposition: "inline",
        },
      ],
    });
    if (result.rejected?.length)
      throw new AppError(
        502,
        "MAIL_REJECTED",
        "The mail provider rejected this recipient.",
      );
    if (event)
      await db
        .collection("mailEvents")
        .updateOne({ _id: event.insertedId }, { $set: { status: "accepted" } });
  } catch (error) {
    if (event)
      await db.collection("mailEvents").updateOne(
        { _id: event.insertedId },
        {
          $set: {
            status: "failed",
            code: error instanceof AppError ? error.code : "MAIL_PROVIDER",
          },
        },
      );
    if (error instanceof AppError) throw error;
    throw new AppError(
      502,
      "MAIL_PROVIDER",
      "Email delivery failed. Check the provider configuration and try again.",
    );
  }
}
module.exports = { sendMail };
