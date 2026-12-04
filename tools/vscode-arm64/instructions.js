// Looks an instruction up in instructions.json. `b.eq`, `b.lo` ... share the entry `b.cond`.
// Some instructions have one manual page per form: `operands` with a # picks the immediate form's page.
const table = require('./instructions.json');

function lookup(word, operands = '') {
  word = word.toLowerCase();
  const m = /^b\.([a-z]{2})$/.exec(word);
  if (m && table.conditions[m[1]]) {
    const meaning = table.conditions[m[1]];
    return { ...table.instructions['b.cond'], summary: `Jump when ${meaning}.`, forms: [[`${word} label`, `jump when ${meaning}`]] };
  }
  const entry = table.instructions[word];
  if (!entry) return null;
  return { ...entry, url: (operands.includes('#') && entry.immediate) || entry.url };
}

// The hover text of an instruction, as Markdown: its name, the forms it is written in with what
// each does, and the notes. `word` is the name as written.
function describe(word, entry) {
  const width = Math.max(...entry.forms.map(f => f[0].length));
  const forms = entry.forms.map(([syntax, meaning]) => `${syntax.padEnd(width)}  ; ${meaning}`);
  return [`**\`${word}\`** — ${entry.title}`, '```arm64\n' + forms.join('\n') + '\n```', (entry.notes || [entry.summary]).join('  \n')].join('\n\n');
}

module.exports = { lookup, describe, table };
