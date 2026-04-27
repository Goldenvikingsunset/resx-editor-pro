import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs/promises';
import { ResxEditorProvider } from './editor/ResxEditorProvider';
import { LicenceManager, CHECKOUT_ANNUAL, CHECKOUT_LIFETIME } from './licence/LicenceManager';
import { MissingKeysProvider } from './sidebar/MissingKeysProvider';
import { EMPTY_RESX_TEMPLATE } from './editor/ResxDocument';
import { openMultiCultureView } from './features/multiCultureView';
import { getActiveResxUri } from './util/activeResx';
import { runTranslateWorkflow } from './features/translateWorkflow';
import { exportToExcel, importFromExcel } from './features/excelRoundTrip';
import { generateDesignerCs, detectNamespace } from './features/designerGen';

export function activate(context: vscode.ExtensionContext): void {
  const output = vscode.window.createOutputChannel('ResX Editor Pro');
  const licence = new LicenceManager(context, output);

  // Status bar — defined early so editorProvider callback can reference it
  let currentEntryCount: number | undefined;
  const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBar.command = 'resxEditorPro.showCommands';
  statusBar.tooltip = 'Click to show ResX commands';
  context.subscriptions.push(statusBar);

  const updateStatusBar = () => {
    const hasResxOpen = vscode.workspace.textDocuments.some(doc =>
      doc.fileName.endsWith('.resx') || doc.fileName.endsWith('.resw')
    );
    if (hasResxOpen) {
      const countPart = currentEntryCount !== undefined ? ` — ${currentEntryCount} entries` : '';
      const tier = licence.isPro() ? 'Pro' : 'Free';
      statusBar.text = `ResX Editor Pro${countPart} — ${tier}`;
      statusBar.show();
    } else {
      currentEntryCount = undefined;
      statusBar.hide();
    }
  };

  // Register custom editor
  const editorProvider = ResxEditorProvider.register(context, licence, output, (count) => {
    currentEntryCount = count;
    updateStatusBar();
  });
  context.subscriptions.push(editorProvider);

  // Register sidebar
  const missingKeysProvider = new MissingKeysProvider(licence, output);
  const treeView = vscode.window.registerTreeDataProvider(
    'resxEditorPro.missingKeys',
    missingKeysProvider
  );
  context.subscriptions.push(treeView);

  // Tab Groups API fires for custom editors (webviews); onDidChangeActiveTextEditor does not
  context.subscriptions.push(
    vscode.window.tabGroups.onDidChangeTabs(async () => {
      const activeTab = vscode.window.tabGroups.activeTabGroup.activeTab;
      if (!activeTab) { missingKeysProvider.clear(); return; }
      const input = activeTab.input;
      if (input instanceof vscode.TabInputCustom || input instanceof vscode.TabInputText) {
        if (input.uri.fsPath.endsWith('.resx')) {
          await missingKeysProvider.analyseFile(input.uri);
        } else {
          missingKeysProvider.clear();
        }
      } else {
        missingKeysProvider.clear();
      }
    }),
    vscode.workspace.onDidSaveTextDocument(async (doc) => {
      if (!doc.fileName.endsWith('.resx')) { return; }
      const activeTab = vscode.window.tabGroups.activeTabGroup.activeTab;
      const input = activeTab?.input;
      if (input instanceof vscode.TabInputCustom || input instanceof vscode.TabInputText) {
        await missingKeysProvider.analyseFile(input.uri);
      }
    })
  );

  // Auto-generate Designer.cs on save (Pro feature)
  context.subscriptions.push(
    vscode.workspace.onDidSaveTextDocument(async (doc) => {
      if (!doc.fileName.endsWith('.resx')) { return; }
      const config = vscode.workspace.getConfiguration('resxEditorPro');
      if (!config.get<boolean>('generateDesignerOnSave', false)) { return; }
      if (!licence.isPro()) { return; }

      const uri = vscode.Uri.file(doc.fileName);
      let ns: string | undefined = await detectNamespace(uri);
      if (!ns) {
        const setting = config.get<string>('designerNamespace', '').trim();
        if (setting) { ns = setting; }
      }
      if (!ns) { ns = context.globalState.get<string>('resxEditorPro.storedNamespace'); }
      if (!ns) {
        const input = await vscode.window.showInputBox({
          prompt: 'Enter namespace for generated Designer.cs',
          placeHolder: 'e.g. MyApp.Properties',
        });
        if (!input) { return; }
        ns = input;
        await context.globalState.update('resxEditorPro.storedNamespace', ns);
      }

      const result = await generateDesignerCs(uri, ns);
      if (result.ok) {
        vscode.window.setStatusBarMessage('Designer.cs updated', 3000);
      } else {
        output.appendLine(`[designerGen] ${result.error}`);
      }
    })
  );

  // Update status bar on various events
  context.subscriptions.push(
    vscode.window.onDidChangeActiveTextEditor(updateStatusBar),
    vscode.workspace.onDidOpenTextDocument(updateStatusBar),
    vscode.workspace.onDidCloseTextDocument(updateStatusBar)
  );

  // Update status bar when licence state changes
  licence.onLicenceChanged(updateStatusBar);

  // Initial update
  updateStatusBar();

  // Commands
  context.subscriptions.push(
    vscode.commands.registerCommand('resxEditorPro.enterLicenceKey', async () => {
      await licence.promptForKey();
    }),

    vscode.commands.registerCommand('resxEditorPro.newFile', async () => {
      await createNewResxFile(output);
    }),

    vscode.commands.registerCommand('resxEditorPro.translateMissing', async (uri?: vscode.Uri) => {
      if (!licence.isPro()) {
        showUpgradePrompt('Translate Missing Strings');
        return;
      }
      const targetUri = uri ?? getActiveResxUri();
      if (!targetUri) {
        vscode.window.showInformationMessage('Open a .resx file first to translate missing strings.');
        return;
      }
      await runTranslateWorkflow(targetUri, context, output);
    }),

    vscode.commands.registerCommand('resxEditorPro.exportExcel', async () => {
      if (!licence.isPro()) {
        showUpgradePrompt('Export to Excel');
        return;
      }
      const uri = getActiveResxUri();
      if (!uri) {
        vscode.window.showInformationMessage('Open a .resx file first to export to Excel.');
        return;
      }
      const result = await exportToExcel(uri);
      if (!result.ok) {
        vscode.window.showErrorMessage(result.error);
        output.appendLine(`[exportExcel] ${result.error}`);
      }
    }),

    vscode.commands.registerCommand('resxEditorPro.importExcel', async () => {
      if (!licence.isPro()) {
        showUpgradePrompt('Import from Excel');
        return;
      }
      const uri = getActiveResxUri();
      if (!uri) {
        vscode.window.showInformationMessage('Open a .resx file first to import from Excel.');
        return;
      }
      const result = await importFromExcel(uri);
      if (!result.ok) {
        vscode.window.showErrorMessage(result.error);
        output.appendLine(`[importExcel] ${result.error}`);
      }
    }),

    vscode.commands.registerCommand('resxEditorPro.resetFileNestingPrompt', async () => {
      const key = 'resxEditorPro.fileNestingPrompted';
      const wasBefore = context.workspaceState.get<boolean>(key, false);
      await context.workspaceState.update(key, undefined);
      const isAfter = context.workspaceState.get<boolean>(key, false);
      output.appendLine(`[Reset] Workspace state before: ${wasBefore}, after: ${isAfter}`);
      output.appendLine('File nesting prompt state reset.');
      vscode.window.showInformationMessage(
        'File nesting prompt reset. Now open simple.resx (base file, not simple.de.resx) to see the prompt.'
      );
    }),

    vscode.commands.registerCommand('resxEditorPro.addEntry', async () => {
      if (!getActiveResxUri()) {
        vscode.window.showInformationMessage('Open a .resx file first.');
        return;
      }
      // Delegate to the webview — trigger the "Add Entry" UI
      vscode.commands.executeCommand('workbench.action.focusActiveEditorGroup');
      vscode.window.showInformationMessage('Use the "+ Add Entry" button in the editor toolbar.');
    }),

    vscode.commands.registerCommand('resxEditorPro.showWelcome', async () => {
      await vscode.commands.executeCommand('workbench.action.openWalkthrough', 'GingerTurtle.resx-editor-pro#resxEditorPro.welcome');
    }),

    vscode.commands.registerCommand('resxEditorPro.showCommands', async () => {
      await vscode.commands.executeCommand('workbench.action.quickOpen', '>ResX: ');
    }),

    vscode.commands.registerCommand('resxEditorPro.multiCultureView', async (uri?: vscode.Uri) => {
      if (!licence.isPro()) {
        showUpgradePrompt('Multi-Culture View');
        return;
      }

      // URI may be passed from explorer context menu; otherwise fall back to the active tab
      const targetUri = uri ?? getActiveResxUri();

      if (!targetUri) {
        vscode.window.showInformationMessage(
          'Open a .resx file first to use Multi-Culture View.'
        );
        return;
      }

      await openMultiCultureView(targetUri, output);
    }),

    vscode.commands.registerCommand('resxEditorPro.openCultureFile', async (uri: vscode.Uri, keyName?: string) => {
      // Open the culture file in the custom editor
      await vscode.commands.executeCommand('vscode.openWith', uri, ResxEditorProvider.VIEW_TYPE);

      if (keyName) {
        // TODO: Focus the add-entry form with this key pre-filled
        vscode.window.showInformationMessage(
          `Culture file opened. Add missing key: ${keyName}`
        );
      }
    }),

    vscode.commands.registerCommand('resxEditorPro.translateAllMissing', async () => {
      if (!licence.isPro()) {
        showUpgradePrompt('Translate All Missing');
        return;
      }
      await vscode.commands.executeCommand('resxEditorPro.translateMissing', missingKeysProvider.currentBaseFile);
    })
  );

  // Offer git diff configuration on first activation
  offerGitDiffConfig(context, output).catch(err => {
    output.appendLine(`[gitDiff] ${String(err)}`);
  });

  output.appendLine('ResX Editor Pro activated.');
}

