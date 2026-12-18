require("dotenv").config();
if (process.argv[2]) process.env.AI_MODEL = process.argv[2];
const { generate, schemas, PROMPT_VERSION } = require("../ai/snap_ai");
(async () => {
  const result = await generate({
    task: "Transcribe the supplied equation exactly without solving. Return recognizedText, an empty uncertain array when clear, and a short title.",
    input: "2x + 1 = 9",
    schema: schemas.recognize,
    requestId: "controlled-provider-check",
  });
  if (result.recognizedText.replace(/\s/g, "") !== "2x+1=9")
    throw new Error("Fixture did not match.");
  console.log(
    JSON.stringify({
      check: "live structured-text adapter",
      passed: true,
      model: process.env.AI_MODEL,
      promptVersion: PROMPT_VERSION,
    }),
  );
})().catch((error) => {
  console.error(
    JSON.stringify({
      check: "live structured-text adapter",
      passed: false,
      code: error.code || "FIXTURE",
      message: error.code
        ? error.message
        : "The controlled fixture did not match.",
    }),
  );
  process.exitCode = 1;
});
