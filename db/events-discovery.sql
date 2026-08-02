-- Broad third-party event discovery.
--
-- Adds an external register/details `url` to every event, and widens `source`
-- from the fixed enum to text so aggregator providers (e.g. the Real-Time
-- Events Search / Google Events feed) can be ingested alongside Luma/Eventbrite.
-- Run once in the Supabase SQL editor. Safe to re-run.

alter table events add column if not exists url text;
alter table events alter column source type text using source::text;
