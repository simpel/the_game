/** Element by id. Loose on purpose: the game's DOM is fixed in index.html. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const $ = (id: string): any => document.getElementById(id);

export const escapeHtml = (t: unknown): string => String(t).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');

/**
 * Runs `work` with `btn` in its pending state: disabled, label swapped for `label` and three animated dots.
 * The label comes back when the work settles, whatever the outcome.
 */
export async function pending<T>(btn: HTMLButtonElement, label: string, work: () => Promise<T>): Promise<T> {
  if (btn.disabled) return undefined as T; // a second tap while it runs does nothing
  const was = btn.textContent;
  btn.disabled = true;
  btn.classList.add('pending');
  btn.setAttribute('aria-busy', 'true');
  btn.innerHTML = `${escapeHtml(label)}<span class="dots" aria-hidden="true"><i>.</i><i>.</i><i>.</i></span>`;
  try {
    return await work();
  } finally {
    btn.textContent = was;
    btn.disabled = false;
    btn.classList.remove('pending');
    btn.removeAttribute('aria-busy');
  }
}
