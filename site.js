const status = document.getElementById('assistant-status');

async function startAssistant() {
  const siteBase = new URL('./', import.meta.url);
  const { boot } = await import('./runtime/index.js');

  await boot('#agent-app', {
    originUrl: siteBase.href,
    sandboxWorkerUrl: new URL('./runtime/sandbox-worker.js', siteBase).href,
  });

  status.hidden = true;
}

startAssistant().catch(error => {
  status.textContent = `Could not start the assistant (${error.message}).`;
  console.error(error);
});
