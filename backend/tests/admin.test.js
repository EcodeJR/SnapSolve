const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const bcrypt = require("bcryptjs");
const { MongoMemoryServer } = require("mongodb-memory-server");
const { MongoClient } = require("mongodb");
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
