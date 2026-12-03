// Looks an instruction up in instructions.json. `b.eq`, `b.lo` ... share the entry `b.cond`.
// Some instructions have one manual page per form: `operands` with a # picks the immediate form's page.
const table = require('./instructions.json');

function lookup(word, operands = '') {
  word = word.toLowerCase();
  const m = /^b\.([a-z]{2})$/.exec(word);
  if (m && table.conditions[m[1]])
    return { ...table.instructions['b.cond'], summary: `Jump when ${table.conditions[m[1]]}.` };
  const entry = table.instructions[word];
  if (!entry) return null;
  return { summary: entry.summary, url: (operands.includes('#') && entry.immediate) || entry.url };
}

module.exports = { lookup, table };
