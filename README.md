# CI Triage

CI Triage helps contributors and maintainers decide what to do after a CI failure. It puts the failed assertion, local verification, and source job in one browser dashboard. An agent reads that same evidence before recommending a next step.

**[Open the live demo](https://imrandil.github.io/ci-triage/)** · [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/)

## Try the recorded case

1. Open the live site and click **Try demo**. The sample question runs without sign-in or an API key.
2. Compare the answer with the failed assertion and local verification cards.
3. Open **Developer → Execution log** and look for `RESULT website_get_ci_run` to see the agent read the site's evidence.

The Netdata CI run for PR #25261 expected `standby` at step 2 but saw `accepted`. The same subtest passed 20 local runs, and the full package passed 5 local runs. The cause is still unknown. Rerunning CI on the same commit is the recommended next step. [Original CI job](https://github.com/netdata/netdata/actions/runs/47611306275/job/149851851094?pr=25261)

## How it works

| Component | Role |
| --- | --- |
| [Recorded run](data/netdata-run.json) | Supplies the same evidence to the dashboard and the agent. |
| [Site action](site-actions.js) | Exposes the recorded run through the read-only `get_ci_run` action. |
| [Agent manifest](agent-manifest.json), [network](ci_triage.network.json), and [runtime](runtime/index.js) | Describe and run the agent in the browser. The [published discovery file](https://imrandil.github.io/ci-triage/.well-known/nsdeploy.json) lists the network. |
| [Demo Worker](demo-worker/worker.mjs) | Calls Groq for the fixed sample question. The provider key is stored as a Cloudflare Worker secret. |

GitHub Pages hosts the dashboard and runtime. **Try demo** analyzes one recorded case. The site performs no GitHub writes and triggers no CI reruns.

## Run locally

Clone this repository and the upstream starter into the same parent directory. From that directory, run:

```bash
git clone https://github.com/IMRANDIL/ci-triage.git
git clone --depth 1 https://github.com/cognizant-ai-labs/agentic-web.git
cd ci-triage
node ../agentic-web/skills/agentify-website/scripts/serve_site.mjs . --host localhost --port 8085
```

Open [localhost:8085](http://localhost:8085/). To test a live answer locally, use **AI model settings** with your own Groq key, model `openai/gpt-oss-20b`, and provider URL `https://api.groq.com/openai/v1`. Click **Save and start**, then send the sample question.

After editing [the agent instructions](ci_triage.hocon) or [manifest](agent-manifest.json), regenerate the network and discovery files from the repository root:

```bash
node ../agentic-web/skills/agentify-website/scripts/build_network.mjs \
  ci_triage.hocon --manifest agent-manifest.json
```

CI Triage uses the [Cognizant AI Lab Open Agentic Web starter](https://github.com/cognizant-ai-labs/agentic-web). See [runtime licensing](runtime/LICENSE.txt) for the bundled runtime.
