import { forceCollide, forceSimulation } from "d3-force";

export const MATCH_TILE_GAP = 8;
export const MATCH_BOARD_PAD = 10;
export const MATCH_MIN_TILE_SIZE = 52;
export const MATCH_MAX_TILE_SIZE = 180;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function rectanglesOverlap(a, b, gap = 0) {
  return !(
    a.x + a.width + gap <= b.x ||
    b.x + b.width + gap <= a.x ||
    a.y + a.height + gap <= b.y ||
    b.y + b.height + gap <= a.y
  );
}

export function matchTileSize(boardWidth, boardHeight, tileCount, { pad = MATCH_BOARD_PAD } = {}) {
  const count = Math.max(1, tileCount);
  const innerWidth = Math.max(0, boardWidth - pad * 2);
  const innerHeight = Math.max(0, boardHeight - pad * 2);
  const areaSide = Math.sqrt((innerWidth * innerHeight) / count) * 0.68;
  const maxSide = Math.min(innerWidth, innerHeight) * 0.42;
  return Math.floor(clamp(Math.min(MATCH_MAX_TILE_SIZE, areaSide, maxSide), MATCH_MIN_TILE_SIZE, MATCH_MAX_TILE_SIZE));
}

function collideRadius(node, gap) {
  return Math.hypot(node.width, node.height) / 2 + gap / 2;
}

function clampNode(node, width, height, pad) {
  const halfWidth = node.width / 2;
  const halfHeight = node.height / 2;
  node.x = clamp(node.x, pad + halfWidth, width - pad - halfWidth);
  node.y = clamp(node.y, pad + halfHeight, height - pad - halfHeight);
}

function positionsFromNodes(nodes) {
  return nodes.map((node) => ({
    x: node.x - node.width / 2,
    y: node.y - node.height / 2,
    width: node.width,
    height: node.height,
  }));
}

export function layoutIsValid(positions, width, height, { gap = MATCH_TILE_GAP, pad = MATCH_BOARD_PAD } = {}) {
  for (const tile of positions) {
    if (tile.x < pad - 0.5 || tile.y < pad - 0.5) {
      return false;
    }
    if (tile.x + tile.width > width - pad + 0.5 || tile.y + tile.height > height - pad + 0.5) {
      return false;
    }
  }
  for (let i = 0; i < positions.length; i += 1) {
    for (let j = i + 1; j < positions.length; j += 1) {
      if (rectanglesOverlap(positions[i], positions[j], gap)) {
        return false;
      }
    }
  }
  return true;
}

function scatterOnce({ width, height, count, size, rng, gap, pad, ticks }) {
  const nodes = Array.from({ length: count }, () => {
    const half = size / 2;
    const spanX = Math.max(0, width - pad * 2 - size);
    const spanY = Math.max(0, height - pad * 2 - size);
    return {
      width: size,
      height: size,
      x: pad + half + rng() * spanX,
      y: pad + half + rng() * spanY,
    };
  });

  const simulation = forceSimulation(nodes)
    .force(
      "collide",
      forceCollide()
        .radius((node) => collideRadius(node, gap))
        .strength(1)
        .iterations(4)
    )
    .velocityDecay(0.32)
    .stop();

  for (let i = 0; i < ticks; i += 1) {
    simulation.tick();
    for (const node of nodes) {
      clampNode(node, width, height, pad);
    }
  }
  simulation.stop();
  return positionsFromNodes(nodes);
}

export function scatterMatchTiles({
  width,
  height,
  count,
  tileSize = null,
  rng = Math.random,
  gap = MATCH_TILE_GAP,
  pad = MATCH_BOARD_PAD,
} = {}) {
  if (!count || width <= 0 || height <= 0) {
    return [];
  }

  let size = tileSize || matchTileSize(width, height, count, { pad });
  size = Math.min(size, Math.max(MATCH_MIN_TILE_SIZE, Math.min(width, height) - pad * 2));

  let lastPositions = [];
  for (let attempt = 0; attempt < 14; attempt += 1) {
    lastPositions = scatterOnce({
      width,
      height,
      count,
      size,
      rng,
      gap,
      pad,
      ticks: 280 + attempt * 40,
    });
    if (layoutIsValid(lastPositions, width, height, { gap, pad })) {
      return lastPositions;
    }
    size = Math.max(MATCH_MIN_TILE_SIZE, Math.floor(size * 0.9));
  }

  return lastPositions;
}
