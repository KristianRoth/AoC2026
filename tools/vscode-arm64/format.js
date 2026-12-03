// The formatter. Only whitespace changes: the layout is the one of test-sample.s.
//   - labels and section-level directives (.text, .equ, .global ...) at column 0
//   - instructions and data directives (.ascii, .quad, .space ...) indented 4, operands at column 12
//   - one space after each comma, none before
//   - a comment after code at column 40 (one space when the code is longer)
//   - no trailing blanks, at most two blank lines in a row, one newline at the end
// Comment-only lines and the inside of /* ... */ are left as they are.

const INDENT = 4, OPERANDS = 12, COMMENT = 40;
const DATA = new Set(['.ascii', '.asciz', '.string', '.byte', '.short', '.hword', '.2byte', '.long', '.word', '.int',
  '.4byte', '.quad', '.8byte', '.space', '.skip', '.zero', '.fill', '.incbin']);

// Splits a line into code and comment, leaving // and ; inside "strings" and 'c' alone.
function split(line) {
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      for (i++; i < line.length && line[i] !== '"'; i++) if (line[i] === '\\') i++;
    } else if (c === "'") {
      i += line[i + 1] === '\\' ? 3 : 2;      // 'a' or '\n'
    } else if (c === ';' || (c === '/' && (line[i + 1] === '/' || line[i + 1] === '*'))) {
      return { code: line.slice(0, i), comment: line.slice(i) };
    }
  }
  return { code: line, comment: '' };
}

// Operands with single spaces: "x0,x1 ,  #1" -> "x0, x1, #1". Strings and characters are copied as they are.
function operands(text) {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      const start = i;
      for (i++; i < text.length && text[i] !== '"'; i++) if (text[i] === '\\') i++;
      out += text.slice(start, i + 1);
    } else if (c === "'") {
      const length = text[i + 1] === '\\' ? 4 : 3;
      out += text.slice(i, i + length);
      i += length - 1;
    } else if (c === ',') {
      out = out.trimEnd() + ', ';
    } else if (/\s/.test(c)) {
      if (out && !out.endsWith(' ')) out += ' ';
    } else out += c;
  }
  return out.trim();
}

function statement(code) {
  let text = code.trim(), label = '';
  const l = /^([A-Za-z_.$][A-Za-z0-9_.$]*:)\s*/.exec(text);
  if (l) { label = l[1]; text = text.slice(l[0].length); }
  if (!text) return label;

  const m = /^(\.?[A-Za-z_][A-Za-z0-9_.]*)(\s+|$)/.exec(text);
  const word = m && m[1];
  const rest = m ? text.slice(m[0].length) : '';
  const isAssignment = /^[A-Za-z_.$][A-Za-z0-9_.$]*\s*=/.test(text);
  let body;
  if (!m || isAssignment || (word.startsWith('.') && !DATA.has(word.toLowerCase()))) {
    body = text;                               // column 0; hand-aligned operands (.equ A,   1) are kept
    return label ? `${label} ${body}` : body;
  }
  const ops = operands(rest);
  body = ops ? word.padEnd(OPERANDS - INDENT - 1) + ' ' + ops : word;
  return label ? `${label} ${body}` : ' '.repeat(INDENT) + body;
}

function format(source) {
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  const out = [];
  let inBlock = false, blanks = 0;
  for (const raw of source.split(/\r?\n/)) {
    let line;
    if (inBlock) {
      line = raw.trimEnd();
      if (raw.includes('*/')) inBlock = false;
    } else {
      const { code, comment } = split(raw);
      if (comment.startsWith('/*') && !comment.includes('*/')) inBlock = true;
      if (!code.trim()) line = raw.trimEnd();                    // blank or comment-only: untouched
      else {
        const text = statement(code);
        line = comment ? (text.length < COMMENT ? text.padEnd(COMMENT) : text + ' ') + comment.trimEnd() : text;
      }
    }
    blanks = line ? 0 : blanks + 1;
    if (blanks <= 2) out.push(line);
  }
  while (out.length && !out[out.length - 1]) out.pop();
  const result = out.join(eol) + eol;
  // The guard: if anything but whitespace would change, change nothing.
  const bare = s => s.replace(/\s+/g, '');
  return bare(result) === bare(source) ? result : source;
}

module.exports = { format, split };
