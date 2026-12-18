const { test } = require("node:test");
const assert = require("node:assert/strict");
test("low-detail image advisory flags a blank image without claiming OCR certainty", async () => {
  const sharp = require("sharp"),
    { imageQuality } = require("../lib/image-quality");
  const blank = await sharp({
    create: { width: 50, height: 50, channels: 3, background: "white" },
  })
    .png()
    .toBuffer();
  assert.match(await imageQuality(blank), /Low image detail/);
});
const {
  linear,
  solveLinear,
  checkWorking,
  practice,
  assess,
  nextReview,
} = require("../lib/learning");
const { schemas } = require("../ai/snap_ai");
test("checks linear equations across signs, fractions, distribution and both sides", () => {
  for (const [problem, answer] of [
    ["3x+7=22", 5],
    ["2(x+3)=18", 6],
    ["-3x+2=11", -3],
    ["x/2+3=5", 4],
    ["3x+4=x+10", 3],
    [".5x=2", null],
  ]) {
    assert.equal(linear(problem)?.answer ?? null, answer);
  }
});
test("rejects unsupported nonlinear, malformed, identity, variable division and code", () => {
  for (const problem of [
    "x*x=4",
    "x/0=4",
    "1/x=3",
    "x=x",
    "x+1=2=3",
    "process.exit()=1",
    "<img onerror=alert(1)>=x",
    "x^2=4",
  ])
    assert.equal(linear(problem), null, problem);
});
test("recognizes alternative valid working and first incorrect step", () => {
  assert.equal(
    checkWorking("3x+7=22", "6x+14=44\n3x=15\nx=5").status,
    "equivalent",
  );
  const bad = checkWorking("2(x+3)=18", "2x+3=18\nx=7.5");
  assert.equal(bad.status, "incorrect");
  assert.equal(bad.line, 1);
  assert.equal(checkWorking("x+1=3", "I think x is two").status, "uncertain");
});
test("checks fractional answers and rejects malformed input", () => {
  assert.equal(assess("2x=1", "1/2"), true);
  assert.equal(assess("2x=1", "x = 0.5"), true);
  assert.equal(assess("2x=1", "2"), false);
  assert.throws(() => assess("x=2", "banana"));
});
test("generated practice keys agree with the independent solver", () => {
  for (let seed = 0; seed < 200; seed++) {
    const q = practice(seed);
    assert.equal(linear(q.problem).answer, q.answer);
    assert.equal(assess(q.problem, String(q.answer)), true);
  }
});
test("solutions and review scheduling do not imply arbitrary mastery scores", () => {
  assert.equal(solveLinear("3x+7=22").verification, "checked");
  assert.equal(nextReview(false, 4).intervalDays, 1);
  assert.equal(nextReview(true, 1).intervalDays, 3);
});
test("structured guide contract rejects filler shape and invalid answer keys", () => {
  assert.equal(
    schemas.guide.safeParse({
      studyNotes: "Notes",
      quiz: [
        { question: "Question?", options: ["A", "B", "C"], correctAnswer: "E" },
      ],
    }).success,
    false,
  );
});
