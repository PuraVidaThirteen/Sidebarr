import type { DiscoveryDocument } from 'expo-auth-session';

/** GitHub OAuth endpoints (authorization code + PKCE; token exchange is server-side). */
export const githubDiscovery: DiscoveryDocument = {
  authorizationEndpoint: 'https://github.com/login/oauth/authorize',
  tokenEndpoint: 'https://github.com/login/oauth/access_token',
  revocationEndpoint: 'https://github.com/settings/connections/applications',
};

/** LinkedIn OpenID Connect endpoints. */
export const linkedinDiscovery: DiscoveryDocument = {
  authorizationEndpoint: 'https://www.linkedin.com/oauth/v2/authorization',
  tokenEndpoint: 'https://www.linkedin.com/oauth/v2/accessToken',
};
