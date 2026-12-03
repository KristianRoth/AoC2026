// The parts that need no editor, so `node test.js` can check them.

const NAME = /[A-Za-z_.$][A-Za-z0-9_.$]*/;

// The line without its comment. shortcut: a // or ; inside a string ends the line here too;
// fine for finding names, upgrade if a string with a label-like word after ';' ever matters.
function code(line) {
  return line.replace(/\/\/.*$|;.*$/, '');
}

// Every name the file defines: labels, macros, and names given by .equ / .set / NAME = value.
// Returns Map name -> [{ line, column }].
function definitions(lines) {
  const found = new Map();
  lines.forEach((text, line) => {
    const m =
      /^(\s*)([A-Za-z_.$][A-Za-z0-9_.$]*):/.exec(text) ||
      /^(\s*\.(?:equ|set)\s+)([A-Za-z_.$][A-Za-z0-9_.$]*)\s*,/.exec(text) ||
      /^(\s*\.macro\s+)([A-Za-z_.$][A-Za-z0-9_.$]*)/.exec(text) ||
      /^(\s*)([A-Za-z_.$][A-Za-z0-9_.$]*)\s*=[^=]/.exec(text);
    if (!m) return;
    if (!found.has(m[2])) found.set(m[2], []);
    found.get(m[2]).push({ line, column: m[1].length });
  });
  return found;
}

// The names of the macros the file defines.
function macros(lines) {
  const names = new Set();
  for (const text of lines) {
    const m = /^\s*\.macro\s+([A-Za-z_.$][A-Za-z0-9_.$]*)/.exec(text);
    if (m) names.add(m[1]);
  }
  return names;
}

// Where macro names stand: after .macro, and as the first word of a statement that names a macro.
function macroUses(lines) {
  const names = macros(lines);
  const out = [];
  lines.forEach((text, line) => {
    const d = /^(\s*\.macro\s+)([A-Za-z_.$][A-Za-z0-9_.$]*)/.exec(text);
    if (d) return out.push({ line, start: d[1].length, length: d[2].length });
    const m = mnemonic(text);
    if (m && names.has(text.slice(m.start, m.end))) out.push({ line, start: m.start, length: m.end - m.start });
  });
  return out;
}

// Every place a constant (a name given by .equ / .set / NAME = value) stands, definitions and uses:
// [{ line, start, length }].
function constantTokens(lines) {
  const names = new Set();
  for (const text of lines) {
    const m = /^\s*\.(?:equ|set)\s+([A-Za-z_.$][A-Za-z0-9_.$]*)\s*,/.exec(text) || /^\s*([A-Za-z_.$][A-Za-z0-9_.$]*)\s*=[^=]/.exec(text);
    if (m) names.add(m[1]);
  }
  const out = [];
  for (const name of names) for (const u of uses(lines, name)) out.push({ line: u.line, start: u.column, length: name.length });
  return out;
}

// The instruction on a line and where it stands: the first word after an optional label.
// Directives (.data) and lines without an instruction give null.
function mnemonic(text) {
  const m = /^(\s*(?:[A-Za-z_.$][A-Za-z0-9_.$]*:\s*)?)([A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z]{2})?)(?![:.$@\w])/.exec(code(text));
  return m && { word: m[2].toLowerCase(), start: m[1].length, end: m[1].length + m[2].length };
}

// Is the cursor where an instruction or directive is written? `before` is the line up to the cursor:
// only blanks, an optional label, and the part of the word typed so far.
function atStatementStart(before) {
  return /^\s*(?:[A-Za-z_.$][A-Za-z0-9_.$]*:\s*)?[A-Za-z.]*$/.test(before);
}

// Every whole-word use of a name in the code part of the lines: [{ line, column }].
function uses(lines, name) {
  const escaped = name.replace(/[.$]/g, '\\$&');
  const out = [];
  lines.forEach((text, line) => {
    const re = new RegExp(`(?<![A-Za-z0-9_.$])${escaped}(?![A-Za-z0-9_.$])`, 'g');
    for (let m; (m = re.exec(code(text))); ) out.push({ line, column: m.index });
  });
  return out;
}

// The comment block directly above a line, as text ('' when there is none).
function commentAbove(lines, line) {
  const out = [];
  for (let i = line - 1; i >= 0 && /^\s*(?:;|\/\/)/.test(lines[i]); i--) out.unshift(lines[i].replace(/^\s*(?:;|\/\/) ?/, ''));
  return out.join('\n');
}

module.exports = { NAME, atStatementStart, macros, macroUses, constantTokens, definitions, mnemonic, uses, commentAbove };
