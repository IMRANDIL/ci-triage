import recordedRun from "../data/netdata-run.json" with { type: "json" };
import { demoQuestion } from "../demo-question.mjs";

const model = "openai/gpt-oss-20b";
const toolName = "website_get_ci_run";
const tool = {
  type: "function",
  function: {
    name: toolName,
    description: "Read the evidence for the recorded CI run.",
    parameters: { type: "object", properties: {}, additionalProperties: false },
  },
};

async function readRequest(request) {
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(text + decoder.decode());
      size += value.byteLength;
      if (size > 8192) {
        await reader.cancel();
        throw new Error("Request too large");
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

function completionResponse(delta, finishReason, headers) {
  const frame = (choice) => `data: ${JSON.stringify({ model, choices: [{ index: 0, ...choice }] })}\n\n`;
  return new Response(
    frame({ delta, finish_reason: null }) +
    frame({ delta: {}, finish_reason: finishReason }) +
    "data: [DONE]\n\n",
    { headers: { ...headers, "Content-Type": "text/event-stream" } },
  );
}

export default {
  async fetch(request, env) {
    const headers = {
      "Access-Control-Allow-Origin": env.SITE_ORIGIN,
      "Cache-Control": "no-store",
      "Vary": "Origin",
    };
    const error = (status, message) => new Response(message, { status, headers });
    if (new URL(request.url).pathname !== "/chat/completions") return error(404, "Not found");
    if (request.headers.get("Origin") !== env.SITE_ORIGIN) return error(403, "Open the CI Triage site to run the demo.");
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: { ...headers, "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "Content-Type" },
      });
    }
    if (request.method !== "POST") return error(405, "Use POST to run the demo.");

    let messages;
    try {
      ({ messages } = await readRequest(request));
    } catch {
      return error(400, "Invalid demo request.");
    }
    if (!Array.isArray(messages) || messages[1]?.role !== "user" || messages[1].content !== demoQuestion) {
      return error(400, "Select Try demo for the recorded case, or use your own provider in AI model settings.");
    }

    const firstStep = messages.length === 2;
    if (!firstStep) {
      const call = messages[2]?.tool_calls?.[0];
      const receipt = messages[3];
      try {
        const evidence = JSON.parse(receipt.content);
        if (messages.length !== 4 || messages[2].role !== "assistant" || call?.function?.name !== toolName ||
            receipt.role !== "tool" || receipt.name !== toolName || receipt.tool_call_id !== call.id ||
            evidence.status !== "succeeded" || JSON.stringify(evidence.result) !== JSON.stringify(recordedRun)) {
          return error(400, "The demo could not verify the recorded CI evidence.");
        }
      } catch {
        return error(400, "The demo could not read the recorded CI evidence.");
      }
    }

    const limit = await env.DEMO_LIMIT.limit({ key: request.headers.get("CF-Connecting-IP") || "unknown" });
    if (!limit.success) return error(429, "The demo is busy. Wait a minute and try again.");
    if (!env.GROQ_API_KEY) return error(503, "The live demo is temporarily unavailable.");

    // Build both provider requests from fixed inputs. Browser-supplied prompts,
    // tool definitions, model names, and credentials never reach Groq.
    const providerRequest = {
      model,
      max_completion_tokens: 768,
      reasoning_effort: "low",
      messages: firstStep
        ? [{ role: "user", content: demoQuestion }]
        : [
            { role: "system", content: "Use only the recorded CI evidence. Explain the exact mismatch at step 2. The response already includes a separate local verification summary. State that the cause is unknown and avoid speculating about possible causes. Recommend rerunning CI on the same commit before changing the PR. Link the original job. Answer in under 100 words." },
            { role: "user", content: `${demoQuestion}\n\nRecorded evidence:\n${JSON.stringify(recordedRun)}` },
          ],
      ...(firstStep ? { tools: [tool], tool_choice: "required" } : {}),
    };

    try {
      const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.GROQ_API_KEY}` },
        body: JSON.stringify(providerRequest),
        signal: AbortSignal.timeout(15000),
      });
      if (response.status === 429) return error(429, "The model is busy. Wait a minute and try again.");
      if (!response.ok) return error(502, "The model could not complete the demo. Try again shortly.");
      const message = (await response.json()).choices?.[0]?.message;
      if (firstStep) {
        const call = message?.tool_calls?.[0];
        if (!call?.id || call.function?.name !== toolName) return error(502, "The model did not request the CI evidence.");
        return completionResponse({ tool_calls: [{ index: 0, id: call.id, type: "function", function: { name: toolName, arguments: "{}" } }] }, "tool_calls", headers);
      }
      if (!message?.content?.trim()) return error(502, "The model returned an empty answer. Try again.");
      const { subtestPasses, packagePasses } = recordedRun.localVerification;
      const verification = `**Local verification:** The same subtest passed ${subtestPasses} runs, and the full package passed ${packagePasses} runs.`;
      return completionResponse({ content: `${verification}\n\n${message.content}` }, "stop", headers);
    } catch {
      return error(502, "The model could not complete the demo. Try again shortly.");
    }
  },
};
