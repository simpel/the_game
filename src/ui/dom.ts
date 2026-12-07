/** Element by id. Loose on purpose: the game's DOM is fixed in index.html. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const $ = (id: string): any => document.getElementById(id);

export const escapeHtml = (t: unknown): string => String(t).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
