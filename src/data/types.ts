import type { ReactionKey } from './reactions';

export type { ReactionKey } from './reactions';

export type AuthProviderId = 'google' | 'linkedin' | 'github' | 'apple' | 'email';

export type NotifPrefs = {
  connection_requests: boolean;
  messages: boolean;
  events: boolean;
};

/** One chapter of work. `endYear` null means the role is current. */
export type ExperienceEntry = {
  id: string;
  role: string;
  organization: string;
  startYear: number;
  endYear: number | null;
  summary: string;
};

export type User = {
  id: string;
  name: string;
  headline: string;
  email: string;
  avatar?: string | null;
  provider: AuthProviderId;
  company?: string;
  location?: string;
  interests: string[];
  /** Subjects this person can be asked about. Same catalog as interests. */
  expertise?: string[];
  /** A short work history, newest first. At most four. */
  experience?: ExperienceEntry[];
  /** Public LinkedIn profile, when they added one. */
  linkedinUrl?: string | null;
  /** What the user is networking for (goal tags) — shown as badges. Backed by
   * the `open_to` profile column, same signal as Person.openTo. */
  networkingFor?: string[];
  /** Whether the profile appears in others' Discover feed. Defaults true. */
  discoverable?: boolean;
  notifPrefs?: NotifPrefs;
  /** Miles from `location`. In-person events farther away are hidden. Default 30. */
  eventRadius?: number;
  /** Set when setup is finished. Null until a new account completes onboarding. */
  onboardedAt?: string | null;
  /** True only for a brand-new account that still needs setup. Returning accounts are false. */
  setupRequired?: boolean;
};

export const DEFAULT_NOTIF_PREFS: NotifPrefs = {
  connection_requests: true,
  messages: true,
  events: true,
};

export type Person = {
  id: string;
  name: string;
  headline: string;
  company: string;
  location: string;
  avatar: string;
  /** 0–100 how well their goals align with yours. */
  matchScore: number;
  /** Short reason the match engine surfaced them. */
  matchReason: string;
  interests: string[];
  expertise?: string[];
  experience?: ExperienceEntry[];
  linkedinUrl?: string | null;
  mutualConnections: number;
  openTo: string[];
};

export type EventSource = 'luma' | 'eventbrite' | 'network' | 'discovery';
export type EventFormat = 'In person' | 'Virtual' | 'Hybrid';

/** A Luma calendar or Eventbrite org a member has connected for ingest. */
export type EventCalendar = {
  id: string;
  source: 'luma' | 'eventbrite';
  label: string;
  handle: string;
};

export type NetworkEvent = {
  id: string;
  title: string;
  host: string;
  /** The host's own write-up, when the source sent one. */
  description?: string;
  source: EventSource;
  cover: string;
  /** ISO date. */
  startsAt: string;
  venue: string;
  city: string;
  format: EventFormat;
  price: string;
  attendeeCount: number;
  /** Real guest count from the source platform (e.g. Luma), when known. */
  sourceAttendeeCount?: number;
  attendeeAvatars: string[];
  tags: string[];
  goingFriends: number;
  /** True when the current viewer has RSVP'd / is going. */
  attending?: boolean;
  /** External register / details link (discovery + Luma/Eventbrite events). */
  url?: string;
  /** Venue pin, when the source sent one. Luma does. */
  latitude?: number;
  longitude?: number;
};

/**
 * Relevance map (the Networking tab).
 *
 * A constellation is a cluster of the user's network grouped by one shared,
 * standardized attribute. Membership is NOT mutually exclusive — a person can
 * appear in several constellations (e.g. "AI / ML" and "San Francisco").
 */
export type ConstellationKind = 'interest' | 'company' | 'location' | 'role';

export type Constellation = {
  id: string;
  label: string;
  kind: ConstellationKind;
  /** Person ids in this cluster, most-relevant first. */
  memberIds: string[];
  /** 0–100 aggregate relevance of the cluster's members to the viewer. */
  relevance: number;
};

