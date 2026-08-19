/**
 * A lightweight in-memory property graph of the viewer's network.
 *
 * WHY THIS AND NOT NEO4J: the social graph is small per-viewer (your
 * connections + a few suggestions) and the queries the feed algorithms need are
 * 1–2 hop — shared attributes and common neighbours. Postgres already models
 * the canonical graph relationally (profiles = nodes, `connections` = edges; see
 * db/schema.sql), so a dedicated graph engine earns its keep only if deep
 * multi-hop traversal at scale becomes the core experience. Here we build the
 * client-side view of that graph with plain adjacency `Map`s: zero dependencies,
 * O(1) neighbour lookups, and a shape that maps 1:1 onto the SQL edges so the
 * same traversals can be pushed down to the DB later.
 *
 * Nodes are people. Edges are "affinity" links weighted by how much two people
 * share (interests, company, city). The viewer is a node too, so the same
 * traversal that finds an author's neighbours also measures how close they are
 * to you.
 */

export type GraphPerson = {
  id: string;
  interests?: string[];
  company?: string | null;
  location?: string | null;
  /** Seed mutual-connection count from the backend, if known. */
  mutualConnections?: number;
  /** Whether the viewer is directly connected to this person. */
  connected?: boolean;
};

const lc = (s: string) => s.trim().toLowerCase();
const city = (loc?: string | null) => (loc ?? '').split(',')[0].trim().toLowerCase();

function interestOverlap(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0;
  const set = new Set(a.map(lc));
  return b.reduce((n, x) => (set.has(lc(x)) ? n + 1 : n), 0);
}

/** Weight of the affinity edge between two people (0 == no edge). */
function affinityWeight(a: GraphPerson, b: GraphPerson): number {
  const interests = interestOverlap(a.interests ?? [], b.interests ?? []);
  const sameCompany = !!a.company && !!b.company && lc(a.company) === lc(b.company);
  const sameCity = !!city(a.location) && city(a.location) === city(b.location);
  return interests + (sameCompany ? 1 : 0) + (sameCity ? 1 : 0);
}

export class NetworkGraph {
  private nodes = new Map<string, GraphPerson>();
  /** adjacency: id → (neighbourId → edge weight). */
  private adj = new Map<string, Map<string, number>>();

  addPerson(p: GraphPerson): void {
    this.nodes.set(p.id, p);
    if (!this.adj.has(p.id)) this.adj.set(p.id, new Map());
  }

  private link(a: string, b: string, weight: number): void {
    if (a === b || weight <= 0) return;
    this.adj.get(a)?.set(b, weight);
    this.adj.get(b)?.set(a, weight);
  }

  /** Connect every pair that shares something. O(n²) over a small per-user set. */
  private computeEdges(): void {
    const people = [...this.nodes.values()];
    for (let i = 0; i < people.length; i += 1) {
      for (let j = i + 1; j < people.length; j += 1) {
        this.link(people[i].id, people[j].id, affinityWeight(people[i], people[j]));
      }
    }
  }

  neighbors(id: string): Map<string, number> {
    return this.adj.get(id) ?? new Map();
  }

  /** People both `a` and `b` are linked to — the graph-derived "mutuals". */
  commonNeighbors(a: string, b: string): number {
    const na = this.neighbors(a);
    const nb = this.neighbors(b);
    const [small, large] = na.size <= nb.size ? [na, nb] : [nb, na];
    let count = 0;
    for (const id of small.keys()) if (large.has(id) && id !== a && id !== b) count += 1;
    return count;
  }

  getPerson(id: string): GraphPerson | undefined {
    return this.nodes.get(id);
  }

  /**
   * Build the viewer's graph from their network. The viewer is added as a node
   * so authors' distance-to-you is just a neighbour lookup.
   */
  static build(viewer: GraphPerson, network: GraphPerson[]): NetworkGraph {
    const g = new NetworkGraph();
    g.addPerson(viewer);
    network.forEach((p) => g.addPerson(p));
    g.computeEdges();
    return g;
  }
}
