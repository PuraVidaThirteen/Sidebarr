# Sidebarr and the move to IRL

_Last updated: Dec 4, 2026_

## The shift, in one line

As feeds fill with AI content, real-life connection becomes the scarce, premium,
trustworthy thing. The more people live online, the more a real room is worth.
IRL and AI are a hedge on each other, not a fight.

## Evidence (2026)

- **Eventbrite "Reset to Real" study:** 79% of 18–35s plan to attend more events;
  74% say in-person matters more than digital; 49% want gatherings that feel less
  curated; 58% prefer low-pressure socializing; 89% want events tied to their
  local community.
- **Networking market:** ~$66B today, projected ~$201B by 2030 (Mordor). People
  rating networking "somewhat effective" rose 36% → 60% in a year (Bizzabo).
- **Value is the conversation:** 57% of attendees say their best conversations
  happen outside the formal program (Excel London / Keith Prowse).
- **Platforms are exploding:** Luma (3x this year, default for tech/founder
  events), Partiful (400% YoY, Gen Z), Posh ($37M Series B, "Netflix feed" of
  events your social graph is attending). ~$750M in "anti-AI" / experiences
  capital deployed in one recent quarter.

## What it means for Sidebarr

The wind is at our back. The real risk is being treated as a thinner Luma.

- **Our edge is the relationship layer, not the listing.** Luma owns hosting and
  discovery. The scarce value is "access to the right people, trusted, nearby."
  That is matching, "why you match," and the cross-event graph — the part Luma
  does not own.
- **Lead with "who to meet here," per event.** Content is commoditized by AI;
  the room is not. Make attendee-matching the headline, not event browsing.
- **Hyperlocal over broad.** 89% want neighborhood-scale events. Our radius/city
  work matters more than scraping more cities.
- **Keep it low-pressure.** Soft connect, user-initiated invites, swipe-to-skip.
  That is on-trend and already our instinct.

### Risks to watch

- Depending on Luma/Eventbrite ingestion makes us a feature on their graph. The
  defensible asset is the relationship graph + LinkedIn import they do not own.
- Luma already captures LinkedIn at RSVP; they could build "who to meet." We win
  only if we do it better and across events.
- IRL raises the bar on trust. Real, LinkedIn-backed profiles are an asset; empty
  or fake profiles would kill it.

## Feature: attendee intelligence (two sets)

Turn each event page into a reason to show up. For the people going, Sidebarr
shows **two sets of intelligence**, side by side:

1. **Who to reconnect with** — attendees the viewer is already connected with.
   The IRL win is the warm re-touch: "you know these people and they're in the
   room, go say hi." Relationships decay without maintenance; an event is the
   cheapest excuse to revive one.
2. **The new discover** — attendees the viewer has not met, ranked exactly like
   the Discover feed (interests, mutuals, proximity, openness) with a one-line
   "why" and a soft connect. This is "meet someone new, here, with a reason."

Both sets are drawn from the event's real attendee list, so they only show
people who will actually be in the room. Skipped people (`discover_passes`) and
existing requests stay out of the new-discover set, consistent with Discover.

### Where it fits today

- Event page: `src/app/event/[id].tsx`. Add a section above **About this event**
  (which renders only when `event.description` exists).
- Attendees already load with the event: `EVENT_SELECT` in
  `src/services/data/events.ts` pulls `event_attendees(profile_id, profiles(...))`.
  We currently use only avatars + count (the `attendeeCard`).
- Matching already exists: `rankPeople(viewer, people)` in
  `src/services/matching/index.ts`, with explainable reasons from
  `heuristic.ts` (`reasonFor`: shared interests, mutuals, same city, open-to).
- The person route exists: `/person/[id]`. Connect flow exists via the
  `ConnectIntroModal` used on Discover.

### Data

`event_attendees` (schema.sql) already maps `event_id → profile_id`. No new table
needed for v1. A new read:

```sql
-- Attendees of an event who are discoverable, excluding the viewer and anyone
-- the viewer already connected with or skipped. Ranked client-side.
select p.id, p.name, p.headline, p.company, p.location, p.avatar_url,
       p.interests, p.open_to
from event_attendees a
join profiles p on p.id = a.profile_id
where a.event_id = $1
  and p.id <> $2
  and coalesce(p.discoverable, true) = true;
```

Exclude connections and `discover_passes` the same way `getCandidates()` does,
then rank with `rankPeople(viewer, attendees)` and take the top 3–5.

### Service

`getEventPeople(eventId)` in `src/services/data/event-people.ts` returns
`{ reconnect: Person[]; discover: Person[] }`:

1. Fetch attendee profiles (query above), map to `Person` with `rowToPerson`
   (exported from `people.ts`).
2. Read `connections` and `discover_passes` (same reads as `getCandidates()`).
3. Partition: accepted connections → **reconnect**; attendees with no edge, not
   skipped, and onboarded → **discover**. Anyone with a pending/incoming request
   stays out of discover.
4. Mock fallback: reconnect from accepted `CONNECTIONS`, discover from `PEOPLE`
   minus those.

The screen ranks the discover set with `rankPeople(user, discover)` so the
"why" line and order are the viewer's, matching Discover.

### UI

An `EventPeople` card on the event page, under the attendee count:

- **Reconnect with** — rows for people you already know who are going. Row →
  `/person/[id]`. A "Connected" badge makes the warm-touch obvious.
- **Meet someone new** — ranked rows with the match reason and a **Connect**
  button that opens the existing `ConnectIntroModal`. Becomes "Requested" after
  send.
- Empty state when attendees are sparse: "RSVP to see who you should meet" — RSVP
  is the unlock, which also drives `setGoing` adoption.

### Before / during / after

The research says value spans the whole arc. Phase it:

1. **v1 (before):** the list on the event page, pre-event.
2. **v2 (nudge):** when the viewer RSVPs (`setGoing`), surface "3 people you
   should meet are going."
3. **v3 (after):** a day-after prompt: "You were at X — connect with the people
   you met," pulling from co-attendance.

### Why this is defensible

Luma shows _that_ people are going. Sidebarr shows _who you should meet and why_,
across every event you attend, backed by real profiles. That is the relationship
layer, and it compounds with each event and import.

## One-line positioning

Not a thinner Luma. The app that tells you **who to meet, why, and nearby** —
real people, real trust — and lets the big platforms keep the ticketing.