export type RelevanceAxisKey = 'interests' | 'mutuals' | 'proximity' | 'activity' | 'opportunity';

/**
 * One spoke of the person relevance radar. `status: 'soon'` axes are real
 * product signals we don't compute yet — they render as clearly-labeled
 * placeholders rather than fabricated numbers.
 */
export type RelevanceAxis = {
  key: RelevanceAxisKey;
  label: string;
  /** 0–1 for live axes; 0 for 'soon' placeholders. */
  value: number;
  status: 'live' | 'soon';
};

export type RelevanceScore = {
  /** 0–100 weighted over the live axes only. */
  overall: number;
  axes: RelevanceAxis[];
};

/**
 * A gathering assembled from a natural-language ask: who, when, where, and
 * a shortlist of people. Private by default — it lives as a Sidebarr event
 * plus a group thread, not a public listing.
 */
export type GatheringIntent = {
  ask: string;
  title: string;
  vibe: string;
  startsAt: string | null;
  whenLabel: string;
  venue: string;
  city: string;
  format: EventFormat;
  size: number;
  interests: string[];
  openTo: string[];
  roles: string[];
};

export type GatheringDraft = GatheringIntent & {
  guests: Person[];
  alternates: Person[];
};

/** A multi-person group chat (e.g. "let's all go to this event"). */
export type GroupThread = {
  id: string;
  title: string;
  eventId?: string | null;
  members: Person[];
  createdBy: string;
};

export type GroupMessage = {
  id: string;
  threadId: string;
  senderId: string;
  body: string;
  createdAt: string;
  mine: boolean;
};

/** A Reddit-style text post in the Feed. */
export type FeedAuthor = { id: string; name: string; avatar?: string | null };

export type FeedPost = {
  id: string;
  title: string;
  body: string;
  author: FeedAuthor;
  createdAt: string;
  /** Total reaction count (feeds the popularity ranking signal). */
  upvotes: number;
  comments: number;
  /** Whether the viewer has liked (👍). Kept for callers that still key off it. */
  voted: boolean;
  /** Counts per reaction emoji. */
  reactions: Record<ReactionKey, number>;
  /** Reaction keys the viewer has on this post. */
  myReactions: ReactionKey[];
  /** Whether the viewer authored it. */
  mine: boolean;
};

export type FeedComment = {
  id: string;
  postId: string;
  body: string;
  author: FeedAuthor;
  createdAt: string;
  mine: boolean;
};

/** An in-app notification (e.g. someone commented on your post). */
export type AppNotification = {
  id: string;
  type: 'feed_comment';
  actor: FeedAuthor;
  postId?: string | null;
  preview: string;
  read: boolean;
  createdAt: string;
};

export type ConnectionStatus = 'connected' | 'pending' | 'incoming';

export type Connection = {
  id: string;
  person: Person;
  status: ConnectionStatus;
  /** Where you two met / how you connected. */
  context: string;
  lastActivity: string;
};

/** Admitted per subject (an interest or role), never as a global badge. */
export type ExpertClaimStatus = 'pending' | 'admitted';

export type ExpertClaim = {
  id: string;
  userId: string;
  name: string;
  headline: string;
  avatar?: string | null;
  subject: string;
  /** Short "I have done this" statement. */
  claim: string;
  status: ExpertClaimStatus;
  createdAt: string;
};

/** A specific problem inside one subject constellation. */
export type ExpertProblem = {
  id: string;
  subject: string;
  title: string;
  statement: string;
  authorId: string;
  authorName: string;
  createdAt: string;
};

/** One diagnosis from an admitted expert. One reply per expert per problem. */
export type ExpertReply = {
  id: string;
  problemId: string;
  expertId: string;
  name: string;
  headline: string;
  avatar?: string | null;
  body: string;
  createdAt: string;
};

/** A booked working session. The answer stays free; this is the paid step. */
export type ExpertBooking = {
  id: string;
  problemId: string;
  replyId: string;
  expertId: string;
  expertName: string;
  askerId: string;
  createdAt: string;
};
