(() => {
  'use strict';

  const scope = new URL('./', document.currentScript.src);
  const workerUrl = new URL('access-worker.js', scope);
  const form = document.getElementById('access-form');
  const input = document.getElementById('access-pin');
  const button = document.getElementById('access-submit');
  const status = document.getElementById('access-status');
  let busy = false;

  function show(message, error = false) {
    status.textContent = message;
    status.dataset.error = String(error);
  }

  function setBusy(value) {
    busy = value;
    button.disabled = value;
    input.readOnly = value;
    form.setAttribute('aria-busy', String(value));
  }

  function getController() {
    const controller = navigator.serviceWorker.controller;
    return controller?.scriptURL === workerUrl.href ? controller : null;
  }

  async function connect() {
    await navigator.serviceWorker.register(workerUrl.href, {scope: scope.href, updateViaCache: 'none'});
    const active = getController();
    if (active) return active;

    // On the first visit, activation and clients.claim() take place after registration.
    return new Promise((resolve, reject) => {
      const workers = navigator.serviceWorker;
      const timeout = setTimeout(() => {
        workers.removeEventListener('controllerchange', claimed);
        reject(new Error('Worker activation timed out'));
      }, 20000);
      function claimed() {
        const controller = getController();
        if (!controller) return;
        clearTimeout(timeout);
        workers.removeEventListener('controllerchange', claimed);
        resolve(controller);
      }
      workers.addEventListener('controllerchange', claimed);
      claimed();
    });
  }

  function send(worker, message) {
    return new Promise((resolve, reject) => {
      const {port1, port2} = new MessageChannel();
      const timeout = setTimeout(fail, 60000);
      function close() {
        clearTimeout(timeout);
        port1.close();
      }
      function fail() {
        close();
        reject(new Error('Unable to contact worker'));
      }
      port1.onmessage = event => {
        close();
        resolve(event.data);
      };
      port1.onmessageerror = fail;
      try {
        worker.postMessage(message, [port2]);
      } catch {
        port2.close();
        fail();
      }
    });
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || !navigator.serviceWorker) return;
    if (!/^[0-9]{6}$/.test(input.value)) {
      input.setAttribute('aria-invalid', 'true');
      show('숫자 6자리를 입력해 주세요.', true);
      input.focus();
      return;
    }
    setBusy(true);
    show('비밀번호를 확인하고 있습니다.');
    try {
      const worker = getController() || await connect();
      const reply = await send(worker, {type: 'unlock', pin: input.value});
      input.value = '';
      if (reply?.ok === true) {
        window.location.reload();
        return;
      }
      if (reply?.error !== 'invalid') throw new Error('Unlock unavailable');
      input.setAttribute('aria-invalid', 'true');
      show('비밀번호가 일치하지 않습니다. 다시 입력해 주세요.', true);
    } catch {
      show('페이지를 열 수 없습니다. 연결을 확인한 뒤 다시 시도해 주세요.', true);
    }
    setBusy(false);
    input.focus();
  });

  input.addEventListener('input', () => {
    input.removeAttribute('aria-invalid');
    if (status.dataset.error === 'true') show('');
  });

  async function initialize() {
    setBusy(true);
    if (!window.isSecureContext || !navigator.serviceWorker || !window.crypto?.subtle) {
      show('이 브라우저에서 보안 페이지를 열 수 없습니다. 최신 브라우저에서 HTTPS 주소로 접속해 주세요.', true);
      return;
    }
    show('보안 페이지에 연결하고 있습니다.');
    try {
      const reply = await send(await connect(), {type: 'status'});
      if (reply?.ok !== true) throw new Error('Status unavailable');
      if (reply.unlocked === true) {
        window.location.reload();
        return;
      }
      show('');
    } catch {
      show('보안 페이지에 연결하지 못했습니다. 연결을 확인한 뒤 다시 시도해 주세요.', true);
    }
    setBusy(false);
  }

  initialize();
})();
