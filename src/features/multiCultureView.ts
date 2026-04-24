import * as vscode from 'vscode';
import * as path from 'path';
import { parseResx, updateEntryInXml } from '../editor/ResxDocument';
import { detectCultureFiles } from './multiCulture';

interface CultureData {
  uri: vscode.Uri;
  lang: string;
  entries: ResxEntry[];
}

type PanelMessage =
  | { type: 'updateEntry'; culture: string; key: string; value: string; comment?: string }
  | { type: 'runCommand'; command: string };

export async function openMultiCultureView(
  baseUri: vscode.Uri,
  output: vscode.OutputChannel
): Promise<void> {
  // Parse base file
  const baseDoc = await vscode.workspace.openTextDocument(baseUri);
  const baseParsed = parseResx(baseDoc.getText());
  if (!baseParsed.ok) {
    vscode.window.showErrorMessage(`Failed to parse base file: ${baseParsed.error}`);
    return;
  }

  // Detect all culture files
  const cultureUris = await detectCultureFiles(baseUri);
  if (cultureUris.length === 0) {
    vscode.window.showInformationMessage(
      'No culture files found. Create companion files like sample.fr.resx first.'
    );
    return;
  }

  // Parse all culture files
  const baseName = path.basename(baseUri.fsPath, '.resx');
  const baseEntries = baseParsed.value.entries;
  const cultures: CultureData[] = [
    { uri: baseUri, lang: baseName, entries: baseEntries }
  ];

  for (const uri of cultureUris) {
    const doc = await vscode.workspace.openTextDocument(uri);
    const parsed = parseResx(doc.getText());
    if (!parsed.ok) {
      output.appendLine(`Failed to parse ${uri.fsPath}: ${parsed.error}`);
      continue;
    }

    const lang = path.basename(uri.fsPath, '.resx').split('.').pop() ?? 'unknown';
    cultures.push({ uri, lang: lang.toUpperCase(), entries: parsed.value.entries });
  }

  // Create webview panel
  const panel = vscode.window.createWebviewPanel(
    'resxMultiCultureView',
    `Multi-Culture: ${baseName}`,
    vscode.ViewColumn.One,
    {
      enableScripts: true,
      retainContextWhenHidden: true
    }
  );

  // Re-parse all culture files and refresh the panel HTML
  async function refresh(): Promise<void> {
    const baseDoc = await vscode.workspace.openTextDocument(baseUri);
    const baseParsed = parseResx(baseDoc.getText());
    if (!baseParsed.ok) { return; }

    const refreshed: CultureData[] = [
      { uri: baseUri, lang: baseName, entries: baseParsed.value.entries }
    ];
    for (const uri of cultureUris) {
      const doc = await vscode.workspace.openTextDocument(uri);
      const parsed = parseResx(doc.getText());
      if (!parsed.ok) { continue; }
      const lang = path.basename(uri.fsPath, '.resx').split('.').pop() ?? 'unknown';
      refreshed.push({ uri, lang: lang.toUpperCase(), entries: parsed.value.entries });
    }
    panel.webview.html = getMultiCultureHtml(refreshed[0].entries, refreshed, panel.webview);
  }

  // Handle messages from webview
  panel.webview.onDidReceiveMessage(
    async (message: PanelMessage) => {
      if (message.type === 'updateEntry') {
        const culture = cultures.find(c => c.lang === message.culture);
        if (!culture) { return; }

        const doc = await vscode.workspace.openTextDocument(culture.uri);
        const parsed = parseResx(doc.getText());
        if (!parsed.ok) { return; }

        const { rawXml } = parsed.value;
        const updateResult = updateEntryInXml(rawXml, message.key, {
          value: message.value,
          ...(message.comment !== undefined ? { comment: message.comment } : {}),
        });
        if (!updateResult.ok) {
          vscode.window.showErrorMessage(`Update failed: ${updateResult.error}`);
          return;
        }

        const edit = new vscode.WorkspaceEdit();
        edit.replace(culture.uri, new vscode.Range(0, 0, doc.lineCount, 0), updateResult.value);
        await vscode.workspace.applyEdit(edit);
        await doc.save();

        vscode.window.showInformationMessage(`Updated ${message.culture}: ${message.key}`);
      } else if (message.type === 'runCommand') {
        await vscode.commands.executeCommand(message.command, baseUri);
      }
    },
    undefined
  );

  // Refresh grid when any .resx in the same folder is saved (e.g. after translation)
  const baseFolder = path.dirname(baseUri.fsPath);
  const saveListener = vscode.workspace.onDidSaveTextDocument(async (doc) => {
    if (!doc.fileName.endsWith('.resx')) { return; }
    if (path.dirname(doc.fileName) !== baseFolder) { return; }
    await refresh();
  });
  panel.onDidDispose(() => saveListener.dispose());

  // Render webview content
  panel.webview.html = getMultiCultureHtml(baseEntries, cultures, panel.webview);
}

