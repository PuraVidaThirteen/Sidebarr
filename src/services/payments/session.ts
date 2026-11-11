import * as WebBrowser from 'expo-web-browser';

import { supabase } from '@/services/supabase/client';

type CreateBody = {
  action: 'create';
  replyId: string;
  problemId: string;
  expertId: string;
  expertName: string;
};

/**
 * Charge the asker $75 on Stripe Checkout. Apple Pay and Google Pay appear
 * there when the Stripe account has those wallets enabled. The session is
 * booked only after Stripe says the payment succeeded.
 */
export async function payForSession(input: Omit<CreateBody, 'action'>): Promise<void> {
  if (!supabase) {
    throw new Error('Payments need the Sidebarr server before a card can be charged.');
  }

  const created = await supabase.functions.invoke('book-session', {
    body: { action: 'create', ...input } satisfies CreateBody,
  });
  const url = (created.data as { url?: string; error?: string } | null)?.url;
  const createError = (created.data as { error?: string } | null)?.error;
  if (created.error || !url) {
    throw new Error(createError || 'Could not start payment.');
  }

  const result = await WebBrowser.openAuthSessionAsync(url, 'gather://stripe-return');
  if (result.type !== 'success' || !result.url || result.url.includes('canceled=1')) {
    throw new Error('Payment canceled.');
  }
  const sessionId = result.url.match(/[?&]session_id=([^&]+)/)?.[1];
  if (!sessionId) throw new Error('Payment canceled.');

  const confirmed = await supabase.functions.invoke('book-session', {
    body: { action: 'confirm', sessionId: decodeURIComponent(sessionId) },
  });
  const paid = (confirmed.data as { paid?: boolean; error?: string } | null)?.paid;
  const confirmError = (confirmed.data as { error?: string } | null)?.error;
  if (confirmed.error || !paid) {
    throw new Error(confirmError || 'Payment did not complete.');
  }
}
