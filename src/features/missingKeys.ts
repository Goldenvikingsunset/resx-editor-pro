import * as vscode from 'vscode';
import * as path from 'path';
import { parseResx } from '../editor/ResxDocument';
import { detectCultureFiles, findMissingKeys, translationCompleteness } from './multiCulture';
import type { ResxEntry } from '../editor/types';

export interface CultureStatus {
  uri: vscode.Uri;
  lang: string;
  missingKeys: string[];
  completeness: number;
}

/** Analyse a base .resx file and all its culture companions.
 *  Returns per-culture missing key info.
 */
export async function analyseMissingKeys(
  baseUri: vscode.Uri
): Promise<CultureStatus[]> {
  const baseDoc = await vscode.workspace.openTextDocument(baseUri);
  const baseParsed = parseResx(baseDoc.getText());
  if (!baseParsed.ok) { return []; }

  const baseEntries: ResxEntry[] = baseParsed.value.entries;
  const cultureUris = await detectCultureFiles(baseUri);
  const results: CultureStatus[] = [];

  for (const uri of cultureUris) {
    const doc = await vscode.workspace.openTextDocument(uri);
    const parsed = parseResx(doc.getText());
    if (!parsed.ok) { continue; }

    const lang = path.basename(uri.fsPath, '.resx').split('.').pop() ?? 'unknown';
    const missing = findMissingKeys(baseEntries, parsed.value.entries);
    const completeness = translationCompleteness(baseEntries, parsed.value.entries);

    results.push({ uri, lang, missingKeys: missing, completeness });
  }

  return results;
}
