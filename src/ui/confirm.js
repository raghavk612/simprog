// The yes/no confirm (dialogs.js re-exports it). No imports beyond strings and markup, so node's tests can run it.
import { t } from '../i18n/index.js';
import { html, esc } from './html.js';

// Styled in-page replacement for confirm(): resolves true only on the yes button. The safe (no) button has focus first, Esc / backdrop / no all resolve false. Own <dialog>, so it can stack on top of the player modal.
// With `detail` it resolves how it was answered instead: 'yes', 'no' (the no button) or 'dismiss' (Escape, the
// backdrop, or shut by anything else), for a caller whose no button does something a dismissal should not.
export function confirmDialog(
  message,
  { yes = t('confirm.yes'), no = t('confirm.no'), danger = false, detail = false } = {},
) {
  return new Promise(resolve => {
    const prev = document.activeElement,
      d = document.createElement('dialog');
    let done = false;
    d.className = 'confirm-dlg';
    d.setAttribute('role', 'alertdialog');
    d.setAttribute('aria-labelledby', 'confirm-msg');
    d.innerHTML = html`
      <div class="modal-content">
        <p id="confirm-msg">${esc(message)}</p>
        <div class="confirm-actions">
          <button type="button" class="secondary" data-no>${esc(no)}</button><button type="button" class="primary${danger ? ' danger' : ''}" data-yes>${esc(yes)}</button>
        </div>
      </div>`;
    // The answer (yes, no, the backdrop, Escape) or any other close: the dialog leaves the page and focus goes back to
    // what opened it now, once. Chrome fires the close event a while after the dialog shuts, so waiting for it left the
    // shut dialog's buttons in the page and gave focus back late, over what had been focused since.
    const end = how => {
      if (done) return;
      done = true;
      const active = document.activeElement,
        heldFocus = !active || active === document.body || d.contains(active);
      if (d.open) d.close();
      d.remove();
      if (heldFocus && prev && prev !== document.body && prev.isConnected)
        prev.focus({ preventScroll: true });
      resolve(detail ? how : how === 'yes');
    };
    d.addEventListener('click', e => {
      if (e.target.closest('[data-yes]')) end('yes');
      else if (e.target.closest('[data-no]')) end('no');
      else if (e.target === d) end('dismiss');
    });
    d.addEventListener('cancel', e => {
      e.preventDefault();
      end('dismiss');
    });
    d.addEventListener('keydown', e => {
      if (e.key !== 'Tab') e.stopPropagation();
    });
    d.addEventListener('close', () => end('dismiss')); // shut by anything else; after an answer it does nothing
    document.body.append(d);
    d.showModal();
    d.querySelector('[data-no]').focus();
  });
}