function getMultiCultureHtml(
  baseEntries: ResxEntry[],
  cultures: CultureData[],
  webview: vscode.Webview
): string {
  const nonce = getNonce();

  // Build table rows
  const rows = baseEntries.map(baseEntry => {
    const cells = cultures.map(culture => {
      const entry = culture.entries.find(e => e.key === baseEntry.key);
      const value = entry?.value ?? '';
      const isMissing = !entry || entry.value === '';
      const isIdenticalToBase = entry && entry.value === baseEntry.value && culture.lang !== cultures[0].lang;

      let cellClass = '';
      let tooltip = '';
      if (isMissing) {
        cellClass = 'missing';
        tooltip = 'Missing translation';
      } else if (isIdenticalToBase) {
        cellClass = 'identical';
        tooltip = 'Identical to base — possible missed translation';
      }

      const escapedValue = escapeHtml(value);
      return `<td class="${cellClass}" title="${tooltip}">
        <input type="text"
          value="${escapedValue}"
          data-key="${escapeHtml(baseEntry.key)}"
          data-culture="${culture.lang}"
          data-comment="${escapeHtml(baseEntry.comment ?? '')}"
        />
      </td>`;
    }).join('');

    return `<tr>
      <td class="key-cell">${escapeHtml(baseEntry.key)}</td>
      <td class="comment-cell">${escapeHtml(baseEntry.comment ?? '')}</td>
      ${cells}
    </tr>`;
  }).join('');

  // Build column headers
  const headers = cultures.map(c => `<th>${c.lang}</th>`).join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}';">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Multi-Culture View</title>
  <style>
    body {
      padding: 0;
      margin: 0;
      font-family: var(--vscode-font-family);
      font-size: var(--vscode-font-size);
      color: var(--vscode-foreground);
      background-color: var(--vscode-editor-background);
    }
    .toolbar {
      padding: 12px;
      background: var(--vscode-editorGroupHeader-tabsBackground);
      border-bottom: 1px solid var(--vscode-panel-border);
      display: flex;
      gap: 8px;
      align-items: center;
    }
    button {
      padding: 6px 12px;
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
      border: none;
      cursor: pointer;
      border-radius: 2px;
    }
    button:hover {
      background: var(--vscode-button-hoverBackground);
    }
    table.hide-comments .comment-cell,
    table.hide-comments .comment-header { display: none; }
    .container {
      padding: 16px;
      overflow: auto;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
    }
    th, td {
      padding: 8px;
      border: 1px solid var(--vscode-panel-border);
      text-align: left;
    }
    th {
      background: var(--vscode-editorGroupHeader-tabsBackground);
      font-weight: 600;
      position: sticky;
      top: 0;
      z-index: 10;
    }
    .key-cell {
      font-family: var(--vscode-editor-font-family);
      font-weight: 600;
      background: var(--vscode-editorGroupHeader-tabsBackground);
      width: 150px;
    }
    .comment-cell {
      color: var(--vscode-descriptionForeground);
      width: 200px;
    }
    td input {
      width: 100%;
      background: transparent;
      border: none;
      color: inherit;
      font-family: inherit;
      font-size: inherit;
      padding: 4px;
    }
    td input:focus {
      outline: 1px solid var(--vscode-focusBorder);
      background: var(--vscode-input-background);
    }
    .missing {
      background: rgba(255, 191, 0, 0.15);
    }
    .missing input {
      font-style: italic;
      opacity: 0.7;
    }
    .identical {
      background: rgba(255, 255, 0, 0.1);
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <button id="translateMissing">🌐 Translate Missing</button>
    <button id="btn-comment-toggle">Comment ✓</button>
    <span style="flex: 1;"></span>
    <span style="opacity: 0.7;">Amber = missing • Yellow = identical to base</span>
  </div>
  <div class="container">
    <table>
      <thead>
        <tr>
          <th>Key</th>
          <th class="comment-header">Comment</th>
          ${headers}
        </tr>
      </thead>
      <tbody>
        ${rows}
      </tbody>
    </table>
  </div>
  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();

    // Handle input changes
    document.querySelectorAll('input[data-key]').forEach(input => {
      input.addEventListener('change', (e) => {
        const target = e.target;
        vscode.postMessage({
          type: 'updateEntry',
          culture: target.dataset.culture,
          key: target.dataset.key,
          value: target.value,
          comment: target.dataset.comment || undefined
        });
      });
    });

    // Translate missing button — delegates to the existing translateMissing command
    document.getElementById('translateMissing').addEventListener('click', () => {
      vscode.postMessage({ type: 'runCommand', command: 'resxEditorPro.translateMissing' });
    });

    // Comment column toggle
    let showComment = true;
    const btnCommentToggle = document.getElementById('btn-comment-toggle');
    btnCommentToggle.addEventListener('click', () => {
      showComment = !showComment;
      btnCommentToggle.textContent = showComment ? 'Comment ✓' : 'Comment';
      document.querySelector('table').classList.toggle('hide-comments', !showComment);
    });
  </script>
</body>
</html>`;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function getNonce(): string {
  let text = '';
  const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  for (let i = 0; i < 32; i++) {
    text += possible.charAt(Math.floor(Math.random() * possible.length));
  }
  return text;
}
