import * as vscode from 'vscode';
import * as path from 'path';
import { parseResx, addEntryToXml, updateEntryInXml, deleteEntryFromXml } from './ResxDocument';
import type { LicenceManager } from '../licence/LicenceManager';
import type { ResxEntry } from './types';
import { checkAndOfferFileNesting } from '../features/fileNesting';
import { detectCultureFiles } from '../features/multiCulture';
import { analyseMissingKeys, type CultureStatus } from '../features/missingKeys';
import { runTranslateWorkflow } from '../features/translateWorkflow';

type WebviewMessage =
  | { type: 'ready' }
  | { type: 'addEntry'; payload: ResxEntry }
  | { type: 'updateEntry'; payload: { key: string; value?: string; comment?: string } }
  | { type: 'deleteEntry'; payload: { key: string } }
  | { type: 'confirmDelete'; payload: { key: string } }
  | { type: 'showUpgradePrompt'; feature: string }
  | { type: 'translate' }
  | { type: 'setShowComment'; value: boolean }
  | { type: 'reopenWithText' };

export class ResxEditorProvider implements vscode.CustomTextEditorProvider {

  public static readonly VIEW_TYPE = 'resxEditorPro.editor';

  public static register(
    context: vscode.ExtensionContext,
    licence: LicenceManager,
    output: vscode.OutputChannel,
    onEntriesChanged?: (count: number) => void
  ): vscode.Disposable {
    const provider = new ResxEditorProvider(context, licence, output, onEntriesChanged);
    return vscode.window.registerCustomEditorProvider(
      ResxEditorProvider.VIEW_TYPE,
      provider,
      {
        webviewOptions: { retainContextWhenHidden: true },
        supportsMultipleEditorsPerDocument: false,
      }
    );
  }

  private readonly _disposables: vscode.Disposable[] = [];

  private constructor(
    private readonly _context: vscode.ExtensionContext,
    private readonly _licence: LicenceManager,
    private readonly _output: vscode.OutputChannel,
    private readonly _onEntriesChanged?: (count: number) => void
  ) {}

  public async resolveCustomTextEditor(
    document: vscode.TextDocument,
    webviewPanel: vscode.WebviewPanel,
    _token: vscode.CancellationToken
  ): Promise<void> {
    webviewPanel.webview.options = {
      enableScripts: true,
      localResourceRoots: [
        vscode.Uri.joinPath(this._context.extensionUri, 'out'),
        vscode.Uri.joinPath(this._context.extensionUri, 'media'),
      ],
    };

    webviewPanel.webview.html = this._getWebviewContent(webviewPanel.webview);

    // Check for companion culture files and offer file nesting config (Sprint 2)
    checkAndOfferFileNesting(document, this._context, this._output).catch(err => {
      this._output.appendLine(`File nesting check failed: ${err}`);
    });

    // Extension → Webview: send entries when webview signals ready
    webviewPanel.webview.onDidReceiveMessage(
      async (msg: WebviewMessage) => {
        switch (msg.type) {
          case 'ready':
            await this._sendEntries(document, webviewPanel.webview);
            break;
          case 'addEntry':
            await this._handleAdd(document, msg.payload);
            break;
          case 'updateEntry':
            await this._handleUpdate(document, msg.payload);
            break;
          case 'deleteEntry':
            await this._handleDelete(document, msg.payload.key);
            break;
          case 'confirmDelete':
            await this._handleConfirmDelete(webviewPanel.webview, msg.payload.key);
            break;
          case 'showUpgradePrompt':
            this._showUpgradePrompt(msg.feature);
            break;
          case 'translate':
            await this._handleTranslate(document);
            break;
          case 'setShowComment':
            await this._context.globalState.update('resxEditorPro.showComment', msg.value);
            break;
          case 'reopenWithText':
            await vscode.commands.executeCommand('vscode.openWith', document.uri, 'default');
            break;
        }
      },
      undefined,
      this._disposables
    );

    // Re-send entries if document changes externally (e.g. git pull)
    const changeDisposable = vscode.workspace.onDidChangeTextDocument(e => {
      if (e.document.uri.toString() === document.uri.toString()) {
        this._sendEntries(document, webviewPanel.webview);
      }
    });
    this._disposables.push(changeDisposable);

    webviewPanel.onDidDispose(() => {
      this._disposables.forEach(d => d.dispose());
    });
  }

  private async _sendEntries(
    document: vscode.TextDocument,
    webview: vscode.Webview
  ): Promise<void> {
    this._output.appendLine(`[DEBUG] _sendEntries called for ${path.basename(document.fileName)}`);
    const result = parseResx(document.getText());
    if (!result.ok) {
      if (result.error === 'MERGE_CONFLICT') {
        webview.postMessage({ type: 'mergeConflict' });
      } else {
        this._output.appendLine(`Parse error in ${document.fileName}: ${result.error}`);
        webview.postMessage({ type: 'parseError', error: result.error });
      }
      return;
    }
    this._output.appendLine(`[DEBUG] Parsed ${result.value.entries.length} entries successfully`);

    // Detect culture files and analyze missing keys (Sprint 4)
    const cultureUris = await detectCultureFiles(document.uri);
    const cultures = cultureUris.map(uri => {
      const baseName = path.basename(uri.fsPath, '.resx');
      return baseName.split('.').pop() ?? '';
    });

    let cultureStatuses: CultureStatus[] = [];
    if (cultureUris.length > 0) {
      cultureStatuses = await analyseMissingKeys(document.uri);
    }

    const showComment = this._context.globalState.get<boolean>('resxEditorPro.showComment', true);
    webview.postMessage({
      type: 'entries',
      entries: result.value.entries,
      isPro: this._licence.isPro(),
      fileName: path.basename(document.fileName),
      showComment,
    });
    this._onEntriesChanged?.(result.value.entries.length);
    this._output.appendLine(`[DEBUG] Posted entries message to webview`);

    // Send culture file and missing key data
    if (cultures.length > 0) {
      webview.postMessage({
        type: 'cultureFiles',
        cultures,
      });
      this._output.appendLine(`[DEBUG] Posted cultureFiles: ${cultures.join(', ')}`);

      const missingKeySummary = cultureStatuses.map(s => ({
        lang: s.lang,
        missing: s.missingKeys.length,
        total: result.value.entries.length,
        completeness: s.completeness,
      }));
      webview.postMessage({
        type: 'missingKeySummary',
        data: missingKeySummary,
      });
      this._output.appendLine(`[DEBUG] Posted missingKeySummary: ${JSON.stringify(missingKeySummary)}`);
    }
  }

