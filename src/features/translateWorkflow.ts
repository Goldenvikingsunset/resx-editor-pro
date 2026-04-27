import * as vscode from 'vscode';
import * as path from 'path';
import { parseResx, addEntryToXml } from '../editor/ResxDocument';
import { analyseMissingKeys } from './missingKeys';
import { translateEntries, type TranslationProvider, type TranslationResult } from './translate';
import type { ResxEntry } from '../editor/types';
import { getNonce } from '../util/nonce';

export async function runTranslateWorkflow(
  uri: vscode.Uri,
  context: vscode.ExtensionContext,
  output: vscode.OutputChannel
): Promise<void> {
  output.appendLine('[Translate] Starting translate workflow');

  const doc = await vscode.workspace.openTextDocument(uri);
  const baseParsed = parseResx(doc.getText());
  if (!baseParsed.ok) {
    vscode.window.showErrorMessage(`Failed to parse base file: ${baseParsed.error}`);
    return;
  }
  const baseEntries = baseParsed.value.entries;

  const cultureStatuses = await analyseMissingKeys(uri);
  if (cultureStatuses.length === 0) {
    vscode.window.showInformationMessage('No culture files found. Create a culture file first (e.g., strings.fr.resx).');
    return;
  }

  const culturesWithMissing = cultureStatuses.filter(s => s.missingKeys.length > 0);
  if (culturesWithMissing.length === 0) {
    vscode.window.showInformationMessage('All cultures are fully translated! 🎉');
    return;
  }

  const selectedCulture = await vscode.window.showQuickPick(
    culturesWithMissing.map(s => ({
      label: s.lang.toUpperCase(),
      description: `${s.missingKeys.length} missing of ${baseEntries.length}`,
      detail: `${s.completeness}% complete`,
      status: s,
    })),
    { placeHolder: 'Select a culture to translate', title: 'Translate Missing Strings' }
  );
  if (!selectedCulture) { return; }

  const provider = await vscode.window.showQuickPick(
    [
      { label: 'DeepL', value: 'deepl' as TranslationProvider },
      { label: 'Google Translate', value: 'google' as TranslationProvider },
    ],
    { placeHolder: 'Select translation provider', title: 'Translation Provider' }
  );
  if (!provider) { return; }

  const secretKey = provider.value === 'deepl' ? 'resxEditorPro.deeplKey' : 'resxEditorPro.googleKey';
  let apiKey = await context.secrets.get(secretKey);
  if (!apiKey) {
    const input = await vscode.window.showInputBox({
      prompt: `Enter your ${provider.label} API key`,
      password: true,
      placeHolder: 'Your API key will be stored securely',
    });
    if (!input) { return; }
    apiKey = input;
    await context.secrets.store(secretKey, apiKey);
  }

  const { status } = selectedCulture;
  const missingEntries = baseEntries.filter(e => status.missingKeys.includes(e.key));

  const translateResult = await vscode.window.withProgress(
    { location: vscode.ProgressLocation.Notification, title: `Translating ${missingEntries.length} strings to ${status.lang.toUpperCase()}...`, cancellable: false },
    async () => translateEntries(missingEntries, status.lang, apiKey!, provider.value)
  );

  if (!translateResult.ok) {
    const retry = await vscode.window.showErrorMessage(
      `Translation failed: ${translateResult.error}`, 'Re-enter API Key', 'Cancel'
    );
    if (retry === 'Re-enter API Key') {
      await context.secrets.delete(secretKey);
      return runTranslateWorkflow(uri, context, output);
    }
    return;
  }

  await showTranslationPreview(
    translateResult.value, status.uri,
    baseParsed.value.indentSize, baseParsed.value.lineEnding
  );
}

