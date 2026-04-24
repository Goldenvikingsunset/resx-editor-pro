import * as vscode from 'vscode';

/** Returns the URI of the active .resx tab, whether open in our custom editor or a text editor. */
export function getActiveResxUri(): vscode.Uri | undefined {
  const activeTab = vscode.window.tabGroups.activeTabGroup.activeTab;
  const input = activeTab?.input;
  if (input instanceof vscode.TabInputCustom || input instanceof vscode.TabInputText) {
    const uri = (input as { uri: vscode.Uri }).uri;
    if (uri.fsPath.endsWith('.resx')) {
      return uri;
    }
  }
  return undefined;
}
