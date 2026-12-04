// node test.js: checks lib.js, the instruction table and the grammar on test-sample.s
// (a copy of the worked example as first committed, so editing days/ cannot break this test).
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { atStatementStart, macroUses, constantTokens, definitions, mnemonic, uses, commentAbove } = require('./lib');

const lines = fs.readFileSync(path.join(__dirname, 'test-sample.s'), 'utf8').split('\n');
const defs = definitions(lines);
for (const name of ['_main', 'read_piece', 'next_byte', 'fail', 'buffer', 'message', 'SYS_READ', 'BUFFER_SIZE', 'message_length'])
  assert(defs.has(name), `definition of ${name} not found`);
assert(!defs.has('Limits') && !defs.has('loop'), 'a comment was taken for a label');
assert.strictEqual(lines[defs.get('read_piece')[0].line].trim(), 'read_piece:');
assert.strictEqual(uses(lines, 'buffer').length, 5); // 4 in adrp/add pairs + the definition
assert.strictEqual(uses(lines, 'fail').length, 4);    // 3 branches + the definition, none from "fail" in comments
assert(commentAbove(lines, defs.get('next_byte')[0].line).includes('for each byte'));
assert.strictEqual(commentAbove(['; one', ';', '// two', 'x:'], 3), 'one\n\ntwo');

assert.deepStrictEqual(mnemonic('    madd    x21, x21, x24, x9   // NUM'), { word: 'madd', start: 4, end: 8 });
assert.strictEqual(mnemonic('loop: b.lo  next_byte').word, 'b.lo');
assert.strictEqual(mnemonic('.data'), null);
assert.strictEqual(mnemonic('buffer:'), null);
assert.strictEqual(mnemonic('    // add x0, x0, #1'), null);

for (const before of ['', '    ', '    ma', 'loop: b.', '    .da', 'loop:'])
  assert(atStatementStart(before), `completion expected after "${before}"`);
for (const before of ['    mov ', '    mov x0, x', '    // ad', '    add x0, x1 ; a', '.equ N'])
  assert(!atStatementStart(before), `no completion expected after "${before}"`);

// Macros: defined, found where they are called, and not confused with instructions or operands.
const withMacro = ['.macro print_mem start, length', '    mov x2, \\length', '.endm', '_main:', '    print_mem buffer, #6',
  'here: print_mem buffer, #1', '    mov x0, print_mem', '    // print_mem in a comment'];
assert.deepStrictEqual(definitions(withMacro).get('print_mem'), [{ line: 0, column: 7 }]);
assert.deepStrictEqual(macroUses(withMacro), [{ line: 0, start: 7, length: 9 }, { line: 4, start: 4, length: 9 }, { line: 5, start: 6, length: 9 }]);
assert.deepStrictEqual(
  constantTokens(['.equ N, 3', 'M = N + 1', '    mov x0, #N // N', '    mov x1, #NN', 'N2: add x0, x0, M']),
  [{ line: 0, start: 5, length: 1 }, { line: 1, start: 4, length: 1 }, { line: 2, start: 13, length: 1 },
    { line: 1, start: 0, length: 1 }, { line: 4, start: 16, length: 1 }]);

// Completion by description.
const { search, typedStatement } = require('./search');
const top = (q, n = 5) => search(q).slice(0, n).map(e => e.name);
assert(top('read from memory').includes('ldr') && top('read from memory').includes('ldrb'));
assert.strictEqual(top('ma')[0], 'madd');
assert.strictEqual(top('mov')[0], 'mov');
assert.strictEqual(top('jump if equal')[0], 'b.eq');
assert(top('divide').includes('udiv'));
assert.strictEqual(top('remainder')[0], 'msub');
assert.strictEqual(top('call subroutine')[0], 'bl');
assert(top('push').includes('stp'));
assert.strictEqual(top('return')[0], 'ret');
assert.strictEqual(top('system call')[0], 'svc');
assert(top('reserve bytes of zeros').includes('.space'));
assert.strictEqual(top('.da')[0], '.data');
assert.strictEqual(search('', ['mine']).length > 100, true);
assert.strictEqual(search('zzzz').length, 0);
const known = w => ['mov', 'bl', '.equ', 'print_mem'].includes(w);
assert.deepStrictEqual(typedStatement('    read from mem', known), { start: 4, typed: 'read from mem' });
assert.deepStrictEqual(typedStatement('loop: ma', known), { start: 6, typed: 'ma' });
for (const before of ['    mov x', '    bl pri', '    add x0, x', '    // read from', '.equ N', '    print_mem buf', '    ldr x0, [x'])
  assert.strictEqual(typedStatement(before, known), null, `no completion expected after "${before}"`);

