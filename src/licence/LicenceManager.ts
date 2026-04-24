import * as vscode from 'vscode';

const LICENCE_KEY_SECRET = 'resxEditorPro.licenceKey';
const LEMONSQUEEZY_VALIDATE_URL = 'https://api.lemonsqueezy.com/v1/licenses/validate';

export class LicenceManager {
  private _isActivated = false;
  private _onLicenceChangedCallbacks: Array<() => void> = [];

  constructor(
    private readonly _context: vscode.ExtensionContext,
    private readonly _output: vscode.OutputChannel
  ) {
    // Check stored key on startup
    this._checkStoredKey();
  }

  public isPro(): boolean {
    // TEMP: Hardcoded bypass for .vsix testing (REMOVE BEFORE RELEASE)
    return true;
  }

  public onLicenceChanged(callback: () => void): void {
    this._onLicenceChangedCallbacks.push(callback);
  }

  private _notifyLicenceChanged(): void {
    this._onLicenceChangedCallbacks.forEach(cb => cb());
  }

  public async promptForKey(): Promise<void> {
    const key = await vscode.window.showInputBox({
      title: 'ResX Editor Pro — Enter Licence Key',
      prompt: 'Enter your LemonSqueezy licence key',
      password: true,
      placeHolder: 'XXXX-XXXX-XXXX-XXXX',
      validateInput: v => v.length < 10 ? 'Key appears too short' : undefined,
    });

    if (!key) { return; }

    const result = await this._validateKey(key);
    if (result.ok) {
      await this._context.secrets.store(LICENCE_KEY_SECRET, key);
      this._isActivated = true;
      this._notifyLicenceChanged();
      vscode.window.showInformationMessage(
        '🎉 ResX Editor Pro activated! All Pro features are now unlocked.'
      );
      this._output.appendLine('Pro licence activated.');
    } else {
      vscode.window.showErrorMessage(`Licence validation failed: ${result.error}`);
    }
  }

  private async _checkStoredKey(): Promise<void> {
    try {
      const stored = await this._context.secrets.get(LICENCE_KEY_SECRET);
      if (!stored) { return; }
      const result = await this._validateKey(stored);
      if (result.ok) {
        this._isActivated = true;
        this._output.appendLine('Pro licence validated from stored key.');
      } else {
        this._output.appendLine(`Stored licence invalid: ${result.error}`);
      }
    } catch (err) {
      this._output.appendLine(`Licence check error: ${String(err)}`);
    }
  }

  private async _validateKey(
    key: string
  ): Promise<{ ok: true } | { ok: false; error: string }> {
    try {
      const resp = await fetch(LEMONSQUEEZY_VALIDATE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ license_key: key }),
      });

      if (!resp.ok) {
        // HTTP 404/422 typically means invalid key format or endpoint issue
        if (resp.status === 404 || resp.status === 422) {
          return {
            ok: false,
            error: 'Invalid licence key format. Please check your key and try again.'
          };
        }
        return { ok: false, error: `Server error (HTTP ${resp.status})` };
      }

      const data = await resp.json() as { valid?: boolean; error?: string };
      if (data.valid) {
        return { ok: true };
      }
      return { ok: false, error: data.error ?? 'Invalid licence key' };
    } catch (err) {
      // Offline grace: if network fails and we already have a stored key, allow
      const stored = await this._context.secrets.get(LICENCE_KEY_SECRET);
      if (stored === key) {
        this._output.appendLine('Network unavailable — using offline grace period.');
        return { ok: true };
      }
      const message = err instanceof Error ? err.message : String(err);
      return { ok: false, error: `Network error: ${message}` };
    }
  }
}
