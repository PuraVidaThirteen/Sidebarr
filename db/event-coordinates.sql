-- Venue pins for distance filtering. Luma sends place_coordinate; city names alone
-- treat every event in "San Francisco" as zero miles away. Safe to re-run.

alter table events add column if not exists latitude double precision;
alter table events add column if not exists longitude double precision;
