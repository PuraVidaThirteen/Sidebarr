import * as Crypto from 'expo-crypto';

/**
 * supabase-js PKCE needs `crypto.subtle`. React Native doesn't ship it, so
 * GoTrue falls back to `plain` and the authorize request can error-redirect
 * to the dashboard Site URL (default http://localhost:3000).
 */
export function polyfillWebCrypto() {
  const g = globalThis as typeof globalThis & { crypto?: Crypto };
  if (typeof g.crypto?.subtle?.digest === 'function') return;

  const subtle = {
    digest: (algorithm: AlgorithmIdentifier, data: BufferSource) => {
      const name = typeof algorithm === 'string' ? algorithm : algorithm.name;
      const alg =
        name.toUpperCase().replace('-', '') === 'SHA512'
          ? Crypto.CryptoDigestAlgorithm.SHA512
          : Crypto.CryptoDigestAlgorithm.SHA256;
      const bytes =
        data instanceof ArrayBuffer
          ? new Uint8Array(data)
          : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      return Crypto.digest(alg, bytes);
    },
  };

  const next = {
    getRandomValues: Crypto.getRandomValues.bind(Crypto) as unknown as Crypto['getRandomValues'],
    randomUUID: Crypto.randomUUID.bind(Crypto) as Crypto['randomUUID'],
    subtle: subtle as SubtleCrypto,
  };

  if (!g.crypto) {
    Object.defineProperty(g, 'crypto', { value: next, configurable: true });
    return;
  }
  if (!g.crypto.getRandomValues) g.crypto.getRandomValues = next.getRandomValues;
  if (!g.crypto.randomUUID) g.crypto.randomUUID = next.randomUUID;
  if (!g.crypto.subtle) {
    Object.defineProperty(g.crypto, 'subtle', { value: subtle, configurable: true });
  }
}
