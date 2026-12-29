export const DIRECTION_KEYS = ["north", "south", "east", "west", "upstream", "downstream"];
export const DIRECTION_WORD_MAX = 80;
export const DIRECTION_GLOSS = {
  north: "north",
  south: "south",
  east: "east",
  west: "west",
  upstream: "upstream",
  downstream: "downstream",
};

const ORD_NAME = "ORD RIVER";
const DOWNSTREAM_OBJECTID = 1240;
const UPSTREAM_OBJECTID = 955;
const LAKE_NORTH_LAT = -16.05;
const LAKE_SOUTH_LAT = -16.7;

export function emptyDirections() {
  return {
    north: "",
    south: "",
    east: "",
    west: "",
    upstream: "",
    downstream: "",
  };
}

export function normaliseDirectionWord(value) {
  return String(value ?? "").trim();
}

export function normaliseDirections(input) {
  const source = input && typeof input === "object" ? input : {};
  const directions = emptyDirections();
  for (const key of DIRECTION_KEYS) {
    directions[key] = normaliseDirectionWord(source[key]);
  }
  return directions;
}

export function assertDirections(input) {
  const directions = normaliseDirections(input);
  for (const key of DIRECTION_KEYS) {
    if (directions[key].length > DIRECTION_WORD_MAX) {
      throw new Error(`Each direction word must be ${DIRECTION_WORD_MAX} characters or fewer.`);
    }
  }
  return directions;
}

export function bearingDegrees(fromLngLat, toLngLat) {
  const lng1 = (fromLngLat[0] * Math.PI) / 180;
  const lat1 = (fromLngLat[1] * Math.PI) / 180;
  const lng2 = (toLngLat[0] * Math.PI) / 180;
  const lat2 = (toLngLat[1] * Math.PI) / 180;
  const deltaLng = lng2 - lng1;
  const y = Math.sin(deltaLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(deltaLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function lineCoordinates(feature) {
  const geometry = feature?.geometry;
  if (!geometry) {
    return [];
  }
  if (geometry.type === "LineString") {
    return geometry.coordinates || [];
  }
  if (geometry.type === "MultiLineString") {
    return (geometry.coordinates || []).flat();
  }
  return [];
}

function isOrdRiver(feature) {
  return String(feature?.properties?.Name || "").trim().toUpperCase() === ORD_NAME;
}

function estimateLength(coords) {
  let total = 0;
  for (let i = 1; i < coords.length; i += 1) {
    total += Math.hypot(coords[i][0] - coords[i - 1][0], coords[i][1] - coords[i - 1][1]);
  }
  return total;
}

function midpoint(coords) {
  return coords[Math.floor(coords.length / 2)];
}

function orderedDownstream(coords) {
  const start = coords[0];
  const end = coords[coords.length - 1];
  return start[1] <= end[1] ? coords : [...coords].reverse();
}

function localDownstreamBearing(coords) {
  const ordered = orderedDownstream(coords);
  const index = Math.floor(ordered.length / 2);
  const from = ordered[Math.max(0, index - 1)];
  const to = ordered[Math.min(ordered.length - 1, index + 1)];
  if (from === to) {
    return bearingDegrees(ordered[0], ordered[ordered.length - 1]);
  }
  return bearingDegrees(from, to);
}

function placementFromFeature(feature, kind) {
  const coords = lineCoordinates(feature);
  if (coords.length < 2) {
    return null;
  }
  const mid = midpoint(coords);
  const downstreamBearing = localDownstreamBearing(coords);
  return {
    kind,
    objectId: feature.properties?.OBJECTID ?? null,
    lat: mid[1],
    lng: mid[0],
    bearing: kind === "downstream" ? downstreamBearing : (downstreamBearing + 180) % 360,
  };
}

function longestOrdFeature(features, predicate) {
  let best = null;
  let bestLength = -1;
  for (const feature of features) {
    const coords = lineCoordinates(feature);
    if (coords.length < 2 || !predicate(midpoint(coords))) {
      continue;
    }
    const length = estimateLength(coords);
    if (length > bestLength) {
      best = feature;
      bestLength = length;
    }
  }
  return best;
}

export function findOrdArrowPlacements(rivers) {
  const features = (rivers?.features || []).filter(isOrdRiver);
  const byId = new Map(
    features.map((feature) => [Number(feature.properties?.OBJECTID), feature])
  );
  const downstreamFeature =
    byId.get(DOWNSTREAM_OBJECTID) ||
    longestOrdFeature(features, (mid) => mid[1] > LAKE_NORTH_LAT);
  const upstreamFeature =
    byId.get(UPSTREAM_OBJECTID) ||
    longestOrdFeature(features, (mid) => mid[1] < LAKE_SOUTH_LAT);

  return {
    downstream: downstreamFeature ? placementFromFeature(downstreamFeature, "downstream") : null,
    upstream: upstreamFeature ? placementFromFeature(upstreamFeature, "upstream") : null,
  };
}

export function renderCompass(container, directions) {
  if (!container) {
    return;
  }
  const words = normaliseDirections(directions);
  container.replaceChildren();
  container.setAttribute("aria-label", "Compass directions");

  const layout = [
    ["north", "compass-north"],
    ["west", "compass-west"],
    ["east", "compass-east"],
    ["south", "compass-south"],
  ];

  for (const [key, className] of layout) {
    const arm = document.createElement("div");
    arm.className = `compass-arm ${className}`;

    const arrow = document.createElement("span");
    arrow.className = "direction-arrow";
    arrow.setAttribute("aria-hidden", "true");

    const word = document.createElement("span");
    word.className = "direction-word";
    word.textContent = words[key];
    word.hidden = !words[key];

    const gloss = document.createElement("span");
    gloss.className = "direction-gloss";
    gloss.textContent = DIRECTION_GLOSS[key];

    arm.append(arrow, word, gloss);
    container.append(arm);
  }
}
