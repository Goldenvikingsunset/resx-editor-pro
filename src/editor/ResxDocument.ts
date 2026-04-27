import { XMLParser } from 'fast-xml-parser';
import type { ResxEntry, ParseResult, Result } from './types';

// Parser config — preserves attribute order, comments, and structure
const PARSER_OPTIONS = {
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  preserveOrder: true,
  commentPropName: '#comment',
  parseAttributeValue: false,
  trimValues: false,
} as const;

/**
 * Microsoft ResX 2.0 empty file template.
 * Matches Visual Studio's default structure with all required resheader blocks.
 */
export const EMPTY_RESX_TEMPLATE = `<?xml version="1.0" encoding="utf-8"?>
<root>
  <xsd:schema id="root" xmlns="" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:msdata="urn:schemas-microsoft-com:xml-msdata">
    <xsd:import namespace="http://www.w3.org/XML/1998/namespace" />
    <xsd:element name="root" msdata:IsDataSet="true">
      <xsd:complexType>
        <xsd:choice maxOccurs="unbounded">
          <xsd:element name="metadata">
            <xsd:complexType>
              <xsd:sequence>
                <xsd:element name="value" type="xsd:string" minOccurs="0" />
              </xsd:sequence>
              <xsd:attribute name="name" use="required" type="xsd:string" />
              <xsd:attribute name="type" type="xsd:string" />
              <xsd:attribute name="mimetype" type="xsd:string" />
              <xsd:attribute ref="xml:space" />
            </xsd:complexType>
          </xsd:element>
          <xsd:element name="assembly">
            <xsd:complexType>
              <xsd:attribute name="alias" type="xsd:string" />
              <xsd:attribute name="name" type="xsd:string" />
            </xsd:complexType>
          </xsd:element>
          <xsd:element name="data">
            <xsd:complexType>
              <xsd:sequence>
                <xsd:element name="value" type="xsd:string" minOccurs="0" msdata:Ordinal="1" />
                <xsd:element name="comment" type="xsd:string" minOccurs="0" msdata:Ordinal="2" />
              </xsd:sequence>
              <xsd:attribute name="name" type="xsd:string" use="required" msdata:Ordinal="1" />
              <xsd:attribute name="type" type="xsd:string" msdata:Ordinal="3" />
              <xsd:attribute name="mimetype" type="xsd:string" msdata:Ordinal="4" />
              <xsd:attribute ref="xml:space" />
            </xsd:complexType>
          </xsd:element>
          <xsd:element name="resheader">
            <xsd:complexType>
              <xsd:sequence>
                <xsd:element name="value" type="xsd:string" minOccurs="0" msdata:Ordinal="1" />
              </xsd:sequence>
              <xsd:attribute name="name" type="xsd:string" use="required" />
            </xsd:complexType>
          </xsd:element>
        </xsd:choice>
      </xsd:complexType>
    </xsd:element>
  </xsd:schema>
  <resheader name="resmimetype">
    <value>text/microsoft-resx</value>
  </resheader>
  <resheader name="version">
    <value>2.0</value>
  </resheader>
  <resheader name="reader">
    <value>System.Resources.ResXResourceReader, System.Windows.Forms, Version=4.0.0.0, Culture=neutral, PublicKeyToken=b77a5c561934e089</value>
  </resheader>
  <resheader name="writer">
    <value>System.Resources.ResXResourceWriter, System.Windows.Forms, Version=4.0.0.0, Culture=neutral, PublicKeyToken=b77a5c561934e089</value>
  </resheader>
</root>`;

/**
 * Parse a .resx file into entries.
 * IMPORTANT: rawXml is stored so we can surgically update it rather than
 * rebuilding the entire file — this preserves headers, comments, line endings.
 */
export function parseResx(xmlContent: string): Result<ParseResult> {
  if (xmlContent.includes('<<<<<<<')) {
    return { ok: false, error: 'MERGE_CONFLICT' };
  }
  try {
    const lineEnding = xmlContent.includes('\r\n') ? '\r\n' : '\n';
    const indentSize = detectIndent(xmlContent);
    const parser = new XMLParser(PARSER_OPTIONS);
    const parsed = parser.parse(xmlContent);

    const entries = extractEntries(parsed);

    return {
      ok: true,
      value: { entries, rawXml: xmlContent, lineEnding, indentSize },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, error: `Failed to parse .resx: ${message}` };
  }
}

/**
 * Add a new entry to the raw XML string surgically.
 * Inserts before the closing </root> tag to preserve all existing content.
 */