// The formatter: the sample is already in its style, messy input comes out in it, and twice is the same as once.
const { format } = require('./format');
const sample = fs.readFileSync(path.join(__dirname, 'test-sample.s'), 'utf8');
assert.strictEqual(format(sample), sample, 'the formatter changes the sample');
const messy = [
  'loop:   ',
  '\tmov x0,#1   // one',
  "  sub   w9 ,w9,  #';'   ; semicolon char, then a comment",
  '    .ascii "a; b // c,d\\n"  // text',
  'stp x29,x30,[sp,#-16]!',
  '        .equ   N,   3',
  'N2 = N+1',
  'b.lo loop', '', '', '', '',
  'add x1, x1, a_rather_long_label_name@PAGEOFF // past column forty',
  '/* block', '   kept  as,is */',
  'end: ret', '', ''].join('\n');
const tidy = [
  'loop:',
  '    mov     x0, #1                      // one',
  "    sub     w9, w9, #';'                ; semicolon char, then a comment",
  '    .ascii  "a; b // c,d\\n"'.padEnd(40) + '// text',
  '    stp     x29, x30, [sp, #-16]!',
  '.equ   N,   3',
  'N2 = N+1',
  '    b.lo    loop', '', '',
  '    add     x1, x1, a_rather_long_label_name@PAGEOFF // past column forty',
  '/* block', '   kept  as,is */',
  'end: ret', ''].join('\n');
assert.strictEqual(format(messy), tidy);
assert.strictEqual(format(tidy), tidy);
assert.strictEqual(format('a:\r\nret\r\n'), 'a:\r\n    ret\r\n');

// Every instruction the worked example and the reference use has an entry with a link.
const table = require('./instructions.json');
const { lookup, describe } = require('./instructions');
const used = new Set(lines.map(l => mnemonic(l)).filter(Boolean).map(m => m.word));
for (const m of fs.readFileSync(path.join(__dirname, '../../docs/arm64-macos.md'), 'utf8').matchAll(/`([a-z]+(?:\.[a-z]{2})?)(?: [^`]*)?`/g))
  if (lookup(m[1])) used.add(m[1]);
for (const word of used) {
  const entry = lookup(word);
  assert(entry, `no entry for ${word}`);
  assert(/^https:\/\//.test(entry.url), `no link for ${word}`);
}
assert(lookup('add', ' x0, x1, #1').url.endsWith('add_addsub_imm.html'));
assert(lookup('add', ' x0, x1, x2').url.endsWith('add_addsub_shift.html'));
assert(lookup('b.lo').summary.includes('unsigned'));
for (const [word, entry] of Object.entries(table.instructions)) {
  assert(entry.summary && entry.url && entry.title && entry.notes.length, `incomplete entry ${word}`);
  assert(entry.forms.length && entry.forms.every(f => f.length === 2 && (word === 'b.cond' || f[0].split(' ')[0] === word)), `forms of ${word}`);
}
assert(describe('madd', lookup('madd')).includes('madd x0, x1, x2, x3  ; x0 = x1 * x2 + x3'));
assert(describe('b.lo', lookup('b.lo')).includes('b.lo label  ; jump when lower, unsigned <'));

// Every directive in the worked example has a tooltip.
for (const l of lines) {
  const d = /^\s*(?:[A-Za-z_.$][A-Za-z0-9_.$]*:\s*)?(\.[A-Za-z_0-9]+)\b/.exec(l);
  if (d) assert(table.directives[d[1]], `no tooltip for ${d[1]}`);
}

// The grammar's patterns compile (JavaScript's regex syntax covers what they use, bar the (?i) prefix).
const grammar = JSON.parse(fs.readFileSync(path.join(__dirname, 'syntaxes/arm64.tmLanguage.json'), 'utf8'));
for (const p of grammar.patterns)
  for (const key of ['match', 'begin', 'end'])
    if (p[key]) new RegExp(p[key].replace(/^\(\?i\)/, ''), p[key].startsWith('(?i)') ? 'i' : '');

console.log(`ok: ${defs.size} definitions, ${used.size} instructions checked`);
