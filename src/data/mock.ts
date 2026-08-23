import type { Connection, NetworkEvent, Person, User } from './types';

const avatar = (n: number) => `https://i.pravatar.cc/320?img=${n}`;
const hoursFromNow = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();

export const INTEREST_POOL = [
  'AI / ML',
  'Fintech',
  'Design',
  'Founders',
  'Product',
  'Growth',
  'Web3',
  'Climate',
  'Healthtech',
  'Marketing',
  'Engineering',
  'Investing',
  'Sales',
  'Community',
];

/** Why someone is networking right now — shown as badges on Discover. */
export const NETWORKING_GOALS = [
  'Hiring',
  'New role',
  'Co-founder',
  'Investors',
  'Investing',
  'Customers',
  'Partnerships',
  'Mentorship',
  'Advisors',
  'Learning',
];

export const CURRENT_USER: User = {
  id: 'me',
  name: 'Alex Rivera',
  headline: 'Founder & Product Lead',
  email: 'alex@networkapp.io',
  avatar: avatar(12),
  provider: 'email',
  company: 'Studio North',
  location: 'San Francisco, CA',
  interests: ['Founders', 'Product', 'AI / ML', 'Design'],
  networkingFor: ['Co-founder', 'Investors', 'Hiring'],
};

export const PEOPLE: Person[] = [
  {
    id: 'p1',
    name: 'Maya Chen',
    headline: 'Seed investor · ex-Product @ Stripe',
    company: 'Ridgeline Ventures',
    location: 'San Francisco, CA',
    avatar: avatar(5),
    matchScore: 96,
    matchReason: 'Both focused on early-stage AI products',
    interests: ['Investing', 'AI / ML', 'Fintech', 'Founders'],
    mutualConnections: 8,
    openTo: ['Investing', 'Advisors'],
  },
  {
    id: 'p2',
    name: 'Daniel Okafor',
    headline: 'Founder @ Loopwork · building async teams',
    company: 'Loopwork',
    location: 'Remote',
    avatar: avatar(13),
    matchScore: 91,
    matchReason: 'Fellow founder in the productivity space',
    interests: ['Founders', 'Product', 'Growth'],
    mutualConnections: 5,
    openTo: ['Co-founder', 'Investors'],
  },
  {
    id: 'p3',
    name: 'Priya Nair',
    headline: 'Design leader · scaling design systems',
    company: 'Northwind',
    location: 'New York, NY',
    avatar: avatar(9),
    matchScore: 88,
    matchReason: 'Shares your interest in Design & Product',
    interests: ['Design', 'Product', 'Community'],
    mutualConnections: 12,
    openTo: ['Mentorship', 'Partnerships'],
  },
  {
    id: 'p4',
    name: 'Marcus Bell',
    headline: 'GTM & partnerships · fintech',
    company: 'Cadence',
    location: 'Austin, TX',
    avatar: avatar(3),
    matchScore: 84,
    matchReason: 'Strong overlap in Fintech & Growth',
    interests: ['Sales', 'Fintech', 'Growth'],
    mutualConnections: 3,
    openTo: ['Partnerships', 'Customers'],
  },
  {
    id: 'p5',
    name: 'Sofia Almeida',
    headline: 'ML engineer · LLM infrastructure',
    company: 'Vector Labs',
    location: 'Lisbon, PT',
    avatar: avatar(16),
    matchScore: 82,
    matchReason: 'Deep in AI / ML like you',
    interests: ['AI / ML', 'Engineering', 'Founders'],
    mutualConnections: 2,
    openTo: ['New role', 'Learning'],
  },
  {
    id: 'p6',
    name: 'Jordan Wells',
    headline: 'Community builder · runs 3 founder circles',
    company: 'Assembly',
    location: 'San Francisco, CA',
    avatar: avatar(11),
    matchScore: 79,
    matchReason: 'Connector with mutual founder friends',
    interests: ['Community', 'Founders', 'Marketing'],
    mutualConnections: 21,
    openTo: ['Investors', 'Partnerships'],
  },
];

