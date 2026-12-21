-- Sidebarr — seed data (mirrors src/data/mock.ts)
--
-- Loads the demo people, events, attendees, and connections as real rows so the
-- app has content to read while login is still mocked. Idempotent: safe to
-- re-run. Fixed UUIDs keep relationships stable across runs.

-- Alex is the demo "current user"; the other six are discoverable people.
insert into profiles (id, name, headline, company, location, avatar_url, email, provider, interests, open_to) values
  ('00000000-0000-0000-0000-0000000000a0', 'Alex Rivera',   'Founder & Product Lead',                    'Studio North',       'San Francisco, CA', 'https://i.pravatar.cc/320?img=12', 'alex@networkapp.io', 'email', array['Founders','Product','AI / ML','Design'], array['Co-founder','Hiring']),
  ('00000000-0000-0000-0000-0000000000a1', 'Maya Chen',     'Seed investor · ex-Product @ Stripe',       'Ridgeline Ventures', 'San Francisco, CA', 'https://i.pravatar.cc/320?img=5',  null, null, array['Investing','AI / ML','Fintech','Founders'], array['Investing','Advisors']),
  ('00000000-0000-0000-0000-0000000000a2', 'Daniel Okafor', 'Founder @ Loopwork · building async teams',  'Loopwork',           'Remote',            'https://i.pravatar.cc/320?img=13', null, null, array['Founders','Product','Growth'], array['Co-founder','Investors']),
  ('00000000-0000-0000-0000-0000000000a3', 'Priya Nair',    'Design leader · scaling design systems',    'Northwind',          'New York, NY',      'https://i.pravatar.cc/320?img=9',  null, null, array['Design','Product','Community'], array['Mentorship','Partnerships']),
  ('00000000-0000-0000-0000-0000000000a4', 'Marcus Bell',   'GTM & partnerships · fintech',              'Cadence',            'Austin, TX',        'https://i.pravatar.cc/320?img=3',  null, null, array['Sales','Fintech','Growth'], array['Partnerships','Customers']),
  ('00000000-0000-0000-0000-0000000000a5', 'Sofia Almeida', 'ML engineer · LLM infrastructure',          'Vector Labs',        'Lisbon, PT',        'https://i.pravatar.cc/320?img=16', null, null, array['AI / ML','Engineering','Founders'], array['New role','Learning']),
  ('00000000-0000-0000-0000-0000000000a6', 'Jordan Wells',  'Community builder · runs 3 founder circles', 'Assembly',           'San Francisco, CA', 'https://i.pravatar.cc/320?img=11', null, null, array['Community','Founders','Marketing'], array['Investors','Partnerships'])
on conflict (id) do nothing;

insert into events (id, source, title, host, cover_url, starts_at, venue, city, format, price, tags) values
  ('00000000-0000-0000-0000-0000000000b1', 'luma',       'Founders & Funders Mixer',        'Ridgeline Ventures', 'https://images.unsplash.com/photo-1511795409834-ef04bbd61622?auto=format&fit=crop&w=1200&q=80', '2026-07-29 18:30:00+00', 'The Pearl',       'San Francisco', 'In person', 'Free', array['Founders','Investing']),
  ('00000000-0000-0000-0000-0000000000b2', 'eventbrite', 'AI Product Builders — Demo Night', 'Vector Labs',        'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1200&q=80', '2026-08-04 17:00:00+00', 'Innovation Hub',  'San Francisco', 'Hybrid',    '$15',  array['AI / ML','Product']),
  ('00000000-0000-0000-0000-0000000000b3', 'luma',       'Design Leaders Roundtable',       'Northwind',          'https://images.unsplash.com/photo-1531058020387-3be344556be6?auto=format&fit=crop&w=1200&q=80', '2026-08-11 12:00:00+00', 'Virtual',         'Online',        'Virtual',   'Free', array['Design','Community']),
  ('00000000-0000-0000-0000-0000000000b4', 'network',    'Fintech Growth Breakfast',        'Cadence',            'https://images.unsplash.com/photo-1556761175-5973dc0f32e7?auto=format&fit=crop&w=1200&q=80', '2026-08-18 08:30:00+00', 'Cadence HQ',      'Austin',        'In person', '$25',  array['Fintech','Growth'])
on conflict (id) do nothing;

insert into event_attendees (event_id, profile_id) values
  ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a2'),
  ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a3'),
  ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a4'),
  ('00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000a5'),
  ('00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000a6'),
  ('00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000a0'),
  ('00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-0000000000a3'),
  ('00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-0000000000a4'),
  ('00000000-0000-0000-0000-0000000000b4','00000000-0000-0000-0000-0000000000a4'),
  ('00000000-0000-0000-0000-0000000000b4','00000000-0000-0000-0000-0000000000a6')
on conflict do nothing;

-- Connections relative to Alex (accepted, incoming request, and a sent request).
insert into connections (requester_id, addressee_id, status, context) values
  ('00000000-0000-0000-0000-0000000000a0','00000000-0000-0000-0000-0000000000a3','accepted','Met at Design Leaders Roundtable'),
  ('00000000-0000-0000-0000-0000000000a0','00000000-0000-0000-0000-0000000000a5','accepted','Introduced by Maya Chen'),
  ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a0','pending','Wants to connect after your demo'),
  ('00000000-0000-0000-0000-0000000000a0','00000000-0000-0000-0000-0000000000a4','pending','You requested an intro')
on conflict (requester_id, addressee_id) do nothing;
