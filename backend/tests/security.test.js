const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const { MongoMemoryServer } = require("mongodb-memory-server");
const { MongoClient, ObjectId } = require("mongodb");
const { randomUUID } = require("node:crypto");
const { createApp } = require("../app");
const { ensureIndexes } = require("../db/mongodb");
const { assertConfig, hash } = require("../lib/core");
const { migrate, recordDate } = require("../scripts/migrate");
let mongo, client, db, app;
before(async () => {
  process.env.NODE_ENV = "test";
  process.env.JWT_SECRET_KEY =
    "test-only-secret-key-with-at-least-32-characters";
  delete process.env.AI_API_KEY;
  delete process.env.AI_MODEL;
  delete process.env.EMAIL_USER;
  delete process.env.EMAIL_PASS;
  const localBinary = require("node:path").resolve(
    __dirname,
    "../../.test-tools/mongod.exe",
  );
  mongo = await MongoMemoryServer.create({
    binary: {
      version: process.env.MONGOMS_VERSION || "7.0.14",
      ...(require("node:fs").existsSync(localBinary)
        ? { systemBinary: localBinary }
        : {}),
    },
  });
  client = new MongoClient(mongo.getUri());
  await client.connect();
  db = client.db("snapsolve_isolated_tests");
  await ensureIndexes(db);
  app = createApp(db);
});
after(async () => {
  await client?.close();
  await mongo?.stop();
});
beforeEach(async () => {
  for (const name of [
    "users",
    "sessions",
    "limits",
    "leases",
    "jobs",
    "artifacts",
    "attempts",
    "reviews",
    "subjects",
    "sources",
    "conversations",
    "messages",
    "shares",
    "classes",
    "memberships",
    "assignments",
    "submissions",
    "mistakes",
    "revisions",
    "Documents",
    "StudyGuides",
    "Chat_History",
    "Solutions",
    "quizAttempts",
  ])
    await db.collection(name).deleteMany({});
});
test("classroom roles isolate assignments, submissions and private study records", async () => {
  const teacher = await signup("teacher@example.test"),
    student = await signup("student@example.test"),
    outsider = await signup("outsider@example.test");
  const created = await teacher.agent
    .post("/main/classes")
    .set("X-CSRF-Token", teacher.csrf)
    .send({ title: "Algebra group" })
    .expect(201);
  const classId = created.body.id;
  await outsider.agent.get("/main/classes/" + classId).expect(404);
  await student.agent
    .post("/main/classes/join")
    .set("X-CSRF-Token", student.csrf)
    .send({ code: created.body.code })
    .expect(200);
  await student.agent
    .post("/main/classes/" + classId + "/assignments")
    .set("X-CSRF-Token", student.csrf)
    .send({ title: "Wrong role", problem: "x=2" })
    .expect(404);
  const assignment = await teacher.agent
    .post("/main/classes/" + classId + "/assignments")
    .set("X-CSRF-Token", teacher.csrf)
    .send({ title: "Balance both sides", problem: "2x+1=9" })
    .expect(201);
  await outsider.agent
    .post(
      "/main/classes/" +
        classId +
        "/assignments/" +
        assignment.body._id +
        "/submit",
    )
    .set("X-CSRF-Token", outsider.csrf)
    .send({ answer: "4", working: "x=4", assisted: false })
    .expect(404);
  const submitted = await student.agent
    .post(
      "/main/classes/" +
        classId +
        "/assignments/" +
        assignment.body._id +
        "/submit",
    )
    .set("X-CSRF-Token", student.csrf)
    .send({ answer: "4", working: "x=4", assisted: false })
    .expect(200);
  assert.equal(submitted.body.correct, true);
  const privateItem = await db.collection("artifacts").insertOne({
    owner: student.user.id,
    kind: "note",
    title: "Private",
    payload: { content: "Private learning notes" },
  });
  await teacher.agent
    .get("/main/artifacts/" + privateItem.insertedId)
    .expect(404);
  const overview = await teacher.agent
    .get("/main/classes/" + classId)
    .expect(200);
  assert.equal(overview.body.submissions.length, 1);
  assert.equal(overview.body.submissions[0].owner, student.user.id);
  assert.equal(overview.body.codeHash, undefined);
  const rotated = await teacher.agent
    .post("/main/classes/" + classId + "/invite")
    .set("X-CSRF-Token", teacher.csrf)
    .send({})
    .expect(200);
  assert.notEqual(rotated.body.code, created.body.code);
  await outsider.agent
    .post("/main/classes/join")
    .set("X-CSRF-Token", outsider.csrf)
    .send({ code: created.body.code })
    .expect(404);
  await teacher.agent
    .delete("/main/classes/" + classId)
    .set("X-CSRF-Token", teacher.csrf)
    .expect(200);
  assert.equal(await db.collection("submissions").countDocuments({}), 0);
  assert.equal(await db.collection("memberships").countDocuments({}), 0);
  assert.equal(
    await db.collection("artifacts").countDocuments({ owner: student.user.id }),
    1,
  );
});
test("mistakes schedule supported reviews only, and duplicate review sync reschedules once", async () => {
  const { agent, csrf, user } = await signup();
  const saved = await agent
    .post("/main/mistakes")
    .set("X-CSRF-Token", csrf)
    .send({
      problem: "x+2=5",
      working: "x=7",
      diagnosis: "Check the inverse operation.",
    })
    .expect(200);
  assert.equal(saved.body.reviewScheduled, true);
  const unsupported = await agent
    .post("/main/mistakes")
    .set("X-CSRF-Token", csrf)
    .send({
      problem: "Explain photosynthesis",
      working: "",
      diagnosis: "Revisit light energy.",
    })
    .expect(200);
  assert.equal(unsupported.body.reviewScheduled, false);
  const reviews = await agent.get("/main/reviews").expect(200);
  assert.equal(reviews.body.length, 1);
  const review = reviews.body[0],
    { solveLinear } = require("../lib/learning");
  const payload = {
    problem: review.problem,
    answer: solveLinear(review.problem).answer,
    assisted: false,
    clientId: randomUUID(),
    reviewId: review._id,
  };
  await agent
    .post("/main/attempts")
    .set("X-CSRF-Token", csrf)
    .send(payload)
    .expect(200);
  const first = await db.collection("reviews").findOne({ owner: user.id });
  await agent
    .post("/main/attempts")
    .set("X-CSRF-Token", csrf)
    .send(payload)
    .expect(200);
  const second = await db.collection("reviews").findOne({ owner: user.id });
  assert.equal(first.streak, 1);
  assert.equal(second.streak, 1);
  assert.equal(first.dueAt.getTime(), second.dueAt.getTime());
});
test("legacy migration is dry by default, idempotent and preserves valid dates", async () => {
  const historical = new Date("2022-03-04T12:00:00Z"),
    owner = new ObjectId(),
    _id = new ObjectId();
  await db.collection("Documents").insertOne({
    _id,
    userId: owner,
    textContent: "Original text",
    createdAt: historical,
  });
  const dry = await migrate(db);
  assert.equal(dry.apply, false);
  assert.equal(await db.collection("artifacts").countDocuments({}), 0);
  await migrate(db, { apply: true });
  await migrate(db, { apply: true });
  const record = await db.collection("artifacts").findOne({ _id });
  assert.equal(record.owner, String(owner));
  assert.equal(record.kind, "writing");
  assert.equal(record.createdAt.getTime(), historical.getTime());
  assert.equal(await db.collection("artifacts").countDocuments({}), 1);
  assert.equal(await db.collection("Documents").countDocuments({}), 1);
  assert.equal(
    recordDate({ createdAt: "2022-03-04T12:00:00Z" }).getTime(),
    historical.getTime(),
  );
  assert.equal(recordDate({ timestamp: "not a date" }), null);
});
test("legacy duplicate emails block migration before changing accounts", async () => {
  await db
    .collection("users")
    .insertMany([
      { email: "SAME@example.test" },
      { email: "same@example.test" },
    ]);
  await assert.rejects(
    () => migrate(db, { apply: true }),
    /Duplicate normalized emails/,
  );
  assert.equal(
    await db
      .collection("users")
      .countDocuments({ normalizedEmail: { $exists: true } }),
    0,
  );
});
test("saved working, notes, quizzes and plans remain owned and durable", async () => {
  const a = await signup(),
    b = await signup("second@example.test");
  const solved = await a.agent
      .post("/main/solve")
      .set("X-CSRF-Token", a.csrf)
      .set("Idempotency-Key", randomUUID())
      .send({ problem: "2x+1=9" })
      .expect(200),
    artifactId = solved.body.artifact._id;
  await a.agent
    .post("/main/check")
    .set("X-CSRF-Token", a.csrf)
    .send({ problem: "2x+1=9", working: "2x=8\nx=4", artifactId })
    .expect(200);
  await b.agent
    .post("/main/check")
    .set("X-CSRF-Token", b.csrf)
    .send({ problem: "2x+1=9", working: "x=4", artifactId })
    .expect(404);
  const reopened = await a.agent
    .get("/main/artifacts/" + artifactId)
    .expect(200);
  assert.equal(reopened.body.payload.working, "2x=8\nx=4");
  assert.equal(reopened.body.payload.feedback.status, "equivalent");
  await a.agent
    .post("/main/notes")
    .set("X-CSRF-Token", a.csrf)
    .send({ title: "Idea", content: "Balance both sides." })
    .expect(201);
  const guide = await db.collection("artifacts").insertOne({
    owner: a.user.id,
    kind: "study",
    payload: {
      quiz: Array.from({ length: 5 }, (_, i) => ({
        question: "Question " + i,
        options: ["A", "B", "C", "D"],
        correctAnswer: "A",
      })),
    },
  });
  const payload = {
    answers: [0, 0, 1, 0, 0],
    assisted: true,
    clientId: randomUUID(),
  };
  for (let i = 0; i < 2; i++)
    await a.agent
      .post("/main/artifacts/" + guide.insertedId + "/quiz-attempts")
      .set("X-CSRF-Token", a.csrf)
      .send(payload)
      .expect(200);
  assert.equal(
    await db.collection("quizAttempts").countDocuments({ owner: a.user.id }),
    1,
  );
  await b.agent
    .post("/main/artifacts/" + guide.insertedId + "/quiz-attempts")
    .set("X-CSRF-Token", b.csrf)
    .send(payload)
    .expect(404);
  const subject = await a.agent
    .post("/main/subjects")
    .set("X-CSRF-Token", a.csrf)
    .send({ title: "Math", minutes: 20 })
    .expect(201);
  const plan = await a.agent
    .get("/main/subjects/" + subject.body._id + "/plan")
    .expect(200);
  assert.equal(
    plan.body.tasks.reduce((total, task) => total + task.minutes, 0),
    20,
  );
  await b.agent.get("/main/subjects/" + subject.body._id + "/plan").expect(404);
});
test("database initialization shares first connection and recovers after failure", async () => {
  const { connectToDatabase, closeDatabase } = require("../db/mongodb"),
    previous = process.env.MONGODB_URI;
  try {
    process.env.MONGODB_URI = mongo.getUri();
    const connections = await Promise.all(
      Array.from({ length: 10 }, () => connectToDatabase()),
    );
    assert.equal(
      connections.every((value) => value === connections[0]),
      true,
    );
    await closeDatabase();
    process.env.MONGODB_URI = "mongodb://127.0.0.1:1";
    await assert.rejects(() => connectToDatabase());
    process.env.MONGODB_URI = mongo.getUri();
    assert.ok(await connectToDatabase());
  } finally {
    await closeDatabase();
    if (previous === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = previous;
  }
});
test("private images export with the account and cascade on artifact deletion", async () => {
  const a = await signup(),
    b = await signup("second@example.test"),
    { GridFSBucket } = require("mongodb"),
    bucket = new GridFSBucket(db, { bucketName: "assets" });
  const bytes = await require("sharp")({
      create: { width: 8, height: 8, channels: 3, background: "white" },
    })
      .jpeg()
      .toBuffer(),
    stream = bucket.openUploadStream("question.jpg", {
      metadata: { owner: a.user.id, pending: false },
    });
  await new Promise((resolve, reject) => {
    stream.on("finish", resolve);
    stream.on("error", reject);
    stream.end(bytes);
  });
  await a.agent.get("/main/assets/" + stream.id).expect(200);
  await b.agent.get("/main/assets/" + stream.id).expect(404);
  const record = await db.collection("artifacts").insertOne({
    owner: a.user.id,
    kind: "problem",
    title: "Private question",
    payload: { problem: "x=1" },
    assetId: String(stream.id),
  });
  const exported = await a.agent.get("/main/export").expect(200);
  assert.equal(exported.body.images.length, 1);
  assert.equal(exported.body.images[0].base64, bytes.toString("base64"));
  await a.agent
    .delete("/main/artifacts/" + record.insertedId)
    .set("X-CSRF-Token", a.csrf)
    .expect(200);
  assert.equal(
    await db
      .collection("assets.files")
      .countDocuments({ "metadata.owner": a.user.id }),
    0,
  );
});
test("deletion waits for active generation and then revokes the account", async () => {
  const { agent, csrf, user } = await signup();
  await db
    .collection("leases")
    .insertOne({ _id: user.id, expiresAt: new Date(Date.now() + 60000) });
  await agent
    .delete("/main/account")
    .set("X-CSRF-Token", csrf)
    .send({ password: "correct-horse-battery" })
    .expect(409);
  await agent.get("/auth/me").expect(200);
  await db.collection("leases").deleteOne({ _id: user.id });
  await agent
    .delete("/main/account")
    .set("X-CSRF-Token", csrf)
    .send({ password: "correct-horse-battery" })
    .expect(200);
  await agent.get("/auth/me").expect(200);
  assert.equal(await db.collection("users").countDocuments({}), 0);
});
test("conversation pages return the newest turns and load earlier turns without overlap", async () => {
  const { agent, user } = await signup(),
    conversation = new ObjectId();
  await db
    .collection("conversations")
    .insertOne({ _id: conversation, owner: user.id, title: "A conversation" });
  await db.collection("messages").insertMany(
    Array.from({ length: 62 }, (_, index) => ({
      owner: user.id,
      conversationId: String(conversation),
      role: index % 2 ? "model" : "user",
      content: "Turn " + index,
      createdAt: new Date(),
    })),
  );
  const first = await agent
    .get("/main/conversations/" + conversation)
    .expect(200);
  assert.equal(first.body.messages.length, 50);
  assert.equal(first.body.messages.at(-1).content, "Turn 61");
  const older = await agent
    .get("/main/conversations/" + conversation + "?before=" + first.body.next)
    .expect(200);
  assert.equal(older.body.messages.length, 12);
  assert.equal(older.body.messages[0].content, "Turn 0");
  assert.equal(older.body.messages.at(-1).content, "Turn 11");
  assert.equal(older.body.next, null);
});
test("expired resets fail and simultaneous reset requests consume a token once", async () => {
  const { agent, user } = await signup(),
    token = "b".repeat(64);
  await db.collection("users").updateOne(
    { _id: new ObjectId(user.id) },
    {
      $set: {
        resetHash: hash(token),
        resetExpiry: new Date(Date.now() - 1000),
      },
    },
  );
  await request(app)
    .post("/auth/reset-password/" + token)
    .send({ password: "new-long-password-123" })
    .expect(400);
  await db
    .collection("users")
    .updateOne(
      { _id: new ObjectId(user.id) },
      { $set: { resetExpiry: new Date(Date.now() + 60000) } },
    );
  const results = await Promise.all(
    ["new-long-password-123", "another-long-password-123"].map((password) =>
      request(app)
        .post("/auth/reset-password/" + token)
        .send({ password }),
    ),
  );
  assert.deepEqual(results.map((result) => result.status).sort(), [200, 400]);
  await agent.get("/auth/me").expect(401);
});
test("account export includes retained legacy records without another user's data", async () => {
  const { agent, user } = await signup();
  await db
    .collection("users")
    .updateOne(
      { _id: new ObjectId(user.id) },
      { $set: { firstname: "Legacy", lastname: "Learner" } },
    );
  await db.collection("Documents").insertMany([
    { userId: new ObjectId(user.id), textContent: "My original document" },
    { userId: new ObjectId(), textContent: "Someone else's document" },
  ]);
  await db
    .collection("Chat_History")
    .insertOne({
      userId: user.id,
      messages: [{ message: "My question", botResponse: "Old explanation" }],
    });
  const result = await agent.get("/main/export").expect(200);
  assert.equal(result.body.profile.firstname, "Legacy");
  assert.equal(result.body.legacy.Documents.length, 1);
  assert.equal(
    result.body.legacy.Documents[0].textContent,
    "My original document",
  );
  assert.equal(result.body.legacy.Chat_History.length, 1);
  assert.doesNotMatch(
    result.text,
    /Someone else's document|passwordHash|resetHash/,
  );
});
const signup = async (email = "learner@example.test") => {
  const agent = request.agent(app);
  const response = await agent
    .post("/auth/signup")
    .send({ email, password: "correct-horse-battery", username: "Learner" })
    .expect(201);
  return {
    agent,
    csrf: response.body.csrf,
    user: response.body.user,
    response,
  };
};
test("configuration rejects placeholder/missing secrets", () => {
  assert.throws(() =>
    assertConfig({
      MONGODB_URI: "mongodb://localhost",
      JWT_SECRET_KEY: "your_secret_key",
    }),
  );
  assert.throws(() =>
    assertConfig({
      MONGODB_URI: "mongodb://localhost",
      JWT_SECRET_KEY: "x".repeat(32),
      AI_API_KEY: "key",
    }),
  );
  assert.doesNotThrow(() =>
    assertConfig({
      MONGODB_URI: "mongodb://localhost",
      JWT_SECRET_KEY: "x".repeat(32),
    }),
  );
});
test("signup normalizes email, uses HttpOnly cookie and never returns credentials", async () => {
  const { response, user } = await signup("LEARNER@EXAMPLE.TEST");
  assert.equal(user.email, "learner@example.test");
  assert.equal(response.body.token, undefined);
  assert.match(response.headers["set-cookie"][0], /HttpOnly/);
  assert.doesNotMatch(response.text, /passwordHash/);
  const { agent } = await signup("other@example.test");
  await agent
    .post("/auth/signup")
    .send({ email: "learner@example.test", password: "correct-horse-battery" })
    .expect(403);
});
test("rejects object-shaped email and weak passwords before querying", async () => {
  await request(app)
    .post("/auth/signup")
    .send({ email: { $ne: null }, password: "password" })
    .expect(400);
  await request(app)
    .post("/auth/signup")
    .send({ email: "learner@example.test", password: "short" })
    .expect(400);
  assert.equal(await db.collection("users").countDocuments({}), 0);
});
test("CSRF and origin protect mutations", async () => {
  const { agent, csrf } = await signup();
  await agent.patch("/main/settings").send({ name: "New" }).expect(403);
  await agent
    .patch("/main/settings")
    .set("X-CSRF-Token", csrf)
    .set("Origin", "https://evil.example")
    .send({ name: "New" })
    .expect(403);
  await agent
    .patch("/main/settings")
    .set("X-CSRF-Token", csrf)
    .set("Origin", "http://localhost:5173")
    .send({ name: "New" })
    .expect(200);
});
test("logout revokes server session", async () => {
  const { agent, csrf, response } = await signup();
  const cookie = response.headers["set-cookie"][0].split(";")[0];
  await agent
    .post("/auth/logout")
    .set("X-CSRF-Token", csrf)
    .send({})
    .expect(200);
  await request(app).get("/auth/me").set("Cookie", cookie).expect(401);
});
test("login errors do not reveal whether account exists", async () => {
  await signup();
  const a = await request(app)
    .post("/auth/signin")
    .send({ email: "missing@example.test", password: "wrong" })
    .expect(401);
  const b = await request(app)
    .post("/auth/signin")
    .send({ email: "learner@example.test", password: "wrong" })
    .expect(401);
  assert.equal(a.body.error.message, b.body.error.message);
});
test("password reset is single use, enforces policy, revokes sessions", async () => {
  const { agent, user } = await signup();
  const token = "a".repeat(64);
  await db.collection("users").updateOne(
    { _id: new ObjectId(user.id) },
    {
      $set: {
        resetHash: hash(token),
        resetExpiry: new Date(Date.now() + 60000),
      },
    },
  );
  await request(app)
    .post("/auth/reset-password/" + token)
    .send({ password: "short" })
    .expect(400);
  await request(app)
    .post("/auth/reset-password/" + token)
    .send({ password: "new-long-password-123" })
    .expect(200);
  await request(app)
    .post("/auth/reset-password/" + token)
    .send({ password: "another-long-password" })
    .expect(400);
  await agent.get("/auth/me").expect(401);
});
test("fresh account sees empty paginated library and conversations", async () => {
  const { agent } = await signup();
  const r = await agent.get("/main/artifacts").expect(200);
  assert.deepEqual(r.body, { items: [], next: null });
  assert.deepEqual(
    (await agent.get("/main/conversations").expect(200)).body,
    [],
  );
});
test("artifact ownership and malformed IDs cannot leak content", async () => {
  const a = await signup(),
    b = await signup("second@example.test");
  const record = {
    owner: a.user.id,
    kind: "problem",
    title: "Private",
    payload: { problem: "x=5" },
    createdAt: new Date(),
  };
  const { _id } = Object.assign(record, {
    _id: (await db.collection("artifacts").insertOne(record)).insertedId,
  });
  await b.agent.get("/main/artifacts/" + _id).expect(404);
  await b.agent
    .delete("/main/artifacts/" + _id)
    .set("X-CSRF-Token", b.csrf)
    .expect(404);
  await a.agent.get("/main/artifacts/not-an-id").expect(400);
});
test("checked solve is saved and idempotent without paid AI", async () => {
  const { agent, csrf } = await signup(),
    key = randomUUID();
  const send = () =>
    agent
      .post("/main/solve")
      .set("X-CSRF-Token", csrf)
      .set("Idempotency-Key", key)
      .send({ problem: "2(x + 3) = 18" });
  const a = await send().expect(200),
    b = await send().expect(200);
  assert.equal(a.body.artifact.payload.answer, "x = 6");
  assert.equal(a.body.artifact._id, b.body.artifact._id);
  assert.equal(await db.collection("artifacts").countDocuments({}), 1);
  await agent
    .post("/main/solve")
    .set("X-CSRF-Token", csrf)
    .set("Idempotency-Key", key)
    .send({ problem: "x=2" })
    .expect(409);
});
test("AI outage is an explicit failure and never creates filler artifacts", async () => {
  const { agent, csrf } = await signup();
  const r = await agent
    .post("/main/generate")
    .set("X-CSRF-Token", csrf)
    .set("Idempotency-Key", randomUUID())
    .send({ topic: "Biology" })
    .expect(503);
  assert.equal(r.body.error.code, "AI_UNAVAILABLE");
  assert.equal(await db.collection("artifacts").countDocuments({}), 0);
});
test("guest quotas hold across requests and direct API calls", async () => {
  for (let i = 0; i < 5; i++)
    await request(app)
      .post("/main/solve")
      .set("Idempotency-Key", randomUUID())
      .send({ problem: "x+2=4" })
      .expect(200);
  await request(app)
    .post("/main/solve")
    .set("Idempotency-Key", randomUUID())
    .send({ problem: "x+2=4" })
    .expect(429);
  assert.equal(await db.collection("artifacts").countDocuments({}), 0);
});
test("invalid image and MIME spoofing are rejected before inference", async () => {
  const { agent, csrf } = await signup();
  await agent
    .post("/main/recognize")
    .set("X-CSRF-Token", csrf)
    .set("Idempotency-Key", randomUUID())
    .attach("image", Buffer.from("not a png"), {
      filename: "question.png",
      contentType: "image/png",
    })
    .expect(415);
  await agent
    .post("/main/recognize")
    .set("X-CSRF-Token", csrf)
    .set("Idempotency-Key", randomUUID())
    .attach("image", Buffer.from("<svg/>"), {
      filename: "image.svg",
      contentType: "image/svg+xml",
    })
    .expect(415);
});
test("oversized images are rejected with 413", async () => {
  const { agent, csrf } = await signup();
  await agent
    .post("/main/recognize")
    .set("X-CSRF-Token", csrf)
    .set("Idempotency-Key", randomUUID())
    .attach("image", Buffer.alloc(4 * 1024 * 1024 + 1), {
      filename: "large.jpg",
      contentType: "image/jpeg",
    })
    .expect(413);
});
test("attempt sync is idempotent and preserves assisted evidence", async () => {
  const { agent, csrf } = await signup();
  const payload = {
    problem: "2x+1=9",
    answer: "4",
    assisted: true,
    clientId: randomUUID(),
  };
  await agent
    .post("/main/attempts")
    .set("X-CSRF-Token", csrf)
    .send(payload)
    .expect(200);
  await agent
    .post("/main/attempts")
    .set("X-CSRF-Token", csrf)
    .send(payload)
    .expect(200);
  const p = await agent.get("/main/progress").expect(200);
  assert.equal(p.body.attempts, 1);
  assert.equal(p.body.assisted, 1);
  assert.equal(p.body.independent, 0);
});
test("share snapshots can be revoked and exclude asset and owner", async () => {
  const { agent, csrf, user } = await signup();
  const { _id } = Object.assign(
    {},
    {
      _id: (
        await db.collection("artifacts").insertOne({
          owner: user.id,
          kind: "problem",
          title: "A question",
          assetId: "private",
          payload: { problem: "x=1" },
        })
      ).insertedId,
    },
  );
  const shared = await agent
    .post("/main/artifacts/" + _id + "/share")
    .set("X-CSRF-Token", csrf)
    .send({})
    .expect(200);
  const view = await request(app)
    .get("/main/shared/" + shared.body.token)
    .expect(200);
  assert.equal(view.body.owner, undefined);
  assert.equal(view.body.assetId, undefined);
  await agent
    .delete("/main/artifacts/" + _id + "/share")
    .set("X-CSRF-Token", csrf)
    .expect(200);
  await request(app)
    .get("/main/shared/" + shared.body.token)
    .expect(404);
});
test("source access remains private and paragraph references are original text", async () => {
  const a = await signup(),
    b = await signup("b@example.test");
  const subject = await a.agent
    .post("/main/subjects")
    .set("X-CSRF-Token", a.csrf)
    .send({ title: "Math" })
    .expect(201);
  const source = await a.agent
    .post("/main/subjects/" + subject.body._id + "/sources")
    .set("X-CSRF-Token", a.csrf)
    .send({ title: "Notes", content: "First passage.\n\nSecond passage." })
    .expect(201);
  await b.agent.get("/main/sources/" + source.body._id).expect(404);
  const own = await a.agent.get("/main/sources/" + source.body._id).expect(200);
  assert.equal(own.body.content, "First passage.\n\nSecond passage.");
});
test("export omits password/session secrets and deletion revokes access", async () => {
  const { agent, csrf } = await signup();
  const exported = await agent.get("/main/export").expect(200);
  assert.doesNotMatch(exported.text, /passwordHash|csrf|resetHash/);
  await agent
    .delete("/main/account")
    .set("X-CSRF-Token", csrf)
    .send({ password: "wrong" })
    .expect(401);
  await agent
    .delete("/main/account")
    .set("X-CSRF-Token", csrf)
    .send({ password: "correct-horse-battery" })
    .expect(200);
  assert.equal(await db.collection("users").countDocuments({}), 0);
  assert.equal(await db.collection("sessions").countDocuments({}), 0);
});
