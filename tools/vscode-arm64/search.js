// Finds instructions and directives from what was typed where a statement starts:
// the start of a name ("ma" -> madd) or words about what it does ("read from memory" -> ldr, ldrb ...).
const table = require('./instructions.json');

const STOP = new Set('a an the to from of in into on at by for with and or if is it as when than that this do does two number numbers'.split(' '));
const words = text => text.toLowerCase().split(/[^a-z0-9.]+/).filter(Boolean);

// Everything that can be offered: [{ name, kind, summary, keys, text }].
function corpus(macroNames = []) {
  const out = [];
  const add = (name, kind, summary, keywords = '') =>
    out.push({ name, kind, summary, keys: words(keywords), text: words(summary.replace(/`[^`]*`/g, ' ')) });
  for (const [name, e] of Object.entries(table.instructions))
    if (name !== 'b.cond') add(name, 'instruction', e.summary, e.keywords);
  for (const [cond, meaning] of Object.entries(table.conditions))
    add(`b.${cond}`, 'instruction', `Jump when ${meaning}.`, `jump branch if conditional ${meaning}`);
  for (const [name, summary] of Object.entries(table.directives)) add(name, 'directive', summary, table.directiveKeywords[name]);
  for (const name of macroNames) add(name, 'macro', 'A macro defined in this file.');
  return out;
}

// The entries that fit `typed`, best first. An empty `typed` gives everything.
function search(typed, macroNames = []) {
  const all = corpus(macroNames);
  const query = typed.trim().toLowerCase();
  if (!query) return all;
  const wanted = words(query).filter(w => !STOP.has(w));
  const single = !/\s/.test(query);
  const fits = (k, w) => k.startsWith(w) || (k.length >= 4 && w.startsWith(k));
  const hit = (list, w) => list.some(k => fits(k, w));
  return all
    .map((entry, order) => {
      let score = 0;
      if (single && entry.name.startsWith(query)) score += 100 - (entry.name.length - query.length);
      for (const w of wanted) {
        if (hit(entry.keys, w)) score += 3;
        else if (w.length >= 3 && hit(entry.text, w)) score += 1;
      }
      return { entry, score, order };
    })
    .filter(r => r.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)   // ties: the table's order, plain forms first
    .slice(0, 15)
    .map(r => r.entry);
}

// What is typed where a statement starts, or null when the cursor is elsewhere: in a comment, or in
// the operands of an instruction. `before` is the line up to the cursor; `known(word)` says whether
// a first word is already an instruction, directive or macro (then what follows it is operands).
function typedStatement(before, known) {
  if (/\/\/|;|"/.test(before)) return null;
  const m = /^(\s*(?:[A-Za-z_.$][A-Za-z0-9_.$]*:\s*)?)(.*)$/.exec(before);
  const typed = m[2];
  if (/[,#\[\]@=']/.test(typed)) return null;
  const first = /^(\S+)\s/.exec(typed);
  if (first && known(first[1])) return null;
  return { start: m[1].length, typed };
}

module.exports = { search, typedStatement };
