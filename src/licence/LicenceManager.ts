import * as vscode from 'vscode';

const LICENCE_KEY_SECRET = 'resxEditorPro.licenceKey';
const INSTANCE_ID_SECRET  = 'resxEditorPro.instanceId';

const LEMONSQUEEZY_ACTIVATE_URL = 'https://api.lemonsqueezy.com/v1/licenses/activate';
const LEMONSQUEEZY_VALIDATE_URL = 'https://api.lemonsqueezy.com/v1/licenses/validate';

/** Numeric variant IDs for ResX Editor Pro on LemonSqueezy.
 *  Annual £29.99/yr → 1581401  |  Lifetime £79.99 → 1581410
 */
const KNOWN_VARIANT_IDS = new Set([1581401, 1581410]);

export const STORE_URL         = 'https://gingerturtle.lemonsqueezy.com/';
export const CHECKOUT_ANNUAL   = 'https://gingerturtle.lemonsqueezy.com/checkout/buy/1581401';
export const CHECKOUT_LIFETIME = 'https://gingerturtle.lemonsqueezy.com/checkout/buy/1581410';

// ── LemonSqueezy response shapes ────────────────────────────────────────────

interface LsMeta {
  store_id: number;
  product_id: number;
  variant_id: number;
  customer_name: string;
  customer_email: string;
}

interface LsActivateResponse {
  activated: boolean;
  error: string | null;
  instance: { id: string; name: string };
  license_key: { status: string };
  meta: LsMeta;
}

interface LsValidateResponse {
  valid: boolean;
  error: string | null;
  instance: { id: string; name: string } | null;
  license_key: { status: string };
  meta: LsMeta;
}

// ── LicenceManager ───────────────────────────────────────────────────────────

export class LicenceManager {
  private _isActivated = false;
  private _onLicenceChangedCallbacks: Array<() => void> = [];

  constructor(
    private readonly _context: vscode.ExtensionContext,
    private readonly _output: vscode.OutputChannel
  ) {
    this._checkStoredKey();
  }

  public isPro(): boolean {
    return this._isActivated;
  }

  public onLicenceChanged(callback: () => void): void {
    this._onLicenceChangedCallbacks.push(callback);
  }

  private _notifyLicenceChanged(): void {
    this._onLicenceChangedCallbacks.forEach(cb => cb());
  }

  /** Called when user runs "Enter Licence Key" command */
  public async promptForKey(): Promise<void> {
    const key = await vscode.window.showInputBox({
      title: 'ResX Editor Pro — Enter Licence Key',
      prompt: 'Enter your LemonSqueezy licence key',
      password: true,
      placeHolder: 'XXXX-XXXX-XXXX-XXXX',
      validateInput: v => v.length < 10 ? 'Key appears too short' : undefined,
    });

    if (!key) { return; }

    const result = await this._activateKey(key);
    if (result.ok) {
      await this._context.secrets.store(LICENCE_KEY_SECRET, key);
      await this._context.secrets.store(INSTANCE_ID_SECRET, result.instanceId);
      this._isActivated = true;
      this._notifyLicenceChanged();
      vscode.window.showInformationMessage(
        'ResX Editor Pro activated! All Pro features are now unlocked.'
      );
      this._output.appendLine('Pro licence activated.');
    } else {
      vscode.window.showErrorMessage(`Licence validation failed: ${result.error}`);
    }
  }

  /** Re-validate stored key on every extension startup */
  private async _checkStoredKey(): Promise<void> {
    try {
      const key        = await this._context.secrets.get(LICENCE_KEY_SECRET);
      const instanceId = await this._context.secrets.get(INSTANCE_ID_SECRET);
      if (!key) { return; }

      const result = await this._validateStoredKey(key, instanceId ?? '');
      if (result.ok) {
        this._isActivated = true;
        this._notifyLicenceChanged();
        this._output.appendLine('Pro licence validated from stored key.');
      } else {
        this._output.appendLine(`Stored licence invalid: ${result.error}`);
      }
    } catch (err) {
      this._output.appendLine(`Licence check error: ${String(err)}`);
    }
  }

  /** Activate a new key — creates an instance on LemonSqueezy */
  private async _activateKey(
    key: string
  ): Promise<{ ok: true; instanceId: string } | { ok: false; error: string }> {
    try {
      const resp = await fetch(LEMONSQUEEZY_ACTIVATE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          license_key: key,
          instance_name: vscode.env.machineId,
        }),
      });

      if (!resp.ok) {
        if (resp.status === 400 || resp.status === 422 || resp.status === 404) {
          return { ok: false, error: 'Invalid licence key. Please check your key and try again.' };
        }
        return { ok: false, error: `Server error (HTTP ${resp.status})` };
      }

      const data = await resp.json() as LsActivateResponse;

      if (!data.activated) {
        return { ok: false, error: data.error ?? 'Activation failed' };
      }

      if (!KNOWN_VARIANT_IDS.has(data.meta?.variant_id)) {
        return { ok: false, error: 'This key is not valid for ResX Editor Pro.' };
      }

      return { ok: true, instanceId: data.instance.id };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { ok: false, error: `Network error: ${message}` };
    }
  }

  /** Validate a stored key + instance on startup */
  private async _validateStoredKey(
    key: string,
    instanceId: string
  ): Promise<{ ok: true } | { ok: false; error: string }> {
    try {
      const resp = await fetch(LEMONSQUEEZY_VALIDATE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          license_key: key,
          instance_id: instanceId,
        }),
      });

      if (!resp.ok) {
        // Offline grace: treat server errors as temporary, allow if key was stored
        if (resp.status >= 500) {
          this._output.appendLine(`Licence server error (${resp.status}) — using offline grace.`);
          return { ok: true };
        }
        return { ok: false, error: `Server error (HTTP ${resp.status})` };
      }

      const data = await resp.json() as LsValidateResponse;

      if (!data.valid) {
        return { ok: false, error: data.error ?? 'Licence validation failed' };
      }

      if (!KNOWN_VARIANT_IDS.has(data.meta?.variant_id)) {
        return { ok: false, error: 'This key is not valid for ResX Editor Pro.' };
      }

      return { ok: true };
    } catch (_err) {
      // Network unavailable — offline grace: stored key already exists, allow
      this._output.appendLine('Network unavailable — using offline grace period.');
      return { ok: true };
    }
  }
}
