import { CURRENT_USER } from '@/data/mock';
import type { AuthProviderId, User } from '@/data/types';

// Small delay so the mocked round-trip shows a spinner like the real thing.
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Fallback used when a provider isn't configured yet. Signs in as the demo user
 * so the whole app stays explorable on the emulators/web without credentials.
 */
export async function mockSignIn(provider: AuthProviderId, overrides?: Partial<User>): Promise<User> {
  await wait(700);
  return { ...CURRENT_USER, provider, ...overrides };
}