export function addEntryToXml(
  rawXml: string,
  entry: ResxEntry,
  indentSize: 2 | 4,
  lineEnding: '\r\n' | '\n'
): Result<string> {
  const indent = ' '.repeat(indentSize);
  const comment = entry.comment
    ? `${indent}  <comment>${escapeXml(entry.comment)}</comment>${lineEnding}`
    : '';

  const dataBlock =
    `${indent}<data name="${escapeXml(entry.key)}" xml:space="preserve">${lineEnding}` +
    `${indent}  <value>${escapeXml(entry.value)}</value>${lineEnding}` +
    comment +
    `${indent}</data>${lineEnding}`;

  const closeTagIndex = rawXml.lastIndexOf('</root>');
  if (closeTagIndex === -1) {
    return { ok: false, error: 'Invalid .resx: missing </root> closing tag' };
  }

  const updated =
    rawXml.slice(0, closeTagIndex) +
    dataBlock +
    rawXml.slice(closeTagIndex);

  return { ok: true, value: updated };
}

/**
 * Update an existing entry's value and/or comment surgically.
 * Finds the <data name="key"> block and replaces only its <value> and <comment> children.
 */
export function updateEntryInXml(
  rawXml: string,
  key: string,
  updates: Partial<Pick<ResxEntry, 'value' | 'comment'>>,
  indentSize: 2 | 4 = 4
): Result<string> {
  const indent = ' '.repeat(indentSize);
  // Regex to find the specific <data name="key"> block
  // Handles both xml:space="preserve" and plain data elements
  const dataBlockRegex = new RegExp(
    `(<data\\s+name="${escapeRegex(key)}"[^>]*>)(.*?)(</data>)`,
    'gs'
  );

  if (!dataBlockRegex.test(rawXml)) {
    return { ok: false, error: `Key not found: ${key}` };
  }

  dataBlockRegex.lastIndex = 0;
  const updated = rawXml.replace(dataBlockRegex, (_match, open, inner, close) => {
    let newInner = inner;

    if (updates.value !== undefined) {
      newInner = newInner.replace(
        /<value>.*?<\/value>/s,
        `<value>${escapeXml(updates.value)}</value>`
      );
    }

    if (updates.comment !== undefined) {
      if (updates.comment === '') {
        // Remove comment element
        newInner = newInner.replace(/\s*<comment>.*?<\/comment>/s, '');
      } else if (/<comment>/.test(newInner)) {
        newInner = newInner.replace(
          /<comment>.*?<\/comment>/s,
          `<comment>${escapeXml(updates.comment)}</comment>`
        );
      } else {
        // Add comment before closing tag
        newInner = newInner.replace(
          /(\s*)$/,
          `\n${indent}  <comment>${escapeXml(updates.comment)}</comment>$1`
        );
      }
    }

    return `${open}${newInner}${close}`;
  });

  return { ok: true, value: updated };
}

/**
 * Delete an entry from the raw XML surgically.
 */
export function deleteEntryFromXml(rawXml: string, key: string): Result<string> {
  const dataBlockRegex = new RegExp(
    `\\s*<data\\s+name="${escapeRegex(key)}"[^>]*>.*?</data>`,
    'gs'
  );

  if (!dataBlockRegex.test(rawXml)) {
    return { ok: false, error: `Key not found: ${key}` };
  }

  dataBlockRegex.lastIndex = 0;
  const updated = rawXml.replace(dataBlockRegex, '');
  return { ok: true, value: updated };
}

// ── Helpers ────────────────────────────────────────────────────────────────

function extractEntries(parsed: unknown[]): ResxEntry[] {
  const entries: ResxEntry[] = [];

  function walk(nodes: unknown[]): void {
    for (const node of nodes) {
      if (!isObject(node)) { continue; }
      if ('root' in node) {
        walk(node['root'] as unknown[]);
      } else if ('data' in node) {
        const attrs = (node as Record<string, unknown>)[':@'] as Record<string, string> | undefined;
        const name = attrs?.['@_name'];
        const type = attrs?.['@_type'] ?? '';

        // Skip ResXFileRef entries — we never modify them
        if (type.includes('ResXFileRef')) { continue; }
        if (!name) { continue; }

        const children = (node as Record<string, unknown[]>)['data'] ?? [];
        const valueNode = children.find(c => isObject(c) && 'value' in c);
        const commentNode = children.find(c => isObject(c) && 'comment' in c);

        const value = valueNode
          ? String(((valueNode as Record<string, unknown[]>)['value']?.[0] as Record<string, string>)?.['#text'] ?? '')
          : '';
        const comment = commentNode
          ? String(((commentNode as Record<string, unknown[]>)['comment']?.[0] as Record<string, string>)?.['#text'] ?? '')
          : undefined;

        entries.push({ key: name, value, ...(comment ? { comment } : {}) });
      } else {
        // Recurse into any child arrays
        for (const val of Object.values(node)) {
          if (Array.isArray(val)) { walk(val); }
        }
      }
    }
  }

  walk(parsed);
  return entries;
}

function detectIndent(xml: string): 2 | 4 {
  const match = xml.match(/\n( +)<data/);
  if (!match) { return 4; }
  return match[1].length === 2 ? 2 : 4;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}
