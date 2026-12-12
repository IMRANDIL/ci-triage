import { demoQuestion } from './demo-question.mjs';

const status = document.getElementById('assistant-status');

async function startAssistant() {
  const siteBase = new URL('./', import.meta.url);
  const { boot } = await import('./runtime/index.js');

  const { engine } = await boot('#agent-app', {
    originUrl: siteBase.href,
    sandboxWorkerUrl: new URL('./runtime/sandbox-worker.js', siteBase).href,
  });

  const demo = document.getElementById('try-demo');
  demo.hidden = !engine.publisherFundedLLM;
  const input = document.getElementById('ns-input');
  const inputBar = input.closest('.ns-inputbar');
  const syncDemo = () => {
    demo.disabled = inputBar.dataset.turnActive === 'true';
    demo.hidden = !engine.publisherFundedLLM;
  };
  new MutationObserver(syncDemo).observe(inputBar, {
    attributes: true,
    attributeFilter: ['data-turn-active'],
  });
  demo.addEventListener('click', () => {
    document.getElementById('ns-newchat').click();
    input.value = demoQuestion;
    document.getElementById('ns-send').click();
    input.focus();
  });

  status.hidden = true;
}

startAssistant().catch(error => {
  status.textContent = `Could not start the assistant (${error.message}).`;
  console.error(error);
});