export const EVENTS: NetworkEvent[] = [
  {
    id: 'e1',
    title: 'Founders & Funders Mixer',
    host: 'Ridgeline Ventures',
    source: 'luma',
    cover:
      'https://images.unsplash.com/photo-1511795409834-ef04bbd61622?auto=format&fit=crop&w=1200&q=80',
    startsAt: hoursFromNow(-20),
    venue: 'The Pearl',
    city: 'San Francisco',
    format: 'In person',
    price: 'Free',
    attendeeCount: 128,
    attendeeAvatars: [avatar(5), avatar(13), avatar(9), avatar(3)],
    tags: ['Founders', 'Investing'],
    goingFriends: 6,
  },
  {
    id: 'e2',
    title: 'AI Product Builders — Demo Night',
    host: 'Vector Labs',
    source: 'eventbrite',
    cover:
      'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1200&q=80',
    startsAt: hoursFromNow(8),
    venue: 'Innovation Hub',
    city: 'San Francisco',
    format: 'Hybrid',
    price: '$15',
    attendeeCount: 342,
    attendeeAvatars: [avatar(16), avatar(11), avatar(12), avatar(5)],
    tags: ['AI / ML', 'Product'],
    goingFriends: 11,
  },
  {
    id: 'e3',
    title: 'Design Leaders Roundtable',
    host: 'Northwind',
    source: 'luma',
    cover:
      'https://images.unsplash.com/photo-1531058020387-3be344556be6?auto=format&fit=crop&w=1200&q=80',
    startsAt: hoursFromNow(30),
    venue: 'Virtual',
    city: 'Online',
    format: 'Virtual',
    price: 'Free',
    attendeeCount: 76,
    attendeeAvatars: [avatar(9), avatar(3), avatar(13)],
    tags: ['Design', 'Community'],
    goingFriends: 2,
  },
  {
    id: 'e4',
    title: 'Fintech Growth Breakfast',
    host: 'Cadence',
    source: 'network',
    cover:
      'https://images.unsplash.com/photo-1556761175-5973dc0f32e7?auto=format&fit=crop&w=1200&q=80',
    startsAt: hoursFromNow(24 * 5),
    venue: 'Cadence HQ',
    city: 'Austin',
    format: 'In person',
    price: '$25',
    attendeeCount: 54,
    attendeeAvatars: [avatar(3), avatar(11), avatar(16)],
    tags: ['Fintech', 'Growth'],
    goingFriends: 4,
  },
  {
    id: 'e5',
    title: 'Women in Product mixer',
    host: 'City meetup',
    source: 'discovery',
    cover:
      'https://images.unsplash.com/photo-1515187029135-18ee286d815b?auto=format&fit=crop&w=1200&q=80',
    startsAt: hoursFromNow(24 * 10),
    venue: 'The Assembly',
    city: 'San Francisco',
    format: 'In person',
    price: 'See details',
    attendeeCount: 89,
    attendeeAvatars: [avatar(7), avatar(14), avatar(2)],
    tags: ['Networking'],
    goingFriends: 3,
    url: 'https://example.com/event',
  },
];

export const CONNECTIONS: Connection[] = [
  {
    id: 'c1',
    person: PEOPLE[2],
    status: 'connected',
    context: 'Met at Design Leaders Roundtable',
    lastActivity: 'Shared a portfolio review 2d ago',
  },
  {
    id: 'c2',
    person: PEOPLE[5],
    status: 'connected',
    context: 'Introduced by Maya Chen',
    lastActivity: 'Coffee scheduled for Fri',
  },
  {
    id: 'c3',
    person: PEOPLE[0],
    status: 'incoming',
    context: 'Wants to connect after your demo',
    lastActivity: 'Requested 3h ago',
  },
  {
    id: 'c4',
    person: PEOPLE[3],
    status: 'pending',
    context: 'You requested an intro',
    lastActivity: 'Sent yesterday',
  },
];

export function personById(id: string): Person | undefined {
  if (id === CURRENT_USER.id) return undefined;
  return PEOPLE.find((p) => p.id === id);
}

export function eventById(id: string): NetworkEvent | undefined {
  return EVENTS.find((e) => e.id === id);
}
