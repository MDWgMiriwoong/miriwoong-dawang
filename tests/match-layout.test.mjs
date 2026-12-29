import {
  MATCH_TILE_GAP,
  layoutIsValid,
  matchTileSize,
  rectanglesOverlap,
  scatterMatchTiles,
} from "../js/match-layout.js";

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function seededRng(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

assert(
  rectanglesOverlap(
    { x: 0, y: 0, width: 40, height: 40 },
    { x: 30, y: 10, width: 40, height: 40 }
  ),
  "Overlapping rectangles should be detected."
);
assert(
  !rectanglesOverlap(
    { x: 0, y: 0, width: 40, height: 40 },
    { x: 50, y: 0, width: 40, height: 40 },
    MATCH_TILE_GAP
  ),
  "Separated rectangles should not count as overlapping."
);

const desktopSize = matchTileSize(860, 520, 10);
assert(desktopSize >= 110 && desktopSize <= 180, "Desktop match-up tiles should stay large enough to recognise.");

const boards = [
  { width: 860, height: 520, count: 10, seed: 11 },
  { width: 640, height: 420, count: 10, seed: 29 },
  { width: 360, height: 400, count: 10, seed: 47 },
  { width: 320, height: 280, count: 8, seed: 61 },
];

for (const board of boards) {
  const positions = scatterMatchTiles({
    width: board.width,
    height: board.height,
    count: board.count,
    rng: seededRng(board.seed),
  });
  assert(positions.length === board.count, `Scatter should place ${board.count} tiles.`);
  assert(
    positions.every((tile) => tile.width === positions[0].width && tile.height === positions[0].height),
    "Scattered match-up tiles should share one size."
  );
  assert(
    layoutIsValid(positions, board.width, board.height),
    `Scattered tiles should stay on a ${board.width}x${board.height} board without overlapping.`
  );
}

console.log("Match layout checks passed.");