export function deactivate(): void {
  // Cleanup handled via context.subscriptions
}

async function createNewResxFile(output: vscode.OutputChannel): Promise<void> {
  // Step 1: Get workspace folder
  const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
  if (!workspaceFolder) {
    vscode.window.showErrorMessage('No workspace folder open. Please open a folder first.');
    return;
  }

  // Step 2: Ask for filename (without extension)
  const filename = await vscode.window.showInputBox({
    prompt: 'Enter the resource file name (without .resx extension)',
    placeHolder: 'e.g., Strings, Resources, Messages',
    validateInput: (value) => {
      if (!value.trim()) {
        return 'Filename cannot be empty';
      }
      if (value.includes('.')) {
        return 'Do not include file extension';
      }
      if (!/^[a-zA-Z0-9_-]+$/.test(value)) {
        return 'Filename can only contain letters, numbers, hyphens, and underscores';
      }
      return null;
    },
  });

  if (!filename) {
    output.appendLine('New file creation cancelled — no filename provided.');
    return;
  }

  // Step 3: Ask for culture
  const cultureOptions: vscode.QuickPickItem[] = [
    { label: 'Default (no culture)', description: `${filename}.resx`, detail: 'Base/fallback resource file' },
    { label: 'EN', description: `${filename}.en.resx`, detail: 'English' },
    { label: 'FR', description: `${filename}.fr.resx`, detail: 'French' },
    { label: 'DE', description: `${filename}.de.resx`, detail: 'German' },
    { label: 'ES', description: `${filename}.es.resx`, detail: 'Spanish' },
    { label: 'IT', description: `${filename}.it.resx`, detail: 'Italian' },
    { label: 'ZH', description: `${filename}.zh.resx`, detail: 'Chinese' },
    { label: 'Custom...', description: 'Enter custom culture code' },
  ];

  const cultureChoice = await vscode.window.showQuickPick(cultureOptions, {
    placeHolder: 'Select culture for this resource file',
  });

  if (!cultureChoice) {
    output.appendLine('New file creation cancelled — no culture selected.');
    return;
  }

  let finalFilename: string;
  if (cultureChoice.label === 'Default (no culture)') {
    finalFilename = `${filename}.resx`;
  } else if (cultureChoice.label === 'Custom...') {
    const customCulture = await vscode.window.showInputBox({
      prompt: 'Enter culture code (e.g., en-US, fr-FR, de-DE)',
      placeHolder: 'e.g., en-US, pt-BR, zh-CN',
      validateInput: (value) => {
        if (!value.trim()) {
          return 'Culture code cannot be empty';
        }
        if (!/^[a-z]{2}(-[A-Z]{2})?$/.test(value)) {
          return 'Invalid format. Use: xx or xx-XX (e.g., en, en-US)';
        }
        return null;
      },
    });
    if (!customCulture) {
      output.appendLine('New file creation cancelled — no custom culture provided.');
      return;
    }
    finalFilename = `${filename}.${customCulture}.resx`;
  } else {
    const culture = cultureChoice.label.toLowerCase();
    finalFilename = `${filename}.${culture}.resx`;
  }

  // Step 4: Determine file path
  const targetDir = workspaceFolder.uri.fsPath;
  const filePath = path.join(targetDir, finalFilename);

  // Step 5: Check if file already exists
  try {
    await fs.access(filePath);
    const overwrite = await vscode.window.showWarningMessage(
      `File "${finalFilename}" already exists. Overwrite?`,
      { modal: true },
      'Overwrite'
    );
    if (overwrite !== 'Overwrite') {
      output.appendLine('New file creation cancelled — file exists and overwrite declined.');
      return;
    }
  } catch {
    // File doesn't exist, proceed
  }

  // Step 6: Create the file with empty template
  try {
    await fs.writeFile(filePath, EMPTY_RESX_TEMPLATE, 'utf-8');
    output.appendLine(`Created new .resx file: ${filePath}`);

    // Step 7: Open in custom editor
    const fileUri = vscode.Uri.file(filePath);
    await vscode.commands.executeCommand('vscode.openWith', fileUri, ResxEditorProvider.VIEW_TYPE);

    vscode.window.showInformationMessage(`Created ${finalFilename}`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    output.appendLine(`Failed to create .resx file: ${message}`);
    vscode.window.showErrorMessage(`Failed to create file: ${message}`);
  }
}

async function offerGitDiffConfig(
  context: vscode.ExtensionContext,
  output: vscode.OutputChannel
): Promise<void> {
  const key = 'resxEditorPro.gitDiffConfigured';
  if (context.globalState.get<boolean>(key)) { return; }

  const selection = await vscode.window.showInformationMessage(
    'Configure VS Code so .resx files show text diffs in Git? (Recommended)',
    'Yes',
    "Don't ask again"
  );

  if (selection === 'Yes') {
    const config = vscode.workspace.getConfiguration('workbench');
    const assoc = config.get<Record<string, string>>('editorAssociations', {});
    assoc['{git}:/**/*.{resx}'] = 'default';
    await config.update('editorAssociations', assoc, vscode.ConfigurationTarget.Workspace);
    output.appendLine('[gitDiff] Configured editorAssociations for .resx git diffs.');
  }

  if (selection === 'Yes' || selection === "Don't ask again") {
    await context.globalState.update(key, true);
  }
}

function showUpgradePrompt(feature: string): void {
  vscode.window.showInformationMessage(
    `${feature} is a Pro feature. Unlock translation, multi-culture view, and Excel round-trip.`,
    'Annual — £29.99/yr',
    'Lifetime — £79.99'
  ).then(selection => {
    if (selection === 'Annual — £29.99/yr') {
      vscode.env.openExternal(vscode.Uri.parse(CHECKOUT_ANNUAL));
    } else if (selection === 'Lifetime — £79.99') {
      vscode.env.openExternal(vscode.Uri.parse(CHECKOUT_LIFETIME));
    }
  });
}
