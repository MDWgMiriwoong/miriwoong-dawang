import { distanceKm } from "./map-game.js";

export const ORD_RIVER_NAME = "ORD RIVER";
export const RIVER_RADIUS_KM = 3;
export const RIVER_PLACE_SPACING_KM = 5;
export const MIN_ALONG_RIVER_KM = 1;

const ENDPOINT_SNAP_KM = 0.03;
const COMPONENT_JOIN_KM = 0.25;

function toRad(value) {
  return (value * Math.PI) / 180;
}

function haversineKm(a, b) {
  return distanceKm({ lat: a[1], lng: a[0] }, { lat: b[1], lng: b[0] });
}

function lineStrings(feature) {
  const geometry = feature?.geometry;
  if (!geometry) {
    return [];
  }
  if (geometry.type === "LineString") {
    return geometry.coordinates?.length >= 2 ? [geometry.coordinates] : [];
  }
  if (geometry.type === "MultiLineString") {
    return (geometry.coordinates || []).filter((line) => line?.length >= 2);
  }
  return [];
}

export function isOrdRiverFeature(feature) {
  return String(feature?.properties?.Name || "").trim().toUpperCase() === ORD_RIVER_NAME;
}

function pointToSegment(lng, lat, start, end) {
  const lat0 = toRad(lat);
  const kx = 111.32 * Math.cos(lat0);
  const ky = 110.57;
  const px = lng * kx;
  const py = lat * ky;
  const ax = start[0] * kx;
  const ay = start[1] * ky;
  const bx = end[0] * kx;
  const by = end[1] * ky;
  const dx = bx - ax;
  const dy = by - ay;
  const length2 = dx * dx + dy * dy;
  let t = length2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / length2;
  t = Math.max(0, Math.min(1, t));
  const snapLng = (ax + t * dx) / kx;
  const snapLat = (ay + t * dy) / ky;
  return {
    t,
    snapLng,
    snapLat,
    riverKm: Math.hypot(px - (ax + t * dx), py - (ay + t * dy)),
  };
}

function nearestOnLines(lng, lat, lines) {
  let best = { riverKm: Infinity, snapLng: lng, snapLat: lat, lineIndex: -1, coordIndex: -1, t: 0 };
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex];
    for (let i = 1; i < line.length; i += 1) {
      const hit = pointToSegment(lng, lat, line[i - 1], line[i]);
      if (hit.riverKm < best.riverKm) {
        best = { ...hit, lineIndex, coordIndex: i };
      }
    }
  }
  return best;
}

function collectOrdLines(rivers) {
  const lines = [];
  for (const feature of rivers?.features || []) {
    if (!isOrdRiverFeature(feature)) {
      continue;
    }
    for (const coords of lineStrings(feature)) {
      lines.push(coords);
    }
  }
  return lines;
}

function nodeIndex(nodes, point) {
  for (let i = 0; i < nodes.length; i += 1) {
    if (haversineKm(nodes[i], point) <= ENDPOINT_SNAP_KM) {
      return i;
    }
  }
  nodes.push(point);
  return nodes.length - 1;
}

function addEdge(adj, from, to, edge) {
  if (!adj[from]) {
    adj[from] = [];
  }
  adj[from].push({ to, ...edge });
}

function buildGraph(lines) {
  const nodes = [];
  const adj = [];
  const segments = [];

  for (const coords of lines) {
    const start = nodeIndex(nodes, coords[0]);
    const end = nodeIndex(nodes, coords[coords.length - 1]);
    if (start === end) {
      continue;
    }
    let length = 0;
    for (let i = 1; i < coords.length; i += 1) {
      length += haversineKm(coords[i - 1], coords[i]);
    }
    const index = segments.length;
    segments.push({ coords, start, end, length });
    addEdge(adj, start, end, { segment: index, reverse: false, length });
    addEdge(adj, end, start, { segment: index, reverse: true, length });
  }

  return { nodes, adj, segments };
}

function joinNearbyComponents(graph) {
  const { nodes, adj } = graph;
  const dangling = [];
  for (let i = 0; i < nodes.length; i += 1) {
    if ((adj[i] || []).length === 1) {
      dangling.push(i);
    }
  }

  for (let i = 0; i < dangling.length; i += 1) {
    for (let j = i + 1; j < dangling.length; j += 1) {
      const from = dangling[i];
      const to = dangling[j];
      const length = haversineKm(nodes[from], nodes[to]);
      if (length > ENDPOINT_SNAP_KM && length <= COMPONENT_JOIN_KM) {
        addEdge(adj, from, to, { segment: -1, reverse: false, length, join: [nodes[from], nodes[to]] });
        addEdge(adj, to, from, { segment: -1, reverse: true, length, join: [nodes[to], nodes[from]] });
      }
    }
  }
}

function danglingNodes(graph) {
  const nodes = [];
  for (let i = 0; i < graph.nodes.length; i += 1) {
    if ((graph.adj[i] || []).length === 1) {
      nodes.push(i);
    }
  }
  return nodes;
}

