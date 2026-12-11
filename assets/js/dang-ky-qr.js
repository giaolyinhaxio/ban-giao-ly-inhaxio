(() => {
  'use strict';
  const entries = window.GIAOLY_REGISTRATION;
  if (!entries) return;

  const dialog = document.createElement('dialog');
  dialog.id = 'registration-qr-dialog';
  dialog.setAttribute('aria-labelledby', 'registration-qr-title');
  dialog.innerHTML = `
    <header class="registration-qr-header">
      <h2 id="registration-qr-title"></h2>
      <button class="registration-qr-close" type="button" aria-label="Đóng mã QR" autofocus>×</button>
    </header>
    <div class="registration-qr-body">
      <img class="registration-qr-image" width="360" height="360" alt="">
      <a class="registration-qr-open" target="_blank" rel="noopener noreferrer">Mở link đăng ký ↗</a>
    </div>`;
  document.body.append(dialog);
  const title = dialog.querySelector('h2');
  const qr = dialog.querySelector('img');
  const openLink = dialog.querySelector('a');
  const closeButton = dialog.querySelector('button');
  let trigger;
  let oldOverflow;

  closeButton.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
  dialog.addEventListener('close', () => {
    document.body.style.overflow = oldOverflow;
    if (trigger?.isConnected) trigger.focus({ preventScroll: true });
  });
  window.addEventListener('hashchange', () => { if (dialog.open) dialog.close(); });
  document.addEventListener('click', event => {
    const card = event.target.closest('[data-registration]');
    if (!card) return;
    const key = card.dataset.registration;
    if (!Object.hasOwn(entries, key)) return;
    event.preventDefault();
    if (dialog.open) return;
    trigger = card;
    const entry = entries[key];
    title.textContent = entry.title;
    qr.src = entry.qr;
    qr.alt = 'Mã QR ' + entry.title.toLocaleLowerCase('vi');
    openLink.href = entry.formUrl;
    oldOverflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = 'hidden';
    closeButton.focus({ preventScroll: true });
  });
})();
