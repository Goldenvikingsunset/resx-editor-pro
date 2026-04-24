import * as crypto from 'crypto';

/** Generate a cryptographically secure nonce for webview Content-Security-Policy */
export function getNonce(): string {
  return crypto.randomBytes(16).toString('base64');
}
