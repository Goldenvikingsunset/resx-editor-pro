import type { ResxEntry, Result } from '../editor/types';

const DEEPL_API_URL = 'https://api-free.deepl.com/v2/translate';
const GOOGLE_API_URL = 'https://translation.googleapis.com/language/translate/v2';

export type TranslationProvider = 'deepl' | 'google';

export interface TranslationRequest {
  texts: string[];
  targetLang: string;   // e.g. 'FR', 'DE', 'ES'
  sourceLang?: string;  // e.g. 'EN' — optional, auto-detect if omitted
  apiKey: string;
  provider: TranslationProvider;
}

export interface TranslationResult {
  key: string;
  original: string;
  translated: string;
}

/** Translate a batch of resx entries using DeepL or Google Translate.
 *  User provides their own API key — stored in VS Code SecretStorage, never sent to our servers.
 */
export async function translateEntries(
  entries: ResxEntry[],
  targetLang: string,
  apiKey: string,
  provider: TranslationProvider
): Promise<Result<TranslationResult[]>> {
  if (entries.length === 0) {
    return { ok: true, value: [] };
  }

  const texts = entries.map(e => e.value);

  const translatedTexts = provider === 'deepl'
    ? await translateWithDeepL(texts, targetLang, apiKey)
    : await translateWithGoogle(texts, targetLang, apiKey);

  if (!translatedTexts.ok) { return translatedTexts; }

  const results: TranslationResult[] = entries.map((entry, i) => ({
    key: entry.key,
    original: entry.value,
    translated: translatedTexts.value[i] ?? entry.value,
  }));

  return { ok: true, value: results };
}

async function translateWithDeepL(
  texts: string[],
  targetLang: string,
  apiKey: string
): Promise<Result<string[]>> {
  try {
    // DeepL supports max 50 texts per request
    const batches = chunk(texts, 50);
    const allTranslations: string[] = [];

    for (const batch of batches) {
      const body = new URLSearchParams();
      batch.forEach(t => body.append('text', t));
      body.append('target_lang', targetLang.toUpperCase());

      const resp = await fetch(DEEPL_API_URL, {
        method: 'POST',
        headers: {
          'Authorization': `DeepL-Auth-Key ${apiKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      });

      if (!resp.ok) {
        const err = await resp.text();
        return { ok: false, error: `DeepL error ${resp.status}: ${err}` };
      }

      const data = await resp.json() as { translations: Array<{ text: string }> };
      allTranslations.push(...data.translations.map(t => t.text));
    }

    return { ok: true, value: allTranslations };
  } catch (err) {
    return { ok: false, error: `DeepL request failed: ${String(err)}` };
  }
}

async function translateWithGoogle(
  texts: string[],
  targetLang: string,
  apiKey: string
): Promise<Result<string[]>> {
  try {
    const resp = await fetch(`${GOOGLE_API_URL}?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        q: texts,
        target: targetLang.toLowerCase(),
        format: 'text',
      }),
    });

    if (!resp.ok) {
      const err = await resp.text();
      return { ok: false, error: `Google Translate error ${resp.status}: ${err}` };
    }

    const data = await resp.json() as {
      data: { translations: Array<{ translatedText: string }> };
    };
    return {
      ok: true,
      value: data.data.translations.map(t => t.translatedText),
    };
  } catch (err) {
    return { ok: false, error: `Google Translate request failed: ${String(err)}` };
  }
}

function chunk<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}
