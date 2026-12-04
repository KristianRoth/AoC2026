const vscode = require('vscode');
const { NAME, macros, macroUses, constantTokens, definitions, mnemonic, uses, commentAbove } = require('./lib');
const { lookup, describe, table } = require('./instructions');
const { format } = require('./format');
const { search, typedStatement } = require('./search');

const linesOf = doc => doc.getText().split(/\r?\n/);
const at = (doc, p, length = 0) =>
  new vscode.Location(doc.uri, new vscode.Range(p.line, p.column, p.line, p.column + length));

// The name under the cursor, unless the cursor is in a comment.
function nameAt(doc, position) {
  const range = doc.getWordRangeAtPosition(position, NAME);
  if (!range) return null;
  const line = doc.lineAt(position.line).text;
  if (/\/\/|;/.test(line.slice(0, range.start.character))) return null;
  return { word: doc.getText(range), range, line };
}

const legend = new vscode.SemanticTokensLegend(['macro', 'equ']);

function activate(context) {
  const language = 'arm64';
  context.subscriptions.push(
    // Colours macro names and .equ constants, where defined and where used. The grammar cannot know
    // which words those are; this reads the definitions. package.json maps the two token types to theme scopes.
    vscode.languages.registerDocumentSemanticTokensProvider(language, {
      provideDocumentSemanticTokens(doc) {
        const builder = new vscode.SemanticTokensBuilder(legend);
        const lines = linesOf(doc);
        const tokens = [
          ...macroUses(lines).map(t => ({ ...t, type: 'macro' })),
          ...constantTokens(lines).map(t => ({ ...t, type: 'equ' })),
        ].sort((a, b) => a.line - b.line || a.start - b.start);
        for (const t of tokens) builder.push(new vscode.Range(t.line, t.start, t.line, t.start + t.length), t.type);
        return builder.build();
      },
    }, legend),

    // Format Document, and on save (package.json turns editor.formatOnSave on for this language).
    vscode.languages.registerDocumentFormattingEditProvider(language, {
      provideDocumentFormattingEdits(doc) {
        const before = doc.getText(), after = format(before);
        if (after === before) return [];
        return [vscode.TextEdit.replace(new vscode.Range(doc.positionAt(0), doc.positionAt(before.length)), after)];
      },
    }),

    // Cmd-click or F12 on a label or .equ name.
    vscode.languages.registerDefinitionProvider(language, {
      provideDefinition(doc, position) {
        const name = nameAt(doc, position);
        const found = name && definitions(linesOf(doc)).get(name.word);
        return found && found.map(p => at(doc, p, name.word.length));
      },
    }),

    // Shift-F12: every use of a name in this file.
    vscode.languages.registerReferenceProvider(language, {
      provideReferences(doc, position) {
        const name = nameAt(doc, position);
        return name && uses(linesOf(doc), name.word).map(p => at(doc, p, name.word.length));
      },
    }),

    // The outline and Cmd-Shift-O: labels as functions, .equ names as constants.
    vscode.languages.registerDocumentSymbolProvider(language, {
      provideDocumentSymbols(doc) {
        const lines = linesOf(doc);
        const out = [];
        for (const [name, places] of definitions(lines))
          for (const p of places) {
            const isLabel = lines[p.line].slice(p.column + name.length).startsWith(':') || /^\s*\.macro\b/.test(lines[p.line]);
            const range = new vscode.Range(p.line, p.column, p.line, p.column + name.length);
            out.push(new vscode.DocumentSymbol(name, '', isLabel ? vscode.SymbolKind.Function : vscode.SymbolKind.Constant, range, range));
          }
        return out;
      },
    }),

    // Completion where a statement starts: by the start of a name ("ma"), or by words about what the
    // instruction does ("read from memory"). The whole typed phrase is replaced by the chosen name.
    vscode.languages.registerCompletionItemProvider(language, {
      provideCompletionItems(doc, position) {
        const before = doc.lineAt(position.line).text.slice(0, position.character);
        const macroNames = [...macros(linesOf(doc))];
        const known = word => !!lookup(word) || !!table.directives[word.toLowerCase()] || macroNames.includes(word);
        const at = typedStatement(before, known);
        if (!at) return null;
        const kinds = { instruction: vscode.CompletionItemKind.Keyword, directive: vscode.CompletionItemKind.Property, macro: vscode.CompletionItemKind.Function };
        const range = new vscode.Range(position.line, at.start, position.line, position.character);
        const items = search(at.typed, macroNames).map((entry, i) => {
          const it = new vscode.CompletionItem(entry.name, kinds[entry.kind]);
          it.documentation = new vscode.MarkdownString(entry.summary);
          it.detail = entry.summary.replace(/[`*]/g, '').split(/(?<=[.:]) /)[0];
          if (at.typed.trim()) {
            it.range = range;               // replace everything typed, spaces included
            it.filterText = at.typed;       // so VS Code keeps the item whatever its name is
            it.sortText = String(i).padStart(3, '0');
          }
          return it;
        });
        return new vscode.CompletionList(items, true);   // ask again on every keystroke
      },
    }, '.'),

    vscode.languages.registerHoverProvider(language, {
      provideHover(doc, position) {
        const name = nameAt(doc, position);
        if (!name) return null;

        // An instruction: what it does, and its manual page.
        const m = mnemonic(name.line);
        if (m && position.character >= m.start && position.character <= m.end) {
          const entry = lookup(m.word, name.line.slice(m.end).replace(/\/\/.*$|;.*$/, ''));
          if (entry) {
          const text = new vscode.MarkdownString(`${describe(m.word, entry)}\n\n[${table.manual.name}](${entry.url})`);
          for (const extra of table.manual.also || []) text.appendMarkdown(` · [${extra.name}](${extra.url})`);
          return new vscode.Hover(text, new vscode.Range(position.line, m.start, position.line, m.end));
          }
        }

        // A directive at the start of a statement (.data, .equ ...).
        const before = name.line.slice(0, name.range.start.character);
        const directive = table.directives[name.word.toLowerCase()];
        if (directive && /^\s*(?:[A-Za-z_.$][A-Za-z0-9_.$]*:\s*)?$/.test(before))
          return new vscode.Hover(new vscode.MarkdownString(`**\`${name.word}\`** ${directive}`), name.range);

        // @PAGE and @PAGEOFF after a label.
        if (before.endsWith('@') && table.operators[name.word])
          return new vscode.Hover(new vscode.MarkdownString(table.operators[name.word]), name.range);

        // A register: what it is for.
        const register = registerNote(name.word);
        if (register) return new vscode.Hover(new vscode.MarkdownString(`**\`${name.word}\`** ${register}`), name.range);

        // A name defined in this file: its definition line and the comment above it.
        const lines = linesOf(doc);
        const found = definitions(lines).get(name.word);
        if (!found) return null;
        const text = new vscode.MarkdownString();
        for (const p of found) {
          text.appendCodeblock(lines[p.line].trim(), language);
          const comment = commentAbove(lines, p.line);
          // Comment lines stay lines; only an empty comment line starts a new paragraph.
          comment.split('\n').forEach((line, i, all) => {
            if (!line.trim()) return text.appendMarkdown('\n\n');
            text.appendText(line);
            if (all[i + 1] && all[i + 1].trim()) text.appendMarkdown('  \n');
          });
          text.appendMarkdown('\n\n');
        }
        return new vscode.Hover(text, name.range);
      },
    })
  );
}

function registerNote(word) {
  const m = /^([xw])(\d+)$/i.exec(word);
  if (!m) return table.registers[word.toLowerCase()] || null;
  const n = Number(m[2]);
  if (n > 30) return null;
  const half = m[1].toLowerCase() === 'w' ? ` The low 32 bits of x${n}; writing it clears the upper 32.` : '';
  const role = table.registers[Object.keys(table.registers).find(k => {
    const r = /^x(\d+)-x(\d+)$/.exec(k);
    return r ? n >= Number(r[1]) && n <= Number(r[2]) : k === `x${n}`;
  })];
  return (role || '') + half;
}

module.exports = { activate };
