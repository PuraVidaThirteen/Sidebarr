-- Demo data to make the match radar's "Opportunity fit" and "Recent activity"
-- axes light up for a specific viewer.
--
-- Opportunity fit = overlap/complement between the viewer's `open_to`
-- (networking-for goals) and each person's. Recent activity = message recency.
--
-- Replace :viewer with the signed-in user's profile id (find it with:
--   select id, name from profiles where name ilike '%your name%';)
-- then run this once in the Supabase SQL editor.

\set viewer '0a7056c8-a2c3-4f1d-b4c7-174253d32b59'

-- Give the viewer some goals so opportunity fit has something to match.
update profiles set open_to = array['Investors','Co-founder','Hiring'] where id = :'viewer';

-- Seeded people's goals (overlap / complement the viewer's), current goal pool.
update profiles set open_to = array['Co-founder','Hiring']       where id='00000000-0000-0000-0000-0000000000a0'; -- Alex
update profiles set open_to = array['Investing','Advisors']      where id='00000000-0000-0000-0000-0000000000a1'; -- Maya
update profiles set open_to = array['Co-founder','Investors']    where id='00000000-0000-0000-0000-0000000000a2'; -- Daniel
update profiles set open_to = array['Mentorship','Partnerships'] where id='00000000-0000-0000-0000-0000000000a3'; -- Priya
update profiles set open_to = array['Partnerships','Customers']  where id='00000000-0000-0000-0000-0000000000a4'; -- Marcus
update profiles set open_to = array['New role','Learning']       where id='00000000-0000-0000-0000-0000000000a5'; -- Sofia
update profiles set open_to = array['Investors','Partnerships']  where id='00000000-0000-0000-0000-0000000000a6'; -- Jordan

-- Recent messages so "Recent activity" is non-zero (viewer <-> Maya, <-> Daniel).
delete from messages where sender_id = :'viewer' or recipient_id = :'viewer';
insert into messages (sender_id, recipient_id, body, created_at) values
 (:'viewer','00000000-0000-0000-0000-0000000000a1','Maya — loved your take on early-stage AI. Free to chat this week?', now() - interval '3 hours'),
 ('00000000-0000-0000-0000-0000000000a1',:'viewer','Absolutely — does Thursday work?', now() - interval '2 hours'),
 (:'viewer','00000000-0000-0000-0000-0000000000a2','Daniel — we should compare notes on async teams.', now() - interval '20 hours'),
 ('00000000-0000-0000-0000-0000000000a2',:'viewer','Yes! Building in that space too — lets talk.', now() - interval '19 hours');