  private async _handleAdd(document: vscode.TextDocument, entry: ResxEntry): Promise<void> {
    const parsed = parseResx(document.getText());
    if (!parsed.ok) { return; }

    const result = addEntryToXml(
      parsed.value.rawXml,
      entry,
      parsed.value.indentSize,
      parsed.value.lineEnding
    );
    if (!result.ok) {
      this._output.appendLine(`Add entry error: ${result.error}`);
      return;
    }
    await this._applyEdit(document, result.value);
  }

  private async _handleUpdate(
    document: vscode.TextDocument,
    payload: { key: string; value?: string; comment?: string }
  ): Promise<void> {
    const parsed = parseResx(document.getText());
    if (!parsed.ok) { return; }

    const result = updateEntryInXml(parsed.value.rawXml, payload.key, {
      ...(payload.value !== undefined ? { value: payload.value } : {}),
      ...(payload.comment !== undefined ? { comment: payload.comment } : {}),
    });
    if (!result.ok) {
      this._output.appendLine(`Update entry error: ${result.error}`);
      return;
    }
    await this._applyEdit(document, result.value);
  }

  private async _handleDelete(document: vscode.TextDocument, key: string): Promise<void> {
    const parsed = parseResx(document.getText());
    if (!parsed.ok) { return; }

    const result = deleteEntryFromXml(parsed.value.rawXml, key);
    if (!result.ok) {
      this._output.appendLine(`Delete entry error: ${result.error}`);
      return;
    }
    await this._applyEdit(document, result.value);
  }

  private async _handleConfirmDelete(webview: vscode.Webview, key: string): Promise<void> {
    const confirmed = await vscode.window.showWarningMessage(
      `Delete entry "${key}"?`,
      { modal: true },
      'Delete'
    );
    if (confirmed === 'Delete') {
      webview.postMessage({ type: 'deleteConfirmed', key });
    }
  }

  /** Apply a full-document replacement via WorkspaceEdit — the VS Code way */
  private async _applyEdit(document: vscode.TextDocument, newContent: string): Promise<void> {
    const edit = new vscode.WorkspaceEdit();
    edit.replace(
      document.uri,
      new vscode.Range(0, 0, document.lineCount, 0),
      newContent
    );
    await vscode.workspace.applyEdit(edit);
  }

  private _showUpgradePrompt(feature: string): void {
    vscode.window.showInformationMessage(
      `${feature} is a Pro feature.`,
      'Upgrade to Pro'
    ).then(selection => {
      if (selection === 'Upgrade to Pro') {
        vscode.env.openExternal(
          vscode.Uri.parse('https://gingerturtle.dev/resx-editor-pro')
        );
      }
    });
  }

  private async _handleTranslate(document: vscode.TextDocument): Promise<void> {
    await runTranslateWorkflow(document.uri, this._context, this._output);
  }

  private _getWebviewContent(webview: vscode.Webview): string {
    const scriptUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this._context.extensionUri, 'out', 'webview', 'main.js')
    );
    const styleUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this._context.extensionUri, 'media', 'webview.css')
    );

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy"
    content="default-src 'none';
             style-src ${webview.cspSource} 'unsafe-inline';
             script-src ${webview.cspSource};
             font-src ${webview.cspSource};">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link rel="stylesheet" href="${styleUri}">
  <style>body.hide-comments .col-comment { display: none !important; }</style>
  <title>ResX Editor Pro</title>
</head>
<body>
  <div id="toolbar">
    <button id="btn-add" title="Add new entry (Ctrl+Enter)">+ Add Entry</button>
    <button id="btn-translate" class="pro-button" title="Translate missing strings (Pro feature)">🔒 Translate</button>
    <span id="culture-indicator"></span>
    <input id="filter-input" type="text" placeholder="Filter by key or value…" />
    <span id="entry-count"></span>
    <button id="btn-sort-az" title="Sort A→Z">A→Z</button>
    <button id="btn-sort-za" title="Sort Z→A">Z→A</button>
    <button id="btn-comment-toggle" title="Toggle Comment column">Comment ✓</button>
  </div>
  <div id="error-banner" class="hidden"></div>
  <div id="grid-container">
    <div id="grid-header">
      <div class="col-key">Key</div>
      <div class="col-value">Value</div>
      <div class="col-comment">Comment</div>
      <div class="col-actions"></div>
    </div>
    <div id="grid-body"></div>
  </div>
  <script src="${scriptUri}"></script>
</body>
</html>`;
  }
}

