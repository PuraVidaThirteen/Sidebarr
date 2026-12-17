import type { ExpertBooking, ExpertClaim, ExpertProblem, ExpertReply, User } from '@/data/types';
import { sharesFocus } from '@/services/matching/event-focus';
import {
  describeSessionGate,
  profileCoversSubject,
  rankProblems,
} from '@/services/matching/expert-gate';

/**
 * Expert problems, claims, replies, and session bookings.
 *
 * In-memory and empty at launch: nothing here is saved between sessions. A
 * later Supabase store can replace the body of these functions without
 * changing the screens.
 */

export type SubjectSnapshot = {
  subject: string;
  expertCount: number;
  answerCount: number;
  problemCount: number;
  open: boolean;
  remaining: number;
};

type Store = {
  claims: ExpertClaim[];
  problems: ExpertProblem[];
  replies: ExpertReply[];
  bookings: ExpertBooking[];
};

const store: Store = { claims: [], problems: [], replies: [], bookings: [] };
const listeners = new Set<() => void>();
let seq = 0;

function nextId(prefix: string): string {
  seq += 1;
  return `${prefix}-${seq}`;
}

function emit(): void {
  listeners.forEach((fn) => fn());
}

export function onExpertsChanged(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function admittedIn(subject: string): ExpertClaim[] {
  return store.claims.filter((c) => c.status === 'admitted' && sharesFocus([c.subject], [subject]));
}

function repliesIn(subject: string): ExpertReply[] {
  const ids = new Set(store.problems.filter((p) => sharesFocus([p.subject], [subject])).map((p) => p.id));
  return store.replies.filter((r) => ids.has(r.problemId));
}

export function snapshotFor(subject: string): SubjectSnapshot {
  const problems = store.problems.filter((p) => sharesFocus([p.subject], [subject]));
  const experts = admittedIn(subject);
  const answers = repliesIn(subject);
  const gate = describeSessionGate(experts.length, answers.length);
  return {
    subject,
    expertCount: experts.length,
    answerCount: answers.length,
    problemCount: problems.length,
    open: gate.open,
    remaining: gate.remaining,
  };
}

export async function listSubjectSnapshots(): Promise<SubjectSnapshot[]> {
  const labels = new Set<string>();
  store.problems.forEach((p) => labels.add(p.subject));
  store.claims.forEach((c) => labels.add(c.subject));
  return [...labels]
    .map((subject) => snapshotFor(subject))
    .sort((a, b) => Number(b.open) - Number(a.open) || b.answerCount - a.answerCount || a.subject.localeCompare(b.subject));
}

export async function listProblems(subject: string, memberIds: string[] = []): Promise<ExpertProblem[]> {
  const matched = store.problems.filter((p) => sharesFocus([p.subject], [subject]));
  const experts = new Map<string, string[]>();
  for (const reply of store.replies) {
    const list = experts.get(reply.problemId) ?? [];
    list.push(reply.expertId);
    experts.set(reply.problemId, list);
  }
  return rankProblems(matched, memberIds, experts);
}

export async function listReplies(problemId: string): Promise<ExpertReply[]> {
  return store.replies
    .filter((r) => r.problemId === problemId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function getExpertProblem(id: string): Promise<ExpertProblem | null> {
  return store.problems.find((p) => p.id === id) ?? null;
}

export async function getMyClaim(userId: string, subject: string): Promise<ExpertClaim | null> {
  return store.claims.find((c) => c.userId === userId && sharesFocus([c.subject], [subject])) ?? null;
}

export async function listMyBookings(askerId: string): Promise<ExpertBooking[]> {
  return store.bookings.filter((b) => b.askerId === askerId);
}

export async function createProblem(input: {
  subject: string;
  title: string;
  statement: string;
  author: Pick<User, 'id' | 'name'>;
}): Promise<ExpertProblem> {
  const title = input.title.trim();
  const statement = input.statement.trim();
  const subject = input.subject.trim();
  if (!subject) throw new Error('Pick a subject.');
  if (title.length < 8) throw new Error('Give the problem a specific title.');
  if (statement.length < 20) throw new Error('Say what you are actually deciding.');
  const problem: ExpertProblem = {
    id: nextId('pr'),
    subject,
    title,
    statement,
    authorId: input.author.id,
    authorName: input.author.name,
    createdAt: new Date().toISOString(),
  };
  store.problems.unshift(problem);
  emit();
  return problem;
}

export async function applyAsExpert(input: {
  user: Pick<User, 'id' | 'name' | 'headline' | 'avatar' | 'interests'>;
  subject: string;
  claim: string;
}): Promise<ExpertClaim> {
  const subject = input.subject.trim();
  const claim = input.claim.trim();
  if (!subject) throw new Error('Pick a subject.');
  if (claim.length < 20) throw new Error('Say what you have actually done, in a sentence or two.');
  const existing = store.claims.find((c) => c.userId === input.user.id && sharesFocus([c.subject], [subject]));
  if (existing) return existing;

  const covers = profileCoversSubject(input.user, subject);
  const next: ExpertClaim = {
    id: nextId('claim'),
    userId: input.user.id,
    name: input.user.name,
    headline: input.user.headline,
    avatar: input.user.avatar,
    subject,
    claim,
    status: covers ? 'admitted' : 'pending',
    createdAt: new Date().toISOString(),
  };
  store.claims.push(next);
  emit();
  return next;
}

export async function answerProblem(input: {
  problemId: string;
  user: Pick<User, 'id' | 'name' | 'headline' | 'avatar'>;
  body: string;
}): Promise<ExpertReply> {
  const problem = store.problems.find((p) => p.id === input.problemId);
  if (!problem) throw new Error('That problem is gone.');
  const claim = store.claims.find(
    (c) => c.userId === input.user.id && c.status === 'admitted' && sharesFocus([c.subject], [problem.subject]),
  );
  if (!claim) throw new Error('Only an admitted expert in this subject can answer.');
  if (store.replies.some((r) => r.problemId === problem.id && r.expertId === input.user.id)) {
    throw new Error('You already answered this problem.');
  }
  const body = input.body.trim();
  if (body.length < 20) throw new Error('Give a point of view, not a headline.');
  const reply: ExpertReply = {
    id: nextId('re'),
    problemId: problem.id,
    expertId: input.user.id,
    name: input.user.name,
    headline: input.user.headline,
    avatar: input.user.avatar,
    body,
    createdAt: new Date().toISOString(),
  };
  store.replies.push(reply);
  emit();
  return reply;
}

export async function bookSession(input: { replyId: string; askerId: string }): Promise<ExpertBooking> {
  const reply = store.replies.find((r) => r.id === input.replyId);
  if (!reply) throw new Error('That answer is gone.');
  const problem = store.problems.find((p) => p.id === reply.problemId);
  if (!problem) throw new Error('That problem is gone.');
  if (reply.expertId === input.askerId) throw new Error('You cannot book your own answer.');
  const gate = snapshotFor(problem.subject);
  if (!gate.open) throw new Error('Sessions are not open in this subject yet.');
  const existing = store.bookings.find((b) => b.replyId === reply.id && b.askerId === input.askerId);
  if (existing) return existing;
  const booking: ExpertBooking = {
    id: nextId('book'),
    problemId: problem.id,
    replyId: reply.id,
    expertId: reply.expertId,
    expertName: reply.name,
    askerId: input.askerId,
    createdAt: new Date().toISOString(),
  };
  store.bookings.push(booking);
  emit();
  return booking;
}
