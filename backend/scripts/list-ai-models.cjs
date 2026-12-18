require("dotenv").config();
const { GoogleGenAI } = require("@google/genai");
(async () => {
  const ai = new GoogleGenAI({
    apiKey: process.env.AI_API_KEY,
    httpOptions: { timeout: 15000 },
  });
  const models = await ai.models.list({ config: { pageSize: 100 } });
  const names = [];
  for await (const model of models) {
    if (model.supportedActions?.includes("generateContent"))
      names.push(model.name);
    if (names.length >= 40) break;
  }
  console.log(
    JSON.stringify({
      configuredModel: process.env.AI_MODEL,
      availableGenerationModels: names,
    }),
  );
})().catch((error) => {
  console.error(
    JSON.stringify({
      error: "Model listing failed",
      status: error.status || "unknown",
    }),
  );
  process.exitCode = 1;
});
