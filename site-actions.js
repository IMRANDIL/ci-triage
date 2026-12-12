export async function loadRun() {
  const source = new URL('./data/netdata-run.json', import.meta.url);
  const response = await fetch(source);

  if (!response.ok) {
    throw new Error(`Could not load the recorded CI run (HTTP ${response.status})`);
  }

  return response.json();
}

export function registerActions(actions) {
  actions.register({
    name: 'get_ci_run',
    description: 'Read the recorded Netdata CI run, including the original job URL, failed assertion, and local verification results. Call this before answering questions about the failure.',
    effect: 'read',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    execute: loadRun,
  });
}
