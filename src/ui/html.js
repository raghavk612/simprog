// Escaping and templates for the page's HTML strings, with no imports and no DOM, so the views in src/ui/views/ (and
// node's tests) can build markup with them. markup.js re-exports both, so every other module imports them from there.
// Text from the save or the team data goes through esc(); translated strings from t() are trusted.

// ---- Escaping and templates ----
export const esc = s =>
  String(s ?? '').replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
// html`...` lets markup be written over several indented lines: a line break and the indent after it are dropped,
// so the page gets exactly the same HTML as a one-line template. Spaces inside a line are kept.
export const html = (parts, ...values) =>
  parts.reduce(
    (out, part, i) => out + part.replace(/\n\s*/g, '') + (i < values.length ? String(values[i]) : ''),
    '',
  );
