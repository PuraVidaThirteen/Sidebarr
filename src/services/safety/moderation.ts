import { supabase } from '@/services/supabase/client';

export type ReportTarget = 'profile' | 'message' | 'post' | 'problem';

export const REPORT_REASONS = [
  'Child safety',
  'Spam',
  'Harassment',
  'Hate or threats',
  'Sexual content',
  'Something else',
] as const;

async function myId(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}

/** People the signed-in member has blocked. Empty when there is no account. */
export async function blockedUserIds(): Promise<Set<string>> {
  const me = await myId();
  if (!supabase || !me) return new Set();
  const { data, error } = await supabase.from('blocks').select('blocked_id').eq('blocker_id', me);
  if (error || !data) return new Set();
  return new Set(data.map((row) => String(row.blocked_id)));
}

export async function reportContent(input: {
  userId: string;
  targetType: ReportTarget;
  targetId: string;
  reason: string;
}): Promise<void> {
  const me = await myId();
  if (!supabase || !me) throw new Error('Sign in to report.');
  const { error } = await supabase.from('content_reports').insert({
    reporter_id: me,
    target_user_id: input.userId,
    target_type: input.targetType,
    target_id: input.targetId,
    reason: input.reason,
  });
  if (error) throw new Error(error.message);
}

export async function blockUser(userId: string): Promise<void> {
  const me = await myId();
  if (!supabase || !me) throw new Error('Sign in to block someone.');
  if (userId === me) throw new Error('You cannot block yourself.');
  const { error } = await supabase.from('blocks').insert({ blocker_id: me, blocked_id: userId });
  if (error && !/duplicate|unique/i.test(error.message)) throw new Error(error.message);
}

export async function deleteMyAccount(): Promise<void> {
  if (!supabase) return;
  const { data, error } = await supabase.functions.invoke('delete-account', { body: {} });
  const message = (data as { error?: string } | null)?.error;
  if (error || message) throw new Error(message || 'Could not delete the account.');
}
