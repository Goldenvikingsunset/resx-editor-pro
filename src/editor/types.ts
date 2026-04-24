/** A single string resource entry from a .resx file */
export interface ResxEntry {
  key: string;
  value: string;
  comment?: string;
}

/** Result of parsing a .resx file */
export interface ParseResult {
  entries: ResxEntry[];
  /** Raw XML preserved for lossless save */
  rawXml: string;
  lineEnding: '\r\n' | '\n';
  indentSize: 2 | 4;
}

/** Result type — never throw from business logic */
export type Result<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };
