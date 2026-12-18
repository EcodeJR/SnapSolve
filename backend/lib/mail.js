const nodemailer = require("nodemailer");
const { AppError } = require("./core");
async function sendMail(options) {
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
  await transport.sendMail({ ...options, from: process.env.EMAIL_USER });
}
module.exports = { sendMail };
