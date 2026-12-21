import type { AuthProviderId, User } from '@/data/types';

/** Normalized identity returned by a provider before we build a Sidebarr User. */
export type ProviderProfile = {
  provider: AuthProviderId;
  name?: string;
  email?: string;
  avatar?: string | null;
  /** Opaque provider subject id, when available. */
  subjectId?: string;
};

/** Raised when the user backs out of the system auth sheet. */
export class AuthCancelled extends Error {
  constructor() {
    super('Sign-in was cancelled');
    this.name = 'AuthCancelled';
  }
}

/** Build a first-class Sidebarr User from a freshly signed-in provider profile. */
export function userFromProfile(profile: ProviderProfile): User {
  return {
    id: profile.subjectId ?? profile.email ?? `user_${profile.provider}`,
    name: profile.name?.trim() || 'New member',
    headline: 'New to Sidebarr',
    email: profile.email ?? '',
    avatar: profile.avatar ?? null,
    provider: profile.provider,
    interests: [],
  };
}
