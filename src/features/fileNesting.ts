import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs/promises';

const NESTING_PROMPTED_KEY = 'resxEditorPro.fileNestingPrompted';

/**
 * Detects companion culture files (e.g., Strings.fr.resx alongside Strings.resx)
 * and offers to configure VS Code file nesting if not already configured.
 */
export async function checkAndOfferFileNesting(
  document: vscode.TextDocument,
  context: vscode.ExtensionContext,
  output: vscode.OutputChannel
): Promise<void> {
  output.appendLine(`[File Nesting] Checking for companion files for: ${path.basename(document.fileName)}`);

  // Only prompt once per workspace
  const alreadyPrompted = context.workspaceState.get<boolean>(NESTING_PROMPTED_KEY, false);
  if (alreadyPrompted) {
    output.appendLine('[File Nesting] Already prompted in this workspace, skipping.');
    return;
  }

  const workspaceFolder = vscode.workspace.getWorkspaceFolder(document.uri);
  if (!workspaceFolder) {
    output.appendLine('[File Nesting] No workspace folder found.');
    return;
  }

  const companionFiles = await findCultureCompanionFiles(document.uri);
  output.appendLine(`[File Nesting] Found ${companionFiles.length} companion files: ${companionFiles.map(f => path.basename(f)).join(', ') || 'none'}`);

  if (companionFiles.length === 0) {
    return;
  }

  output.appendLine(`Detected ${companionFiles.length} culture companion files for ${path.basename(document.fileName)}`);

  // Check if nesting is already configured
  const config = vscode.workspace.getConfiguration('explorer.fileNesting', workspaceFolder);
  const existingPatterns = config.get<Record<string, string>>('patterns') ?? {};
  const resxPattern = '*.resx';

  if (resxPattern in existingPatterns) {
    output.appendLine('File nesting already configured for .resx files.');
    await context.workspaceState.update(NESTING_PROMPTED_KEY, true);
    return;
  }

  // Offer to configure
  const response = await vscode.window.showInformationMessage(
    `Culture files detected (${companionFiles.map(f => path.basename(f)).join(', ')}). Enable VS Code file nesting to keep them tidy?`,
    'Yes, configure',
    'Not now'
  );

  if (response === 'Yes, configure') {
    await configureFileNesting(workspaceFolder, output);
  }

  // Mark as prompted regardless of user choice
  await context.workspaceState.update(NESTING_PROMPTED_KEY, true);
}

/**
 * Find culture-specific companion files for a given .resx file.
 * E.g., for Strings.resx, finds Strings.fr.resx, Strings.de.resx, etc.
 */
async function findCultureCompanionFiles(fileUri: vscode.Uri): Promise<string[]> {
  const filePath = fileUri.fsPath;
  const dir = path.dirname(filePath);
  const basename = path.basename(filePath);

  // Only check base files (e.g., Strings.resx, not Strings.fr.resx)
  const match = basename.match(/^([^.]+)\.resx$/);
  if (!match) {
    // This is a culture-specific file (e.g., simple.de.resx), not a base file
    return [];
  }

  const baseName = match[1];
  const pattern = new RegExp(`^${escapeRegex(baseName)}\\.[a-z]{2}(-[A-Z]{2})?\\.resx$`);

  try {
    const entries = await fs.readdir(dir);
    const companions = entries.filter(entry => pattern.test(entry));
    return companions.map(entry => path.join(dir, entry));
  } catch {
    return [];
  }
}

/**
 * Configure VS Code file nesting patterns for .resx files.
 */
async function configureFileNesting(
  workspaceFolder: vscode.WorkspaceFolder,
  output: vscode.OutputChannel
): Promise<void> {
  const config = vscode.workspace.getConfiguration('explorer.fileNesting', workspaceFolder);
  const existingPatterns = config.get<Record<string, string>>('patterns') ?? {};

  const updatedPatterns = {
    ...existingPatterns,
    '*.resx': '${capture}.*.resx, ${capture}.Designer.cs',
  };

  try {
    await config.update('patterns', updatedPatterns, vscode.ConfigurationTarget.Workspace);
    output.appendLine('File nesting configured for .resx files.');
    vscode.window.showInformationMessage('File nesting configured! Culture files will now nest under their base files.');
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    output.appendLine(`Failed to configure file nesting: ${message}`);
    vscode.window.showErrorMessage(`Failed to configure file nesting: ${message}`);
  }
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
