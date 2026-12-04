# ARM64 assembly (macOS): a VS Code extension

For the `.s` files of this repository, in the syntax Apple's assembler reads.

- **Colours:** macros (the name after `.macro` and every call), labels, instructions (jumps and `svc` in their own colour), registers, directives, numbers, characters, strings, `@PAGE`/`@PAGEOFF`, and both comment forms (`;`, which this repository uses and Cmd+/ inserts, and `//`).
- **Macro names and `.equ` constants** have colours of their own, where defined and where used. The colours come from the theme: macros use the theme's string colour and constants its language-constant colour (cyan and yellow in Solarized Dark). To choose your own, add rules for `macro:arm64` and `equ:arm64` under `editor.semanticTokenColorCustomizations` in your settings.
- **Go to definition** (Cmd-click or F12) on a label, a macro call, or a name given by `.equ`, `.set` or `NAME = value`. **Find all references** (Shift-F12) and the **outline** (Cmd-Shift-O) work too. One file at a time, since every program here is self-contained.
- **Completion** at the start of a statement, two ways: by the start of a name (`ma` offers `madd`), or by words about what you want (`read from memory` offers `ldr`, `ldrb` …; `jump if equal` offers `b.eq`). Choosing an item replaces the whole phrase. It covers the instructions, the directives and the file's macros. If the list is not open, Ctrl+Space or Option+Esc opens it.
- **Hover:**
  - on an instruction: its name, every form it is written in with what each form does (as commented example lines), notes on flags and pitfalls, and a link to its manual page. Where the manual has one page per form, an operand with `#` picks the immediate form's page.
  - on a directive (`.data`, `.equ`, `.space` …) or `@PAGE`/`@PAGEOFF`: what it means.
  - on a register: what it is for by convention (`x18` is reserved, `x16` carries the system call number).
  - on a name: its definition line and the comment above it.

## Install

A link in VS Code's extensions folder, then restart VS Code (or "Developer: Reload Window"):

```
ln -sfn "$PWD/tools/vscode-arm64" ~/.vscode/extensions/local.arm64-macos-asm-0.1.0
```

Remove that link to uninstall. An edit to these files takes effect after a reload.

## The manual pages

The links go to <https://www.scs.stanford.edu/~zyedidia/arm64/>, a plain HTML copy of Arm's own A64 instruction pages: one fast page per instruction form, including the alias pages (`cmp` as `subs` into the zero register). The text is Arm's reference text, encoding tables and pseudo code included, so it is exact but not a tutorial; the one-line descriptions in the hover and [`docs/arm64-macos.md`](../../docs/arm64-macos.md) are the gentler start. The site is a personal page at a university. Arm's own site has the same pages, but they load slowly, need JavaScript, and their addresses are long titles that change between releases; the hover links to its index ("Arm's own site") as the fallback. If the Stanford pages disappear, change the addresses in `instructions.json`.

The one-line descriptions in `instructions.json` are written for this project, not copied from Arm. An instruction that is not in that file gets colour but no hover; add an entry to give it one.

## Files

| File | What |
|---|---|
| `syntaxes/arm64.tmLanguage.json` | The colouring rules |
| `instructions.json` | Instructions, conditions and registers: the hover texts and links |
| `lib.js` | Finding definitions, uses and the instruction on a line (no editor needed) |
| `search.js` | Completion: finding instructions by name or description (no editor needed) |
| `format.js` | The formatter (no editor needed) |
| `extension.js` | The providers VS Code calls |
| `test.js`, `test-sample.s` | `node test.js` checks `lib.js` and the table against the sample program and the reference |
