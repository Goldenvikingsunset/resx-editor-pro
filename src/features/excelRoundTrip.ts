import * as vscode from 'vscode';
import * as path from 'path';
import * as XLSX from 'xlsx';
import { parseResx, addEntryToXml, updateEntryInXml } from '../editor/ResxDocument';
import type { ResxEntry, Result } from '../editor/types';
import { detectCultureFiles } from './multiCulture';

/** Export base + all culture files to a single Excel workbook.
 *  Columns: Key | Comment | EN | FR | DE | … (all detected cultures)
 */
export async function exportToExcel(baseUri: vscode.Uri): Promise<Result<void>> {
  try {
    const cultureUris = await detectCultureFiles(baseUri);
    const allUris = [baseUri, ...cultureUris];

    // Parse all files
    const fileData: Array<{ lang: string; entries: ResxEntry[] }> = [];
    for (const uri of allUris) {
      const doc = await vscode.workspace.openTextDocument(uri);
      const result = parseResx(doc.getText());
      if (!result.ok) {
        return { ok: false, error: `Could not parse ${path.basename(uri.fsPath)}: ${result.error}` };
      }
      const lang = extractLang(uri.fsPath);
      fileData.push({ lang, entries: result.value.entries });
    }

    // Build row data: key → { comment, [lang]: value }
    const rowMap = new Map<string, Record<string, string>>();
    const langs = fileData.map(f => f.lang);

    for (const { lang, entries } of fileData) {
      for (const entry of entries) {
        if (!rowMap.has(entry.key)) {
          rowMap.set(entry.key, { Key: entry.key, Comment: entry.comment ?? '' });
        }
        rowMap.get(entry.key)![lang] = entry.value;
      }
    }

    const headers = ['Key', 'Comment', ...langs];
    const rows = [headers, ...[...rowMap.values()].map(r => headers.map(h => r[h] ?? ''))];

    const ws = XLSX.utils.aoa_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Strings');

    // Save dialog
    const saveUri = await vscode.window.showSaveDialog({
      defaultUri: vscode.Uri.file(
        path.join(path.dirname(baseUri.fsPath), 'strings-export.xlsx')
      ),
      filters: { 'Excel Workbook': ['xlsx'] },
    });

    if (!saveUri) { return { ok: true, value: undefined }; } // user cancelled

    XLSX.writeFile(wb, saveUri.fsPath);
    vscode.window.showInformationMessage(`Exported to ${path.basename(saveUri.fsPath)}`);

    return { ok: true, value: undefined };
  } catch (err) {
    return { ok: false, error: `Export failed: ${String(err)}` };
  }
}

/** Import from Excel — update all culture .resx files atomically */
export async function importFromExcel(baseUri: vscode.Uri): Promise<Result<void>> {
  try {
    const openUri = await vscode.window.showOpenDialog({
      canSelectMany: false,
      filters: { 'Excel Workbook': ['xlsx'] },
    });
    if (!openUri || openUri.length === 0) { return { ok: true, value: undefined }; }

    const wb = XLSX.readFile(openUri[0].fsPath);
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json<Record<string, string>>(ws);

    if (rows.length === 0) {
      return { ok: false, error: 'Excel file appears empty' };
    }

    // Detect language columns (everything except Key and Comment)
    const langCols = Object.keys(rows[0]).filter(k => k !== 'Key' && k !== 'Comment');

    const cultureUris = await detectCultureFiles(baseUri);
    const allUris = [baseUri, ...cultureUris];

    // Map lang → uri
    const langUriMap = new Map<string, vscode.Uri>();
    for (const uri of allUris) {
      langUriMap.set(extractLang(uri.fsPath), uri);
    }

    // Apply updates per language file
    for (const lang of langCols) {
      const uri = langUriMap.get(lang);
      if (!uri) { continue; } // unknown culture — skip silently

      const doc = await vscode.workspace.openTextDocument(uri);
      const parsed = parseResx(doc.getText());
      if (!parsed.ok) { continue; }

      let xml = parsed.value.rawXml;
      const existingKeys = new Set(parsed.value.entries.map(e => e.key));

      for (const row of rows) {
        const key = row['Key'];
        const value = row[lang] ?? '';
        if (!key) { continue; }

        if (existingKeys.has(key)) {
          const r = updateEntryInXml(xml, key, { value }, parsed.value.indentSize);
          if (r.ok) { xml = r.value; }
        } else {
          const comment = row['Comment'];
          const entry: ResxEntry = comment ? { key, value, comment } : { key, value };
          const r = addEntryToXml(xml, entry, parsed.value.indentSize, parsed.value.lineEnding);
          if (r.ok) { xml = r.value; }
        }
      }

      const edit = new vscode.WorkspaceEdit();
      edit.replace(uri, new vscode.Range(0, 0, doc.lineCount, 0), xml);
      await vscode.workspace.applyEdit(edit);
    }

    vscode.window.showInformationMessage(
      `Import complete — updated ${langCols.length} culture file(s).`
    );
    return { ok: true, value: undefined };
  } catch (err) {
    return { ok: false, error: `Import failed: ${String(err)}` };
  }
}

/** Extract language code from filename.
 *  Strings.resx       → 'EN' (base)
 *  Strings.fr.resx    → 'fr'
 *  Strings.zh-CN.resx → 'zh-CN'
 */
function extractLang(filePath: string): string {
  const base = path.basename(filePath, '.resx');
  const parts = base.split('.');
  return parts.length > 1 ? parts[parts.length - 1] : 'EN';
}
