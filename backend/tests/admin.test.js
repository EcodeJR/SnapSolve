const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const bcrypt = require("bcryptjs");
const { MongoMemoryServer } = require("mongodb-memory-server");
const { MongoClient, ObjectId } = require("mongodb");
const { createApp } = require("../app");
const { ensureIndexes } = require("../db/mongodb");
const { hash } = require("../lib/core");
let mongo, client, db, app, passwordHash;
const origin = "http://localhost:5175",
  password = "Admin-test-password-123!";
before(async () => {
  process.env.NODE_ENV = "test";
  process.env.JWT_SECRET_KEY = "test-secret-with-at-least-32-characters";
  delete process.env.EMAIL_USER;
  delete process.env.EMAIL_PASS;
  delete process.env.AI_API_KEY;
  passwordHash = await bcrypt.hash(password, 4);
  const binary = require("node:path").resolve(
    __dirname,
    "../../.test-tools/mongod.exe",
  );
  mongo = await MongoMemoryServer.create({
    binary: {
      version: "7.0.14",
      ...(require("node:fs").existsSync(binary)
        ? { systemBinary: binary }
        : {}),
    },
  });
  client = new MongoClient(mongo.getUri());
  await client.connect();
  db = client.db("admin_isolated_tests");
  await ensureIndexes(db);
  app = createApp(db);
});
after(async () => {
  await client?.close();
  await mongo?.stop();
});
beforeEach(async () => {
  for (const item of await db.listCollections().toArray())
    await db.collection(item.name).deleteMany({});
});
async function seed(role, email = (role || "learner") + "@example.test") {
  const user = {
    email,
    normalizedEmail: email,
    username: role || "Learner",
    passwordHash,
    createdAt: new Date(),
    ...(role ? { adminRole: role } : {}),
  };
  user._id = (await db.collection("users").insertOne(user)).insertedId;
  return user;
}
async function login(role = "owner") {
  const user = await seed(role),
    agent = request.agent(app);
  const result = await agent
    .post("/admin/auth/signin")
    .set("Origin", origin)
    .send({ email: user.email, password })
    .expect(200);
  return { user, agent, csrf: result.body.csrf };
}
function change(admin, path, body, method = "post") {
  return admin.agent[method](path)
    .set("Origin", origin)
    .set("X-CSRF-Token", admin.csrf)
    .send(body);
}
test("signup sends one branded welcome and persists validated onboarding choices", async () => {
  const nodemailer = require("nodemailer"),
    original = nodemailer.createTransport;
  const messages = [];
  nodemailer.createTransport = () => ({
    sendMail: async (message) => {
      messages.push(message);
      return { rejected: [] };
    },
  });
  process.env.EMAIL_USER = "sender@example.test";
  process.env.EMAIL_PASS = "fixture-only";
  try {
    const agent = request.agent(app),
      email = "welcome@example.test";
    const signup = await agent
      .post("/auth/signup")
      .send({ email, password, username: "Sam" })
      .expect(201);
    assert.deepEqual(signup.body.user.preferences.onboarding, {
      version: 1,
      status: "new",
      step: 0,
    });
    assert.equal(messages.length, 1);
    assert.equal(messages[0].to, email);
    assert.match(messages[0].subject, /Welcome to SnapSolve/);
    assert.match(messages[0].text, /Sam/);
    assert.match(messages[0].html, /\/app\/guide\?tour=1/);
    assert.match(messages[0].html, /cid:snapsolve-brand-logo/);
    assert.equal(
      (await db.collection("mailEvents").findOne({ category: "welcome" }))
        .status,
      "accepted",
    );
    const other = await seed(null, "other@example.test");
    await agent
      .patch("/main/settings")
      .set("X-CSRF-Token", signup.body.csrf)
      .send({
        preferences: {
          onboarding: { version: 1, status: "completed", step: 4 },
        },
      })
      .expect(200);
    const me = await agent.get("/auth/me").expect(200);
    assert.equal(me.body.user.preferences.onboarding.status, "completed");
    assert.equal(
      (await db.collection("users").findOne({ _id: other._id })).preferences,
      undefined,
    );
    for (const onboarding of [
      { version: 1, status: "completed", step: 5 },
      { version: 2, status: "completed", step: 4 },
      { version: 1, status: "invalid", step: 0 },
      { version: 1, status: "completed", step: 4, role: "owner" },
    ])
      await agent
        .patch("/main/settings")
        .set("X-CSRF-Token", signup.body.csrf)
        .send({ preferences: { onboarding } })
        .expect(400);
    await request(app)
      .post("/auth/signup")
      .send({ email, password })
      .expect(409);
    await request(app)
      .post("/auth/signin")
      .send({ email, password })
      .expect(200);
    assert.equal(messages.length, 1);
  } finally {
    nodemailer.createTransport = original;
    delete process.env.EMAIL_USER;
    delete process.env.EMAIL_PASS;
  }
});
test("welcome provider failure preserves the created account and session", async () => {
  const nodemailer = require("nodemailer"),
    original = nodemailer.createTransport;
  nodemailer.createTransport = () => ({
    sendMail: async () => {
      throw new Error("provider unavailable");
    },
  });
  process.env.EMAIL_USER = "sender@example.test";
  process.env.EMAIL_PASS = "fixture-only";
  try {
    const agent = request.agent(app),
      email = "mail-failure@example.test";
    await agent.post("/auth/signup").send({ email, password }).expect(201);
    const me = await agent.get("/auth/me").expect(200);
    assert.equal(me.body.user.email, email);
    const event = await db.collection("mailEvents").findOne({ to: email });
    assert.equal(event.category, "welcome");
    assert.equal(event.status, "failed");
    assert.equal(event.code, "MAIL_PROVIDER");
  } finally {
    nodemailer.createTransport = original;
    delete process.env.EMAIL_USER;
    delete process.env.EMAIL_PASS;
  }
});
test("admin authentication isolates cookies, rejects ordinary accounts and disallowed origins", async () => {
  await request(app).get("/admin/overview").expect(401);
  const learner = await seed(null);
  await request(app)
    .post("/admin/auth/signin")
    .set("Origin", origin)
    .send({ email: learner.email, password })
    .expect(401);
  const admin = await login();
  await admin.agent.get("/admin/auth/me").expect(200);
  const publicSession = await admin.agent.get("/auth/me").expect(200);
  assert.equal(publicSession.body.user, null);
  await admin.agent
    .post("/admin/auth/signout")
    .set("Origin", "https://evil.test")
    .set("X-CSRF-Token", admin.csrf)
    .send({})
    .expect(403);
  await admin.agent
    .post("/admin/auth/signout")
    .set("Origin", origin)
    .send({})
    .expect(403);
  await change(admin, "/admin/auth/signout", {}).expect(200);
  await admin.agent.get("/admin/auth/me").expect(401);
});
test("viewer cannot mutate, operator cannot change settings or team roles", async () => {
  const viewer = await login("viewer");
  const learner = await seed(null);
  await change(viewer, "/admin/users/" + learner._id + "/action", {
    action: "suspend",
    reason: "test",
    password,
  }).expect(403);
  await viewer.agent.get("/admin/overview").expect(200);
  const operator = await login("operator");
  await change(operator, "/admin/settings", {}, "patch").expect(403);
  await change(operator, "/admin/users/" + learner._id + "/role", {
    role: "owner",
    reason: "test",
    password,
  }).expect(403);
});
test("user suspension revokes access and restoration allows login; secrets never appear in lists", async () => {
  const admin = await login(),
    learner = await seed(null),
    agent = request.agent(app);
  await agent
    .post("/auth/signin")
    .send({ email: learner.email, password })
    .expect(200);
  const list = await admin.agent.get("/admin/users?q=learner").expect(200);
  assert.equal(list.body.items.length, 1);
  assert.equal(list.body.items[0].passwordHash, undefined);
  await change(admin, "/admin/users/" + learner._id + "/action", {
    action: "suspend",
    reason: "Investigating abuse",
    password,
  }).expect(200);
  await agent.get("/auth/me").expect(401);
  await agent
    .post("/auth/signin")
    .send({ email: learner.email, password })
    .expect(403);
  await change(admin, "/admin/users/" + learner._id + "/action", {
    action: "restore",
    reason: "Resolved",
    password,
  }).expect(200);
  await agent
    .post("/auth/signin")
    .send({ email: learner.email, password })
    .expect(200);
  assert.equal(
    await db
      .collection("adminAudit")
      .countDocuments({ action: "user.suspend", status: "complete" }),
    1,
  );
});
test("last owner and admin accounts are protected; grants invalidate old admin sessions", async () => {
  const admin = await login();
  await change(admin, "/admin/users/" + admin.user._id + "/role", {
    role: "none",
    reason: "test",
    password,
  }).expect(409);
  await change(admin, "/admin/users/" + admin.user._id + "/action", {
    action: "delete",
    reason: "test",
    password,
  }).expect(409);
  const viewer = await login("viewer");
  await change(admin, "/admin/users/" + viewer.user._id + "/role", {
    role: "operator",
    reason: "Promotion",
    password,
  }).expect(200);
  await viewer.agent.get("/admin/auth/me").expect(401);
});
test("live operational settings enforce signup and generation gates and require reauthentication", async () => {
  const admin = await login();
  const config = (await admin.agent.get("/admin/settings")).body;
  await change(
    admin,
    "/admin/settings",
    {
      reason: "test",
      password: "wrong",
      settings: { ...config, signupEnabled: false },
    },
    "patch",
  ).expect(401);
  await change(
    admin,
    "/admin/settings",
    {
      reason: "Pause signup",
      password,
      settings: {
        ...config,
        signupEnabled: false,
        aiEnabled: false,
        userDailyLimit: 7,
      },
    },
    "patch",
  ).expect(200);
  await request(app)
    .post("/auth/signup")
    .send({ email: "new@example.test", password })
    .expect(503);
  await request(app)
    .post("/main/solve")
    .set("Idempotency-Key", "test-generation-request-0001")
    .send({ problem: "x+1=2" })
    .expect(503);
  assert.equal(
    (await admin.agent.get("/admin/settings")).body.userDailyLimit,
    7,
  );
});
test("support survives unavailable email, tracks metadata without message bodies, and is role restricted", async () => {
  await request(app)
    .post("/main/sendEmail")
    .send({
      name: "Learner",
      email: "help@example.test",
      message: "Please help me.",
      topic: "Account",
    })
    .expect(200);
  const ticket = await db.collection("supportTickets").findOne({});
  assert.equal(ticket.message, "Please help me.");
  const mail = await db.collection("mailEvents").findOne({});
  assert.equal(mail.status, "failed");
  assert.equal(mail.text, undefined);
  const viewer = await login("viewer");
  await viewer.agent.get("/admin/support/" + ticket._id).expect(403);
  const admin = await login();
  await admin.agent.get("/admin/support/" + ticket._id).expect(200);
  await change(
    admin,
    "/admin/support/" + ticket._id,
    { status: "closed", note: "Resolved offline", reason: "Resolution" },
    "patch",
  ).expect(200);
  assert.equal(
    (await db.collection("supportTickets").findOne({ _id: ticket._id })).status,
    "closed",
  );
});
test("content inventory excludes private data and classroom pause blocks access and joins", async () => {
  const admin = await login();
  const learner = await seed(null);
  await db.collection("artifacts").insertOne({
    owner: String(learner._id),
    title: "Example",
    payload: { private: "secret" },
  });
  const inventory = await admin.agent
    .get("/admin/content?type=artifacts")
    .expect(200);
  assert.equal(inventory.body.items[0].payload, undefined);
  const classroom = {
    owner: String(learner._id),
    title: "Algebra",
    codeHash: hash("abcdef123456"),
  };
  classroom._id = (
    await db.collection("classes").insertOne(classroom)
  ).insertedId;
  await change(admin, "/admin/content/classes/" + classroom._id + "/action", {
    action: "disable",
    reason: "Pilot review",
  }).expect(200);
  const agent = request.agent(app),
    signed = await agent
      .post("/auth/signin")
      .send({ email: learner.email, password })
      .expect(200);
  await agent.get("/main/classes/" + classroom._id).expect(403);
  await agent
    .post("/main/classes/join")
    .set("X-CSRF-Token", signed.body.csrf)
    .send({ code: "abcdef123456" })
    .expect(403);
  await change(admin, "/admin/content/classes/" + classroom._id + "/action", {
    action: "restore",
    reason: "Review complete",
  }).expect(200);
  await agent.get("/main/classes/" + classroom._id).expect(200);
});
test("owner deletion removes learner content, sessions and account; operator deletion is denied", async () => {
  const admin = await login(),
    operator = await login("operator"),
    learner = await seed(null),
    owner = String(learner._id);
  await db.collection("artifacts").insertOne({ owner, title: "Delete me" });
  await change(operator, "/admin/users/" + owner + "/action", {
    action: "delete",
    reason: "Request",
    password,
  }).expect(403);
  await change(admin, "/admin/users/" + owner + "/action", {
    action: "delete",
    reason: "Verified erasure request",
    password,
  }).expect(200);
  assert.equal(
    await db.collection("users").findOne({ _id: learner._id }),
    null,
  );
  assert.equal(await db.collection("artifacts").countDocuments({ owner }), 0);
  assert.equal(
    await db
      .collection("adminAudit")
      .countDocuments({ action: "user.delete", status: "complete" }),
    1,
  );
});
test("search input is literal, bounded and does not accept Mongo operators", async () => {
  const admin = await login();
  await seed(null);
  assert.equal((await admin.agent.get("/admin/users?q=.*")).body.total, 0);
  await admin.agent.get("/admin/users?page=0").expect(400);
  await admin.agent.get("/admin/users?q%5B%24ne%5D=x").expect(400);
});
test("owner can revoke admin sessions and password-version changes invalidate them", async () => {
  const owner = await login(),
    viewer = await login("viewer");
  await viewer.agent.get("/admin/sessions").expect(403);
  const list = await owner.agent.get("/admin/sessions").expect(200);
  const target = list.body.items.find(
    (item) => item.owner === String(viewer.user._id),
  );
  assert.ok(target);
  assert.equal(target.csrf, undefined);
  assert.equal(target.authVersion, undefined);
  await change(owner, "/admin/sessions/" + target._id + "/revoke", {
    password,
    reason: "Lost device",
  }).expect(200);
  await viewer.agent.get("/admin/auth/me").expect(401);
  await db
    .collection("users")
    .updateOne({ _id: owner.user._id }, { $inc: { authVersion: 1 } });
  await owner.agent.get("/admin/auth/me").expect(401);
});
test("provider model overrides and metrics do not expose input or output text", async () => {
  const { context } = require("../lib/operations");
  const { generate } = require("../ai/snap_ai");
  process.env.AI_API_KEY = "fixture-only-key";
  process.env.AI_MODEL = "environment-model";
  let actualModel;
  try {
    const result = await context.run(
      { db, config: { aiModel: "admin-selected-model" } },
      () =>
        generate({
          task: "fixture",
          input: "private input",
          requestId: "test-request",
          client: {
            models: {
              generateContent: async (options) => {
                actualModel = options.model;
                return {
                  text: "private output",
                  usageMetadata: {
                    promptTokenCount: 10,
                    candidatesTokenCount: 5,
                  },
                };
              },
            },
          },
        }),
    );
    assert.equal(result, "private output");
    assert.equal(actualModel, "admin-selected-model");
    const event = await db
      .collection("aiEvents")
      .findOne({ requestId: "test-request" });
    assert.equal(event.inputTokens, 10);
    assert.equal(event.outputTokens, 5);
    assert.equal(JSON.stringify(event).includes("private"), false);
  } finally {
    delete process.env.AI_API_KEY;
    delete process.env.AI_MODEL;
  }
});
test("server errors are sanitized and global quota edits are enforced", async () => {
  const owner = await login(),
    config = (await owner.agent.get("/admin/settings")).body;
  await request(app)
    .post("/main/solve")
    .set("Idempotency-Key", "test-general-request-key-0001")
    .send({ problem: "Explain photosynthesis" })
    .expect(503);
  const errors = (await owner.agent.get("/admin/system")).body.recentErrors;
  assert.ok(errors.some((item) => item.code === "AI_UNAVAILABLE"));
  assert.equal(JSON.stringify(errors).includes("photosynthesis"), false);
  await change(
    owner,
    "/admin/settings",
    {
      password,
      reason: "Spend control",
      settings: { ...config, globalDailyLimit: 1 },
    },
    "patch",
  ).expect(200);
  await request(app)
    .post("/main/solve")
    .set("Idempotency-Key", "test-checked-request-key-0002")
    .send({ problem: "x+1=2" })
    .expect(429);
});
test("all outgoing mail uses the escaped branded HTML template, inline original logo and text fallback", async () => {
  const nodemailer = require("nodemailer"),
    original = nodemailer.createTransport;
  const { context } = require("../lib/operations");
  const { sendMail } = require("../lib/mail");
  const { renderEmail } = require("../lib/email-template");
  let captured;
  nodemailer.createTransport = () => ({
    sendMail: async (options) => {
      captured = options;
      return { rejected: [] };
    },
  });
  process.env.EMAIL_USER = "sender@example.test";
  process.env.EMAIL_PASS = "fixture-only";
  try {
    await context.run({ db }, () =>
      sendMail({
        to: "recipient@example.test",
        subject: "A <clearer> step",
        text: "Hello <script>alert(1)</script>\nhttps://example.test/help?a=1&b=2",
        action: { label: "Continue", url: "https://example.test/continue" },
      }),
    );
    assert.equal(captured.from.name, "SnapSolve");
    assert.match(captured.html, /#8f2635/);
    assert.match(captured.html, /A &lt;clearer&gt; step/);
    assert.doesNotMatch(captured.html, /<script>/);
    assert.match(captured.html, /https:\/\/example.test\/continue/);
    assert.equal(captured.attachments[0].cid, "snapsolve-brand-logo");
    assert.ok(captured.attachments[0].content.length > 0);
    assert.match(captured.text, /Hello <script>/);
    const event = await db.collection("mailEvents").findOne({});
    assert.equal(event.html, undefined);
    assert.equal(event.text, undefined);
    const preview = renderEmail(
      {
        subject: "Preview",
        text: "Preview body",
        action: { label: "Unsafe", url: "javascript:alert(1)" },
      },
      true,
    );
    assert.match(preview.html, /data:image\/png;base64/);
    assert.doesNotMatch(preview.html, /javascript:/);
  } finally {
    nodemailer.createTransport = original;
    delete process.env.EMAIL_USER;
    delete process.env.EMAIL_PASS;
  }
});
test("audiences count learners and staff separately, deduplicate addresses and exclude inactive accounts", async () => {
  const owner = await login(),
    operator = await login("operator");
  await seed("viewer");
  await seed(null);
  await db
    .collection("users")
    .insertOne({ email: "LEARNER@example.test", passwordHash });
  const suspended = await seed(null, "suspended@example.test"),
    deleting = await seed(null, "deleting@example.test");
  await db
    .collection("users")
    .updateOne({ _id: suspended._id }, { $set: { suspendedAt: new Date() } });
  await db
    .collection("users")
    .updateOne({ _id: deleting._id }, { $set: { deletingAt: new Date() } });
  for (const [audience, count] of [
    ["all", 4],
    ["learners", 1],
    ["staff", 3],
  ]) {
    const preview = await change(owner, "/admin/emails/preview", {
      audience,
      subject: "Update",
      message: "Hello",
    }).expect(200);
    assert.equal(preview.body.recipients, count);
    assert.match(preview.body.html, /SnapSolve/);
  }
  await change(operator, "/admin/emails/preview", {
    audience: "all",
    subject: "Update",
    message: "Hello",
  }).expect(403);
});
test("bulk email creation requires owner password and matching preview count, is idempotent, and can be cancelled", async () => {
  const owner = await login(),
    operator = await login("operator");
  await seed(null);
  const input = {
    audience: "learners",
    subject: "Learning update",
    message: "Welcome learners",
    reason: "Product update",
    password,
    expectedCount: 1,
    requestKey: require("node:crypto").randomUUID(),
  };
  await change(operator, "/admin/emails/campaigns", input).expect(403);
  await change(owner, "/admin/emails/campaigns", {
    ...input,
    password: "wrong",
  }).expect(401);
  await change(owner, "/admin/emails/campaigns", {
    ...input,
    expectedCount: 100,
  }).expect(409);
  const created = await change(owner, "/admin/emails/campaigns", input).expect(
    201,
  );
  const again = await change(owner, "/admin/emails/campaigns", input).expect(
    201,
  );
  assert.equal(created.body.campaign._id, again.body.campaign._id);
  assert.equal(await db.collection("mailCampaigns").countDocuments({}), 1);
  await change(owner, "/admin/emails/campaigns", {
    ...input,
    message: "Different message",
  }).expect(409);
  const value = created.body.campaign._id;
  await change(
    owner,
    "/admin/emails/campaigns/" + value + "/process",
    {},
  ).expect(503);
  await change(owner, "/admin/emails/campaigns/" + value + "/cancel", {
    reason: "Change the announcement",
  }).expect(200);
  assert.equal(
    (await owner.agent.get("/admin/emails/campaigns/" + value)).body.status,
    "cancelled",
  );
  assert.equal(
    await db
      .collection("adminAudit")
      .countDocuments({ action: "email.campaign.cancel", status: "complete" }),
    1,
  );
});
test("campaign processing resumes, sends privately once per address, skips changed accounts, and stops after completion", async () => {
  const service = require("../lib/mail-campaigns");
  const actor = await seed("owner");
  const a = await seed(null, "one@example.test"),
    b = await seed(null, "two@example.test");
  await db
    .collection("users")
    .insertOne({ email: "ONE@example.test", passwordHash });
  const campaign = await service.createCampaign(db, String(actor._id), {
    audience: "learners",
    subject: "Hello learners",
    message: "Your update",
    expectedCount: 2,
    requestKey: require("node:crypto").randomUUID(),
  });
  const value = String(campaign._id),
    sent = [];
  const deliver = async (options) => {
    sent.push(options);
  };
  await db.collection("users").insertOne({
    _id: new ObjectId("000000000000000000000001"),
    email: "late@example.test",
    passwordHash,
    createdAt: new Date(Date.now() + 60000),
  });
  await service.processCampaign(db, value, deliver); // prepare the deduplicated snapshot
  assert.equal(
    await db.collection("mailRecipients").countDocuments({ campaignId: value }),
    2,
  );
  await db
    .collection("users")
    .updateOne({ _id: b._id }, { $set: { suspendedAt: new Date() } });
  await service.processCampaign(db, value, deliver);
  await service.processCampaign(db, value, deliver);
  const result = await service.processCampaign(db, value, deliver);
  assert.equal(result.status, "complete");
  assert.equal(result.counts.accepted, 1);
  assert.equal(result.counts.skipped, 1);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, a.email);
  assert.equal(sent[0].bcc, undefined);
  assert.equal(sent[0].cc, undefined);
});
test("concurrent campaign steps cannot duplicate sends and ambiguous deliveries are never retried automatically", async () => {
  const service = require("../lib/mail-campaigns");
  const actor = await seed("owner");
  await seed(null);
  const campaign = await service.createCampaign(db, String(actor._id), {
    audience: "learners",
    subject: "Hello",
    message: "Update",
    expectedCount: 1,
    requestKey: require("node:crypto").randomUUID(),
  });
  const value = String(campaign._id);
  await service.processCampaign(db, value, async () => {});
  let release, entered;
  const started = new Promise((resolve) => {
    entered = resolve;
  });
  const blocked = new Promise((resolve) => {
    release = resolve;
  });
  const send = service.processCampaign(db, value, async () => {
    entered();
    await blocked;
    throw new Error("Unknown transport response");
  });
  await started;
  await assert.rejects(
    () =>
      service.processCampaign(db, value, async () =>
        assert.fail("must not send concurrently"),
      ),
    (error) => error.code === "CAMPAIGN_BUSY",
  );
  release();
  await assert.rejects(
    () => send,
    (error) => error.code === "CAMPAIGN_PAUSED",
  );
  const done = await service.processCampaign(db, value, async () =>
    assert.fail("uncertain message must not be resent"),
  );
  assert.equal(done.status, "complete");
  assert.equal(done.counts.uncertain, 1);
});
