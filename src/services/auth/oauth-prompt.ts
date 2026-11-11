export type OAuthPromptResult = { type: 'success'; url: string } | { type: 'cancel' };

type Prompt = (authUrl: string) => Promise<OAuthPromptResult>;

let prompt: Prompt | null = null;

export function registerOAuthPrompt(next: Prompt | null) {
  prompt = next;
}

export function promptOAuth(authUrl: string): Promise<OAuthPromptResult> {
  if (!prompt) {
    return Promise.resolve({ type: 'cancel' });
  }
  return prompt(authUrl);
}

/** True when this navigation is the app callback (including the localhost fallback). */
export function isOAuthCallbackUrl(url: string) {
  if (!url) return false;
  const lower = url.toLowerCase();
  if (lower.includes('accounts.google.com')) return false;
  if (lower.includes('github.com')) return false;
  if (lower.includes('linkedin.com')) return false;
  // Let GoTrue finish exchanging the provider code.
  if (lower.includes('/auth/v1/authorize')) return false;
  if (lower.includes('/auth/v1/callback')) return false;

  if (lower.startsWith('gather:') || lower.startsWith('exp:') || lower.startsWith('exps:')) return true;
  try {
    const parsed = new URL(url);
    if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') return true;
    if (parsed.searchParams.has('code') || parsed.hash.includes('code=')) return true;
  } catch {
    if (/[?&#]code=/.test(url)) return true;
  }
  return false;
}
