import assert from "node:assert/strict";
import { generateJson } from "../lib/ai/provider";
import { object, string } from "../lib/ai/schema";

async function main() {
  assert(process.env.GROQ_API_KEY, "The configured environment did not supply GROQ_API_KEY.");
  const models = await fetch("https://api.groq.com/openai/v1/models", {
    headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
    signal: AbortSignal.timeout(10_000),
  });
  assert.equal(models.status, 200, "Groq model listing failed");
  const body = await models.json() as { data: { id: string }[] };
  for (const lightweight of [false, true]) {
    const id = lightweight ? process.env.GROQ_LIGHTWEIGHT_MODEL || "openai/gpt-oss-20b" :
      process.env.GROQ_PRIMARY_MODEL || "openai/gpt-oss-120b";
    assert(body.data.some((model) => model.id === id), `${id} unavailable to this account.`);
    const draft = await generateJson({
      prompt: "Return one bullet stating that the candidate documented a test plan. Keep these facts exactly.",
      schema: object({ bullet: string }), tokens: 1400, lightweight,
    }) as { bullet: string };
    assert.match(draft.bullet, /test plan/i);
    console.log(`PASS ${id}: listed and returned a valid structured completion`);
  }
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
