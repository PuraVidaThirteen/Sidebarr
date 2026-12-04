-- Real guest count from the source platform (e.g. Luma), independent of
-- Sidebarr RSVPs. Lets the "X attending" headline be accurate before any
-- Sidebarr user has RSVP'd. The people lists stay Sidebarr-only.
alter table public.events add column if not exists source_attendee_count integer;
