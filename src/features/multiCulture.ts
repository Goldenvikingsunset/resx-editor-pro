import * as vscode from 'vscode';
import * as path from 'path';
import { parseResx, addEntryToXml } from '../editor/ResxDocument';
import type { ResxEntry, Result } from '../editor/types';

/** Detects companion culture files for a base .resx file.
 * e.g. Strings.resx → [Strings.fr.resx, Strings.de.resx, Strings.es.resx]
 */
export async function detectCultureFiles(
  baseUri: vscode.Uri
): Promise<vscode.Uri[]> {
  const dir = path.dirname(baseUri.fsPath);
  const baseName = path.basename(baseUri.fsPath, '.resx');

  const pattern = new vscode.RelativePattern(dir, `${baseName}.*.resx`);
  return vscode.workspace.findFiles(pattern);
}

/** Returns keys present in the base file but missing from a culture file */
export function findMissingKeys(
  baseEntries: ResxEntry[],
  cultureEntries: ResxEntry[]
): string[] {
  const cultureKeys = new Set(cultureEntries.map(e => e.key));
  return baseEntries
    .map(e => e.key)
    .filter(k => !cultureKeys.has(k));
}

/** Returns percentage of keys translated in a culture file */
export function translationCompleteness(
  baseEntries: ResxEntry[],
  cultureEntries: ResxEntry[]
): number {
  if (baseEntries.length === 0) { return 100; }
  const missing = findMissingKeys(baseEntries, cultureEntries).length;
  return Math.round(((baseEntries.length - missing) / baseEntries.length) * 100);
}

/** Adds missing keys as empty entries to a culture file */
export async function addMissingKeysToFile(
  cultureUri: vscode.Uri,
  missingKeys: string[],
  baseEntries: ResxEntry[]
): Promise<Result<void>> {
  const doc = await vscode.workspace.openTextDocument(cultureUri);
  const parseResult = parseResx(doc.getText());
  if (!parseResult.ok) { return parseResult; }

  let xml = parseResult.value.rawXml;
  const { indentSize, lineEnding } = parseResult.value;

  for (const key of missingKeys) {
    const baseEntry = baseEntries.find(e => e.key === key);
    const comment = baseEntry?.comment;
    const entry: ResxEntry = comment ? { key, value: '', comment } : { key, value: '' };
    const addResult = addEntryToXml(xml, entry, indentSize, lineEnding);
    if (!addResult.ok) { return addResult; }
    xml = addResult.value;
  }

  const edit = new vscode.WorkspaceEdit();
  edit.replace(cultureUri, new vscode.Range(0, 0, doc.lineCount, 0), xml);
  await vscode.workspace.applyEdit(edit);

  return { ok: true, value: undefined };
}
