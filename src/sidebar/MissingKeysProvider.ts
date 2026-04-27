import * as vscode from 'vscode';
import type { LicenceManager } from '../licence/LicenceManager';
import { analyseMissingKeys, type CultureStatus } from '../features/missingKeys';

/**
 * TreeView provider for displaying missing translation keys across culture files.
 * Pro feature — shows which keys are missing in each culture file.
 */
export class MissingKeysProvider implements vscode.TreeDataProvider<MissingKeyItem> {
  private _onDidChangeTreeData = new vscode.EventEmitter<MissingKeyItem | undefined | void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  private _currentBaseFile: vscode.Uri | undefined;
  private _cultureStatuses: CultureStatus[] = [];

  constructor(
    private readonly licence: LicenceManager,
    _output: vscode.OutputChannel
  ) {}

  get currentBaseFile(): vscode.Uri | undefined { return this._currentBaseFile; }

  refresh(): void {
    if (this._currentBaseFile) {
      this.analyseFile(this._currentBaseFile);
    } else {
      this._onDidChangeTreeData.fire();
    }
  }

  clear(): void {
    this._currentBaseFile = undefined;
    this._cultureStatuses = [];
    vscode.commands.executeCommand('setContext', 'resxEditorPro:hasMissingKeys', false);
    this._onDidChangeTreeData.fire();
  }

  async analyseFile(uri: vscode.Uri): Promise<void> {
    // Only analyze base files (not culture-specific ones)
    const fileName = uri.fsPath;
    if (fileName.match(/\.[a-z]{2}(-[A-Z]{2})?\.resx$/)) {
      // This is a culture file, not a base file — skip
      return;
    }

    this._currentBaseFile = uri;
    this._cultureStatuses = await analyseMissingKeys(uri);
    this._onDidChangeTreeData.fire();

    // Set context for view visibility
    const hasMissing = this._cultureStatuses.some(c => c.missingKeys.length > 0);
    vscode.commands.executeCommand('setContext', 'resxEditorPro:hasMissingKeys', hasMissing);
  }

  getTreeItem(element: MissingKeyItem): vscode.TreeItem {
    return element;
  }

  async getChildren(element?: MissingKeyItem): Promise<MissingKeyItem[]> {
    // Pro feature gate
    if (!this.licence.isPro()) {
      return [
        new MissingKeyItem(
          'Upgrade to Pro to detect missing keys',
          vscode.TreeItemCollapsibleState.None,
          new vscode.ThemeIcon('lock')
        ),
      ];
    }

    if (!this._currentBaseFile) {
      return [
        new MissingKeyItem(
          'Open a .resx file to see missing keys',
          vscode.TreeItemCollapsibleState.None,
          new vscode.ThemeIcon('info')
        ),
      ];
    }

    if (this._cultureStatuses.length === 0) {
      return [
        new MissingKeyItem(
          'No culture files found',
          vscode.TreeItemCollapsibleState.None,
          new vscode.ThemeIcon('info')
        ),
      ];
    }

    // Root level — show culture folders
    if (!element) {
      return this._cultureStatuses.map(culture => {
        const missingCount = culture.missingKeys.length;
        const label = missingCount === 0
          ? `${culture.lang.toUpperCase()} — complete ✓`
          : `${culture.lang.toUpperCase()} — ${missingCount} missing`;

        const icon = missingCount === 0
          ? new vscode.ThemeIcon('pass', new vscode.ThemeColor('testing.iconPassed'))
          : new vscode.ThemeIcon('folder');
        const state = missingCount === 0
          ? vscode.TreeItemCollapsibleState.None
          : vscode.TreeItemCollapsibleState.Collapsed;

        const item = new MissingKeyItem(label, state, icon);
        item.contextValue = 'culture';
        item.cultureUri = culture.uri;
        item.missingKeys = culture.missingKeys;
        return item;
      });
    }

    // Child level — show missing keys under a culture folder
    if (element.missingKeys && element.cultureUri) {
      return element.missingKeys.map(key => {
        const item = new MissingKeyItem(
          key,
          vscode.TreeItemCollapsibleState.None,
          new vscode.ThemeIcon('key')
        );
        item.contextValue = 'missingKey';
        item.cultureUri = element.cultureUri!;
        item.keyName = key;

        // Make it clickable — open the culture file when clicked
        item.command = {
          command: 'resxEditorPro.openCultureFile',
          title: 'Open Culture File',
          arguments: [element.cultureUri, key]
        };

        return item;
      });
    }

    return [];
  }
}

class MissingKeyItem extends vscode.TreeItem {
  public cultureUri?: vscode.Uri;
  public missingKeys?: string[];
  public keyName?: string;

  constructor(
    public readonly label: string,
    public readonly collapsibleState: vscode.TreeItemCollapsibleState,
    icon?: vscode.ThemeIcon
  ) {
    super(label, collapsibleState);
    if (icon) { this.iconPath = icon; }
  }
}