async function showTranslationPreview(
  translations: TranslationResult[],
  targetUri: vscode.Uri,
  indentSize: 2 | 4,
  lineEnding: '\r\n' | '\n'
): Promise<void> {
  const nonce = getNonce();
  const panel = vscode.window.createWebviewPanel(
    'resxTranslationPreview',
    `Translation Preview — ${path.basename(targetUri.fsPath)}`,
    vscode.ViewColumn.Beside,
    { enableScripts: true }
  );

  const rows = translations.map(t => `
    <tr>
      <td class="key">${escapeHtml(t.key)}</td>
      <td class="original">${escapeHtml(t.original)}</td>
      <td class="translated">${escapeHtml(t.translated)}</td>
    </tr>`).join('');

  panel.webview.html = buildPreviewHtml(rows, translations.length, path.basename(targetUri.fsPath), nonce);

  panel.webview.onDidReceiveMessage(async (msg: { type: string }) => {
    if (msg.type === 'apply') {
      await applyTranslations(translations, targetUri, indentSize, lineEnding);
      panel.dispose();
      vscode.window.showInformationMessage(`Applied ${translations.length} translations to ${path.basename(targetUri.fsPath)}`);
    } else if (msg.type === 'cancel') {
      panel.dispose();
    }
  });
}

async function applyTranslations(
  translations: TranslationResult[],
  targetUri: vscode.Uri,
  indentSize: 2 | 4,
  lineEnding: '\r\n' | '\n'
): Promise<void> {
  const doc = await vscode.workspace.openTextDocument(targetUri);
  const parsed = parseResx(doc.getText());
  if (!parsed.ok) {
    vscode.window.showErrorMessage(`Failed to parse target file: ${parsed.error}`);
    return;
  }

  let xml = parsed.value.rawXml;
  for (const t of translations) {
    const entry: ResxEntry = { key: t.key, value: t.translated };
    const result = addEntryToXml(xml, entry, indentSize, lineEnding);
    if (!result.ok) {
      vscode.window.showErrorMessage(`Failed to add entry ${t.key}: ${result.error}`);
      return;
    }
    xml = result.value;
  }

  const edit = new vscode.WorkspaceEdit();
  edit.replace(targetUri, new vscode.Range(0, 0, doc.lineCount, 0), xml);
  await vscode.workspace.applyEdit(edit);
  await doc.save();
}

function buildPreviewHtml(rows: string, count: number, filename: string, nonce: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Translation Preview</title>
  <style>
    body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); background: var(--vscode-editor-background); padding: 16px; }
    h2 { margin-bottom: 16px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
    th, td { text-align: left; padding: 8px; border-bottom: 1px solid var(--vscode-panel-border); }
    th { background: var(--vscode-editorGroupHeader-tabsBackground); font-weight: 600; }
    .key { font-family: var(--vscode-editor-font-family, monospace); font-size: 12px; width: 25%; }
    .original { width: 37.5%; color: var(--vscode-descriptionForeground); }
    .translated { width: 37.5%; font-weight: 500; }
    .actions { display: flex; gap: 8px; margin-top: 16px; }
    button { padding: 6px 14px; border: none; border-radius: 2px; cursor: pointer; font-size: 13px; }
    #apply { background: var(--vscode-button-background); color: var(--vscode-button-foreground); }
    #apply:hover { background: var(--vscode-button-hoverBackground); }
    #cancel { background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground); }
    #cancel:hover { background: var(--vscode-button-secondaryHoverBackground); }
  </style>
</head>
<body>
  <h2>Translation Preview</h2>
  <p>${count} strings will be added to ${escapeHtml(filename)}</p>
  <table>
    <thead><tr><th>Key</th><th>Original (Base)</th><th>Proposed Translation</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="actions">
    <button id="apply">Apply All</button>
    <button id="cancel">Cancel</button>
  </div>
  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();
    document.getElementById('apply').addEventListener('click', () => vscode.postMessage({ type: 'apply' }));
    document.getElementById('cancel').addEventListener('click', () => vscode.postMessage({ type: 'cancel' }));
  </script>
</body>
</html>`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}
