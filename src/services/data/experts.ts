import { PEOPLE } from '@/data/mock';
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
 * In-memory, same as the feed mock: the board works with no backend, and a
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

function person(id: string) {
  const found = PEOPLE.find((p) => p.id === id);
  if (!found) throw new Error(`Missing seed person ${id}`);
  return found;
}

function ago(hours: number): string {
  return new Date(Date.now() - hours * 3_600_000).toISOString();
}

function seed(): void {
  if (store.problems.length) return;
  const maya = person('p1');
  const daniel = person('p2');
  const priya = person('p3');
  const marcus = person('p4');
  const sofia = person('p5');
  const jordan = person('p6');

  const claim = (
    id: string,
    who: typeof maya,
    subject: string,
    text: string,
  ): ExpertClaim => ({
    id,
    userId: who.id,
    name: who.name,
    headline: who.headline,
    avatar: who.avatar,
    subject,
    claim: text,
    status: 'admitted',
    createdAt: ago(200),
  });

  store.claims.push(
    claim('claim-maya', maya, 'AI / ML', 'I spent four years on product at Stripe and now back early AI companies.'),
    claim('claim-sofia', sofia, 'AI / ML', 'I build LLM infrastructure. Retrieval and evals are the work I do every week.'),
    claim('claim-daniel', daniel, 'Founders', 'I am a founder. I have had the cofounder conversation, and I have watched it fail.'),
    claim('claim-jordan', jordan, 'Founders', 'I run three founder circles and sit in on the first working session.'),
  );

  const problem = (
    id: string,
    subject: string,
    title: string,
    statement: string,
    author: typeof maya,
    hours: number,
  ): ExpertProblem => ({
    id,
    subject,
    title,
    statement,
    authorId: author.id,
    authorName: author.name,
    createdAt: ago(hours),
  });

  store.problems.push(
    problem(
      'pr-vendor',
      'AI / ML',
      'How do I pick an LLM vendor without a research team?',
      'We are a 6-person support product. Two vendors look the same in a demo. I need a way to choose that will still hold up in three months.',
      daniel,
      6,
    ),
    problem(
      'pr-rag',
      'AI / ML',
      'Retrieval works in the demo and falls apart on customer docs.',
      'Our pilot set is clean. The first real customer uploaded scanned PDFs and the answers got vague. Where do we start?',
      priya,
      30,
    ),
    problem(
      'pr-tune',
      'AI / ML',
      'Should we fine-tune, or stay on prompts?',
      'A design partner wants our voice in the model. Fine-tuning is what they asked for. I am not sure we have the data or the people.',
      marcus,
      54,
    ),
    problem(
      'pr-cofounder',
      'Founders',
      'What should I actually decide in a cofounder conversation?',
      'I am meeting a technical cofounder next week. I keep preparing a pitch. I think I am supposed to leave with a decision, and I do not know which one.',
      jordan,
      10,
    ),
    problem(
      'pr-onboarding',
      'Product',
      'Onboarding asks for too much before the first win.',
      'We collect role, company, and three goals before someone sees a person they might meet. Drop-off is ugly. What should the first screen actually do?',
      sofia,
      18,
    ),
  );

  const reply = (
    id: string,
    problemId: string,
    who: typeof maya,
    body: string,
    hours: number,
  ): ExpertReply => ({
    id,
    problemId,
    expertId: who.id,
    name: who.name,
    headline: who.headline,
    avatar: who.avatar,
    body,
    createdAt: ago(hours),
  });

  store.replies.push(
    reply(
      're-vendor-maya',
      'pr-vendor',
      maya,
      'Judge the failure you cannot afford, not the demo. For support, that is a wrong answer said with confidence. Run both vendors on 30 real tickets, scored by someone who answers those tickets today, and ask what happens when the model changes under you. The contract term matters more than the benchmark.',
      5,
    ),
    reply(
      're-vendor-sofia',
      'pr-vendor',
      sofia,
      'Start with retrieval, not the model. If your docs are not split the way customers actually ask, every vendor will look mediocre. Freeze one model, fix the corpus, then swap. You will know in a week whether the vendor was the problem.',
      4,
    ),
    reply(
      're-rag-sofia',
      'pr-rag',
      sofia,
      'Treat the upload as the product. Split scanned pages into sections a person would cite, drop the headers and footers, and show the source next to the answer. If you cannot point at a paragraph, do not answer.',
      26,
    ),
    reply(
      're-tune-maya',
      'pr-tune',
      maya,
      'Stay on prompts until you have a few hundred examples of the voice you actually want, written by you. Fine-tuning on a thin set locks in the wrong tone. A short style note in the prompt will beat a model you cannot explain.',
      40,
    ),
    reply(
      're-cofounder-daniel',
      'pr-cofounder',
      daniel,
      'Leave with a scope, not a marriage. Agree on a six-week build, who owns the customer, and what "this is not working" looks like. Equity before you have shipped together is how the conversation goes abstract.',
      8,
    ),
    reply(
      're-cofounder-jordan',
      'pr-cofounder',
      jordan,
      'Decide the work, not the relationship. The pairs that last leave the first meeting with a shared customer and a date they will show each other something real. The pairs that stall leave with a shared doc about equity.',
      7,
    ),
  );
}

seed();

function admittedIn(subject: string): ExpertClaim[] {
  return store.claims.filter((c) => c.status === 'admitted' && sharesFocus([c.subject], [subject]));
}

function repliesIn(subject: string): ExpertReply[] {
  const ids = new Set(store.problems.filter((p) => sharesFocus([p.subject], [subject])).map((p) => p.id));
  return store.replies.filter((r) => ids.has(r.problemId));
}

export function snapshotFor(subject: string): SubjectSnapshot {
  seed();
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
  seed();
  const labels = new Set<string>();
  store.problems.forEach((p) => labels.add(p.subject));
  store.claims.forEach((c) => labels.add(c.subject));
  return [...labels]
    .map((subject) => snapshotFor(subject))
    .sort((a, b) => Number(b.open) - Number(a.open) || b.answerCount - a.answerCount || a.subject.localeCompare(b.subject));
}

export async function listProblems(subject: string, memberIds: string[] = []): Promise<ExpertProblem[]> {
  seed();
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
  seed();
  return store.replies
    .filter((r) => r.problemId === problemId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function getExpertProblem(id: string): Promise<ExpertProblem | null> {
  seed();
  return store.problems.find((p) => p.id === id) ?? null;
}

export async function getMyClaim(userId: string, subject: string): Promise<ExpertClaim | null> {
  seed();
  return store.claims.find((c) => c.userId === userId && sharesFocus([c.subject], [subject])) ?? null;
}

export async function listMyBookings(askerId: string): Promise<ExpertBooking[]> {
  seed();
  return store.bookings.filter((b) => b.askerId === askerId);
}

export async function createProblem(input: {
  subject: string;
  title: string;
  statement: string;
  author: Pick<User, 'id' | 'name'>;
}): Promise<ExpertProblem> {
  seed();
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
  seed();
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
  seed();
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
  seed();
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
