const express = require("express");
const {
  AppError,
  wrap,
  parse,
  text,
  z,
  id,
  randomToken,
  hash,
} = require("../lib/core");
const { requireUser, limiter } = require("../lib/security");
const {
  linear,
  assess,
  solveLinear,
  checkWorking,
} = require("../lib/learning");
module.exports = function classes(db) {
  const router = express.Router();
  router.use(requireUser);
  async function access(value, owner, teacherOnly = false) {
    const record = await db.collection("classes").findOne({ _id: id(value) });
    if (!record) throw new AppError(404, "NOT_FOUND", "Class unavailable.");
    if (record.disabledAt)
      throw new AppError(
        403,
        "CLASS_PAUSED",
        "This class has been paused. Contact support.",
      );
    const teacher = record.owner === owner;
    if (
      !teacher &&
      (teacherOnly ||
        !(await db
          .collection("memberships")
          .findOne({ classId: value, owner })))
    )
      throw new AppError(404, "NOT_FOUND", "Class unavailable.");
    return { ...record, teacher };
  }
  router.get(
    "/",
    wrap(async (req, res) => {
      const membership = await db
        .collection("memberships")
        .find({ owner: req.owner })
        .limit(100)
        .toArray();
      const items = await db
        .collection("classes")
        .find(
          {
            $or: [
              { owner: req.owner },
              { _id: { $in: membership.map((m) => id(m.classId)) } },
            ],
          },
          { projection: { codeHash: 0 } },
        )
        .limit(100)
        .toArray();
      res.json(
        items.map((record) => ({
          ...record,
          role: record.owner === req.owner ? "teacher" : "student",
          owner: undefined,
        })),
      );
    }),
  );
  router.post(
    "/",
    limiter(db, "create-class", 10, 86400000),
    wrap(async (req, res) => {
      const { title } = parse(z.object({ title: text(100) }), req.body),
        code = randomToken().slice(0, 12);
      const record = {
        owner: req.owner,
        title,
        codeHash: hash(code),
        createdAt: new Date(),
      };
      record._id = (
        await db.collection("classes").insertOne(record)
      ).insertedId;
      res.status(201).json({ id: String(record._id), code, title });
    }),
  );
  router.post(
    "/join",
    limiter(db, "join-class", 15, 900000),
    wrap(async (req, res) => {
      const { code } = parse(
        z.object({
          code: z
            .string()
            .trim()
            .toLowerCase()
            .regex(/^[a-f\d]{12}$/),
        }),
        req.body,
      );
      const record = await db
        .collection("classes")
        .findOne({ codeHash: hash(code) });
      if (!record)
        throw new AppError(404, "INVITE", "Invite code unavailable.");
      if (record.disabledAt)
        throw new AppError(
          403,
          "CLASS_PAUSED",
          "This class has been paused. Contact support.",
        );
      if (record.owner === req.owner)
        throw new AppError(400, "TEACHER", "You already manage this class.");
      await db.collection("memberships").updateOne(
        { owner: req.owner, classId: String(record._id) },
        {
          $setOnInsert: {
            owner: req.owner,
            classId: String(record._id),
            createdAt: new Date(),
          },
        },
        { upsert: true },
      );
      res.json({ id: String(record._id) });
    }),
  );
  router.get(
    "/:id",
    wrap(async (req, res) => {
      const record = await access(req.params.id, req.owner);
      const assignments = await db
        .collection("assignments")
        .find({ classId: req.params.id })
        .sort({ _id: -1 })
        .limit(100)
        .toArray();
      const submissions = await db
        .collection("submissions")
        .find(
          record.teacher
            ? { classId: req.params.id }
            : { classId: req.params.id, owner: req.owner },
        )
        .limit(1000)
        .toArray();
      const members = record.teacher
        ? await db
            .collection("memberships")
            .countDocuments({ classId: req.params.id })
        : undefined;
      res.json({
        id: req.params.id,
        title: record.title,
        teacher: record.teacher,
        assignments,
        submissions,
        members,
      });
    }),
  );
  router.post(
    "/:id/invite",
    wrap(async (req, res) => {
      await access(req.params.id, req.owner, true);
      const code = randomToken().slice(0, 12);
      await db
        .collection("classes")
        .updateOne(
          { _id: id(req.params.id) },
          { $set: { codeHash: hash(code) } },
        );
      res.json({ code });
    }),
  );
  router.post(
    "/:id/assignments",
    wrap(async (req, res) => {
      await access(req.params.id, req.owner, true);
      const input = parse(
        z.object({
          title: text(100),
          problem: text(300),
          instructions: text(2000).optional(),
        }),
        req.body,
      );
      if (!linear(input.problem))
        throw new AppError(
          422,
          "SUPPORTED_TOPICS",
          "The classroom pilot supports checked linear equations only.",
        );
      const record = {
        ...input,
        owner: req.owner,
        classId: req.params.id,
        createdAt: new Date(),
      };
      record._id = (
        await db.collection("assignments").insertOne(record)
      ).insertedId;
      res.status(201).json(record);
    }),
  );
  router.post(
    "/:id/assignments/:assignmentId/submit",
    wrap(async (req, res) => {
      const record = await access(req.params.id, req.owner);
      if (record.teacher)
        throw new AppError(
          400,
          "TEACHER",
          "Teachers can review assigned work, not submit as students.",
        );
      const assignment = await db
        .collection("assignments")
        .findOne({ _id: id(req.params.assignmentId), classId: req.params.id });
      if (!assignment)
        throw new AppError(404, "NOT_FOUND", "Assignment unavailable.");
      const input = parse(
          z.object({
            answer: text(300),
            working: z.string().max(4000),
            assisted: z.boolean(),
          }),
          req.body,
        ),
        correct = assess(assignment.problem, input.answer);
      const user = await db.collection("users").findOne({ _id: id(req.owner) });
      let workingCheck = {
        status: "not_provided",
        feedback: "No working submitted.",
      };
      if (input.working.trim()) {
        try {
          workingCheck = checkWorking(assignment.problem, input.working);
        } catch (error) {
          if (error instanceof AppError)
            workingCheck = { status: "uncertain", feedback: error.message };
          else throw error;
        }
      }
      const submission = {
        ...input,
        owner: req.owner,
        studentName: user.username,
        classId: req.params.id,
        assignmentId: req.params.assignmentId,
        correct,
        workingCheck,
        createdAt: new Date(),
      };
      await db
        .collection("submissions")
        .updateOne(
          { owner: req.owner, assignmentId: req.params.assignmentId },
          { $set: submission },
          { upsert: true },
        );
      res.json({
        correct,
        workingCheck,
        answer: solveLinear(assignment.problem).answer,
        feedback: correct
          ? "Your answer is correct."
          : "Check signs and apply the same operation to both sides.",
      });
    }),
  );
  router.delete(
    "/:id",
    wrap(async (req, res) => {
      await access(req.params.id, req.owner, true);
      for (const name of ["memberships", "assignments", "submissions"])
        await db.collection(name).deleteMany({ classId: req.params.id });
      await db
        .collection("classes")
        .deleteOne({ _id: id(req.params.id), owner: req.owner });
      res.json({ message: "Class and assigned-work records deleted." });
    }),
  );
  return router;
};
