import { BRAND_NAME, BRAND_SITE_URL } from '@/lib/config/brand';

export const OPENROUTER_DEFAULT_MODELS = [
    'google/gemini-3.5-flash-lite',
    'google/gemini-3.8-flash',
    'google/gemini-2.5-flash-lite',
    'openai/gpt-4o-mini',
] as const;

export interface OpenRouterCallResult {
    ok: boolean;
    content?: string;
    modelUsed?: string;
    error?: string;
}

/**
 * Appelle OpenRouter Chat Completions avec bascule automatique (fallback)
 * sur plusieurs modèles actifs Vision/PDF/Texte en cas d'indisponibilité ou dépréciation.
 */
export async function callOpenRouterChat(params: {
    apiKey: string;
    messages: any[];
    models?: readonly string[];
    referer?: string;
    title?: string;
}): Promise<OpenRouterCallResult> {
    const models = params.models && params.models.length > 0 ? params.models : OPENROUTER_DEFAULT_MODELS;
    let lastError = "Erreur de l'API OpenRouter";

    for (const model of models) {
        try {
            const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${params.apiKey}`,
                    'Content-Type': 'application/json',
                    'HTTP-Referer': params.referer || BRAND_SITE_URL,
                    'X-Title': params.title || BRAND_NAME,
                    'X-OpenRouter-App-Visibility': 'hidden',
                },
                body: JSON.stringify({
                    model,
                    messages: params.messages,
                }),
            });

            if (!response.ok) {
                const errText = await response.text();
                let errMsg = `HTTP ${response.status}`;
                try {
                    const parsedErr = JSON.parse(errText);
                    if (parsedErr?.error?.message) errMsg = parsedErr.error.message;
                } catch {
                    // ignore non-json error body
                }
                console.error(`OpenRouter model ${model} failed (${response.status}):`, errMsg);
                lastError = errMsg;
                // Si erreur d'authentification / crédits (401 / 402), inutile de boucler sur les autres modèles
                if (response.status === 401 || response.status === 402) {
                    return { ok: false, error: errMsg };
                }
                continue;
            }

            const jsonRes = await response.json();
            if (jsonRes?.error) {
                const errMsg = jsonRes.error.message || "Problème d'allocation ou crédit OpenRouter";
                console.error(`OpenRouter model ${model} payload error:`, errMsg);
                lastError = errMsg;
                if (jsonRes.error.code === 401 || jsonRes.error.code === 402) {
                    return { ok: false, error: errMsg };
                }
                continue;
            }

            const content = jsonRes?.choices?.[0]?.message?.content;
            if (typeof content === 'string' && content.trim().length > 0) {
                return { ok: true, content, modelUsed: model };
            }

            lastError = 'Réponse vide du modèle IA.';
        } catch (err: any) {
            console.error(`OpenRouter network/runtime error on ${model}:`, err?.message || 'unknown');
            lastError = err?.message || 'Erreur réseau OpenRouter';
        }
    }

    return { ok: false, error: lastError };
}
