import { useEffect } from 'react';

import { registerOAuthPrompt } from '@/services/auth/oauth-prompt';

/**
 * Web has no native WebView. Send the provider page to the browser itself.
 * The phone keeps the in-app sheet in oauth-webview.tsx.
 */
export function OAuthWebViewHost() {
  useEffect(() => {
    registerOAuthPrompt((url) => {
      window.location.assign(url);
      return new Promise(() => {});
    });
    return () => registerOAuthPrompt(null);
  }, []);

  return null;
}
