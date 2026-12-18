const { AppError } = require("./core");
// A deliberately bounded parser: linear expressions in x, parentheses, + - * /,
// decimals, and implicit multiplication. It never evaluates JavaScript.
function expression(input) {
  const tokens =
    input
      .toLowerCase()
      .replaceAll("−", "-")
      .replaceAll("×", "*")
      .match(/\d+(?:\.\d+)?|x|[()+*/-]/g) || [];
  if (
    tokens.join("") !==
    input
      .toLowerCase()
      .replaceAll("−", "-")
      .replaceAll("×", "*")
      .replace(/\s/g, "")
  )
    throw new Error("unsupported");
  let at = 0;
  const pair = (a, b) => ({ a, b });
  function atom() {
    const t = tokens[at++];
    if (t === "+") return atom();
    if (t === "-") {
      const v = atom();
      return pair(-v.a, -v.b);
    }
    if (t === "(") {
      const v = add();
      if (tokens[at++] !== ")") throw new Error("parenthesis");
      return v;
    }
    if (t === "x") return pair(1, 0);
    if (t && /^\d/.test(t)) return pair(0, Number(t));
    throw new Error("expression");
  }
  function multiply() {
    let left = atom();
    while (
      at < tokens.length &&
      (["*", "/"].includes(tokens[at]) ||
        tokens[at] === "(" ||
        tokens[at] === "x" ||
        /^\d/.test(tokens[at]))
    ) {
      const op = ["*", "/"].includes(tokens[at]) ? tokens[at++] : "*";
      const right = atom();
      if (op === "/") {
        if (right.a !== 0 || right.b === 0) throw new Error("division");
        left = pair(left.a / right.b, left.b / right.b);
      } else {
        if (left.a !== 0 && right.a !== 0) throw new Error("nonlinear");
        left = pair(left.a * right.b + right.a * left.b, left.b * right.b);
      }
    }
    return left;
  }
  function add() {
    let left = multiply();
    while (["+", "-"].includes(tokens[at])) {
      const op = tokens[at++],
        right = multiply(),
        sign = op === "+" ? 1 : -1;
      left = pair(left.a + sign * right.a, left.b + sign * right.b);
    }
    return left;
  }
  const result = add();
  if (
    at !== tokens.length ||
    !Number.isFinite(result.a) ||
    !Number.isFinite(result.b)
  )
    throw new Error("expression");
  return result;
}
function linear(equation) {
  if (typeof equation !== "string" || equation.length > 300) return null;
  try {
    const sides = equation.split("=");
    if (sides.length !== 2) return null;
    const left = expression(sides[0]),
      right = expression(sides[1]),
      a = left.a - right.a,
      b = right.b - left.b;
    if (Math.abs(a) < 1e-10) return null;
    return { a, b, answer: b / a };
  } catch {
    return null;
  }
}
const fmt = (value) => Number(value.toFixed(8)).toString();
function solveLinear(problem) {
  const parsed = linear(problem);
  if (!parsed) return null;
  return {
    title: "Linear equation",
    topic: "Linear equations",
    problem,
    verification: "checked",
    answer: "x = " + fmt(parsed.answer),
    explanation:
      "Keep both sides balanced: perform the same operation on each side.",
    hints: [
      "What operation would remove the constant term from the side with x?",
      "Collect the x terms on one side and constants on the other. Use the same operation on both sides.",
      "Once you have a × x = b, divide both sides by a.",
    ],
    steps: [
      {
        expression: fmt(parsed.a) + "x = " + fmt(parsed.b),
        reason: "Expand brackets and collect like terms on both sides.",
      },
      {
        expression: "x = " + fmt(parsed.answer),
        reason:
          "Divide both sides by " +
          fmt(parsed.a) +
          ". Substitution into the original equation checks the answer.",
      },
    ],
  };
}
function checkWorking(problem, working) {
  const original = linear(problem);
  if (!original)
    throw new AppError(
      422,
      "UNSUPPORTED_CHECK",
      "Automatic checking currently supports linear equations in x only.",
    );
  const lines = working
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!lines.length || lines.length > 20)
    throw new AppError(
      400,
      "WORKING",
      "Enter between one and twenty equation steps.",
    );
  for (let i = 0; i < lines.length; i++) {
    const step = linear(lines[i]);
    if (!step)
      return {
        status: "uncertain",
        line: i + 1,
        feedback:
          "I cannot reliably parse this step. Write a full linear equation using x, parentheses and arithmetic symbols.",
      };
    if (Math.abs(step.answer - original.answer) > 1e-7)
      return {
        status: "incorrect",
        line: i + 1,
        feedback:
          "This is the first step that changes the solution. Check distribution, signs, and whether you applied the same operation to both sides.",
      };
  }
  return {
    status: "equivalent",
    feedback:
      "Every parsed equation has the same solution as the original. This checks equivalence, not whether every written operation was justified.",
  };
}
function practice(seed = 0) {
  const a = 2 + (Math.abs(seed) % 7),
    answer = 2 + (Math.floor(Math.abs(seed) / 7) % 10),
    b = 1 + (Math.abs(seed) % 9);
  return {
    problem: a + "x + " + b + " = " + (a * answer + b),
    topic: "Linear equations",
    answer,
    hints: [
      "Subtract " + b + " from both sides.",
      "Divide both sides by " + a + ".",
    ],
    explanation:
      "Subtract " +
      b +
      ", then divide by " +
      a +
      ". The answer is x = " +
      answer +
      ".",
  };
}
function assess(problem, answer) {
  const parsed = linear(problem);
  if (!parsed)
    throw new AppError(
      422,
      "UNSUPPORTED_CHECK",
      "This problem cannot be automatically checked.",
    );
  let n;
  const equation = linear(answer);
  if (equation) n = equation.answer;
  else {
    try {
      const v = expression(answer);
      if (v.a === 0) n = v.b;
    } catch {}
  }
  if (!Number.isFinite(n))
    throw new AppError(
      400,
      "ANSWER",
      "Enter a number, fraction, or equation such as x = 4.",
    );
  return Math.abs(n - parsed.answer) < 1e-7;
}
function nextReview(correct, previous = 0) {
  const days = correct
    ? Math.min(30, [1, 3, 7, 14, 30][Math.min(previous, 4)])
    : 1;
  return { intervalDays: days, dueAt: new Date(Date.now() + days * 86400000) };
}
module.exports = {
  expression,
  linear,
  solveLinear,
  checkWorking,
  practice,
  assess,
  nextReview,
};
