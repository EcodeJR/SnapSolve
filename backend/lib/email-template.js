const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const logo = readFileSync(join(__dirname, "../assets/snapsolveLogo.png"));
const escape = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ],
  );
function safeUrl(value) {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}
function appUrl() {
  return (
    safeUrl(process.env.FRONTEND_URL_PROD || process.env.FRONTEND_URL_DEV) ||
    "https://snap-solve-ecodejr.vercel.app/"
  );
}
function linkedText(value) {
  const regex = /https?:\/\/[^\s<>"']+/g;
  let html = "",
    start = 0;
  for (const match of value.matchAll(regex)) {
    html += escape(value.slice(start, match.index));
    const href = safeUrl(match[0]);
    html += href
      ? `<a href="${escape(href)}" style="color:#8f2635;word-break:break-word;text-decoration:underline">${escape(match[0])}</a>`
      : escape(match[0]);
    start = match.index + match[0].length;
  }
  return (html + escape(value.slice(start))).replace(/\n/g, "<br>");
}
function renderEmail({ subject, text = "", action }, preview = false) {
  const base = appUrl(),
    href = safeUrl(action?.url) || base,
    label = action?.label || "Open SnapSolve";
  const logoSrc = preview
    ? "data:image/png;base64," + logo.toString("base64")
    : "cid:snapsolve-brand-logo";
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(subject)}</title></head><body style="margin:0;padding:0;background:#fbf6f3;color:#30262a;font-family:Arial,Helvetica,sans-serif"><div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${escape(subject)}</div><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#fbf6f3"><tr><td align="center" style="padding:32px 16px"><table role="presentation" width="600" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px"><tr><td style="padding:0 0 24px"><table role="presentation" cellspacing="0" cellpadding="0"><tr><td><img src="${logoSrc}" width="64" height="64" alt="" style="display:block;border:0"></td><td style="padding-left:12px;font-size:23px;font-weight:bold;color:#30262a">SnapSolve<br><span style="font-size:10px;letter-spacing:2px;color:#75656b;font-weight:normal">ONE STEP MORE UNDERSTOOD</span></td></tr></table></td></tr><tr><td style="background:#fffdfb;border:1px solid #e8d9d9;border-top:5px solid #8f2635;border-radius:12px;padding:36px 28px"><p style="margin:0 0 18px;color:#8f2635;font-size:11px;letter-spacing:2px;font-weight:bold">A NOTE FROM SNAPSOLVE</p><h1 style="margin:0 0 24px;font-size:27px;line-height:1.3;letter-spacing:-0.5px;color:#30262a">${escape(subject)}</h1><div style="font-size:16px;line-height:1.8;overflow-wrap:anywhere">${linkedText(text)}</div><table role="presentation" cellspacing="0" cellpadding="0" style="margin-top:30px"><tr><td bgcolor="#8f2635" style="border-radius:8px"><a href="${escape(href)}" style="display:inline-block;padding:14px 22px;color:#ffffff;text-decoration:none;font-size:14px;font-weight:bold">${escape(label)} &rarr;</a></td></tr></table></td></tr><tr><td style="padding:24px 10px;color:#75656b;font-size:12px;line-height:1.8;text-align:center">A little less stuck. A little more understood.<br><a href="${escape(new URL("/help", base).href)}" style="color:#8f2635">Help & feedback</a> &nbsp;·&nbsp; <a href="${escape(new URL("/privacy", base).href)}" style="color:#8f2635">Privacy</a><br>&copy; ${new Date().getFullYear()} SnapSolve</td></tr></table></td></tr></table></body></html>`;
  return {
    html,
    text: `${subject}\n\n${text}\n\n${label}: ${href}\n\nSnapSolve — A little less stuck. A little more understood.\nHelp: ${new URL("/help", base).href}`,
  };
}
module.exports = { renderEmail, logo };
