/** Plus court chemin (Dijkstra) sur le réseau routier, parcouru dans les deux sens. */
export interface Edge {
  fromCityId: number;
  toCityId: number;
  distanceKm: number;
  durationHours: number;
}

export interface Step<E extends Edge> {
  edge: E;
  reversed: boolean;
}

export function shortestPath<E extends Edge>(edges: E[], from: number, to: number): Step<E>[] | null {
  if (from === to) return [];
  const graph = new Map<number, (Step<E> & { next: number })[]>();
  const link = (a: number, step: Step<E> & { next: number }) => graph.set(a, [...(graph.get(a) ?? []), step]);
  for (const edge of edges) {
    link(edge.fromCityId, { edge, reversed: false, next: edge.toCityId });
    link(edge.toCityId, { edge, reversed: true, next: edge.fromCityId });
  }

  const best = new Map<number, number>([[from, 0]]);
  const previous = new Map<number, { node: number; step: Step<E> }>();
  const queue = new Set<number>([from]);

  while (queue.size) {
    const node = [...queue].reduce((a, b) => (best.get(a)! <= best.get(b)! ? a : b));
    queue.delete(node);
    if (node === to) break;
    for (const { next, edge, reversed } of graph.get(node) ?? []) {
      const distance = best.get(node)! + edge.distanceKm;
      if (distance < (best.get(next) ?? Infinity)) {
        best.set(next, distance);
        previous.set(next, { node, step: { edge, reversed } });
        queue.add(next);
      }
    }
  }

  if (!previous.has(to)) return null;
  const path: Step<E>[] = [];
  for (let node = to; node !== from; node = previous.get(node)!.node) path.unshift(previous.get(node)!.step);
  return path;
}