function shortestPath(graph, start, goal) {
  const dist = Array(graph.nodes.length).fill(Infinity);
  const prev = Array(graph.nodes.length).fill(null);
  const used = new Set();
  dist[start] = 0;

  while (used.size < graph.nodes.length) {
    let current = -1;
    let best = Infinity;
    for (let i = 0; i < graph.nodes.length; i += 1) {
      if (!used.has(i) && dist[i] < best) {
        best = dist[i];
        current = i;
      }
    }
    if (current === -1 || current === goal) {
      break;
    }
    used.add(current);
    for (const edge of graph.adj[current] || []) {
      const next = dist[current] + edge.length;
      if (next < dist[edge.to]) {
        dist[edge.to] = next;
        prev[edge.to] = { from: current, edge };
      }
    }
  }

  if (!Number.isFinite(dist[goal])) {
    return null;
  }

  const steps = [];
  for (let node = goal; node !== start; ) {
    const step = prev[node];
    if (!step) {
      return null;
    }
    steps.push(step);
    node = step.from;
  }
  steps.reverse();
  return steps;
}

function coordsForStep(graph, step) {
  if (step.edge.segment === -1) {
    return step.edge.join;
  }
  const coords = graph.segments[step.edge.segment].coords;
  return step.edge.reverse ? [...coords].reverse() : coords;
}

function pathFromSteps(graph, start, steps) {
  const points = [{ lng: graph.nodes[start][0], lat: graph.nodes[start][1], km: 0 }];
  let km = 0;
  for (const step of steps) {
    const coords = coordsForStep(graph, step);
    for (let i = 1; i < coords.length; i += 1) {
      km += haversineKm(coords[i - 1], coords[i]);
      points.push({ lng: coords[i][0], lat: coords[i][1], km });
    }
  }
  return { points, lengthKm: km, lines: graph.segments.map((segment) => segment.coords) };
}

export function buildOrdRiverPath(rivers) {
  const lines = collectOrdLines(rivers);
  if (!lines.length) {
    return null;
  }

  const graph = buildGraph(lines);
  joinNearbyComponents(graph);
  const ends = danglingNodes(graph);
  if (ends.length < 2) {
    return null;
  }

  ends.sort((a, b) => graph.nodes[b][1] - graph.nodes[a][1]);
  const downstream = ends[0];
  const upstream = ends[ends.length - 1];
  const steps = shortestPath(graph, downstream, upstream);
  if (!steps?.length) {
    return null;
  }

  const path = pathFromSteps(graph, downstream, steps);
  path.lines = lines;
  return path;
}

export function locateOnOrdRiver(path, lng, lat) {
  if (!path?.points?.length || !Number.isFinite(lng) || !Number.isFinite(lat)) {
    return null;
  }

  const riverHit = nearestOnLines(lng, lat, path.lines || []);
  let best = { riverKm: Infinity, alongKm: 0, snapLng: lng, snapLat: lat };
  for (let i = 1; i < path.points.length; i += 1) {
    const start = [path.points[i - 1].lng, path.points[i - 1].lat];
    const end = [path.points[i].lng, path.points[i].lat];
    const hit = pointToSegment(lng, lat, start, end);
    if (hit.riverKm < best.riverKm) {
      best = {
        riverKm: hit.riverKm,
        alongKm: path.points[i - 1].km + hit.t * (path.points[i].km - path.points[i - 1].km),
        snapLng: hit.snapLng,
        snapLat: hit.snapLat,
      };
    }
  }

  if (!Number.isFinite(best.riverKm)) {
    return null;
  }

  return {
    ...best,
    riverKm: Number.isFinite(riverHit.riverKm) ? riverHit.riverKm : best.riverKm,
  };
}

export function riverPlaces(places, path, { radiusKm = RIVER_RADIUS_KM } = {}) {
  const located = [];
  for (const place of places || []) {
    const lng = Number(place?.lng);
    const lat = Number(place?.lat);
    if (!place?.placeId || !place?.placeName || !Number.isFinite(lng) || !Number.isFinite(lat)) {
      continue;
    }
    const hit = locateOnOrdRiver(path, lng, lat);
    if (!hit || hit.riverKm > radiusKm) {
      continue;
    }
    located.push({
      ...place,
      riverKm: hit.riverKm,
      alongKm: hit.alongKm,
    });
  }
  return located;
}

export function spacedRiverPlaces(places, { minKm = RIVER_PLACE_SPACING_KM } = {}) {
  const sorted = [...(places || [])].sort((a, b) => {
    if (a.riverKm !== b.riverKm) {
      return a.riverKm - b.riverKm;
    }
    return String(a.placeId).localeCompare(String(b.placeId));
  });
  const kept = [];
  for (const place of sorted) {
    if (kept.every((other) => distanceKm(place, other) >= minKm)) {
      kept.push(place);
    }
  }
  return kept;
}
