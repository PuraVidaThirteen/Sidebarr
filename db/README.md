# Sidebarr — database

`schema.sql` is the portable data model: **PostgreSQL + pgvector**, runnable on
Supabase, Google Cloud SQL, or AWS RDS/Aurora without changes.

## Design in one paragraph

The social graph is modeled **relationally** — people are rows in `profiles`,
connections are edges in `connections`. That's the graph "done right" without
running a graph-DB engine: 1–2 hop questions (mutual connections,
friend-of-friend) are cheap SQL, and the edge data is trivially portable to a
graph DB later *if* deep multi-hop traversal ever becomes the core experience.
AI matching runs on **pgvector**: profiles are embedded to vectors, candidates
come from nearest-neighbour search (`match_candidates`), and graph signals
(`mutual_connection_count`) + hard filters re-rank them before an LLM agent
explains the match. One store, cheap, and the right tool for each job.

## Apply it

```bash
# Supabase: paste into the SQL editor, or
psql "$DATABASE_URL" -f db/schema.sql
```

Then enable Row-Level Security (see the commented block at the bottom of
`schema.sql`) so the app can query the DB directly and safely — no custom CRUD
server code.

## When to graduate to a real graph DB

Only when deep traversal at scale is the differentiator (e.g. "shortest
warm-intro path 4–5 hops out", whole-graph community detection) *and* recursive
SQL has become the bottleneck. Until then, Postgres wins on cost and simplicity.
Migration is a straight load of the `connections` edges.
