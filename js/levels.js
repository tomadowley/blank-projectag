// Levels are authored as ASCII grids for readability and parsed into a wall
// grid + a list of "things" (entities). One cell = 1 world unit.
//
// Wall legend (solid, indexes into texture registry):
//   # brick(1)  T tech(2)  M metal(3)  S stone(5)  B blood(6)  G greenmetal(11)
// Doors (animated, openable):
//   | normal door(4)   E exit(10)
//   b blue-key door(7)  y yellow-key door(8)  r red-key door(9)
// Empty / floor:  . (space also treated as empty inside bounds)
// Things (placed on floor, cell becomes empty):
//   @ player start
//   i imp   o soldier   x baron
//   h health(medkit)  + stim  a armor  A blue armor (mega)
//   c clip  e shells  k rockets  l cells
//   1 blue key  2 yellow key  3 red key
//   p shotgun pickup  n chaingun  u rocket launcher  m plasma

const WALL_TEX = {
  "#": 1, "T": 2, "M": 3, "S": 5, "B": 6, "G": 11,
  "|": 4, "E": 10, "b": 7, "y": 8, "r": 9,
};
const DOOR_CHARS = { "|": { tex: 4 }, "E": { tex: 10, exit: true },
  "b": { tex: 7, key: "blue" }, "y": { tex: 8, key: "yellow" }, "r": { tex: 9, key: "red" } };

const THINGS = {
  "@": { type: "start" },
  "i": { type: "enemy", kind: "imp" },
  "o": { type: "enemy", kind: "soldier" },
  "x": { type: "enemy", kind: "baron" },
  "h": { type: "pickup", kind: "health" },
  "+": { type: "pickup", kind: "stim" },
  "a": { type: "pickup", kind: "armor" },
  "A": { type: "pickup", kind: "armorblue" },
  "c": { type: "pickup", kind: "clip" },
  "e": { type: "pickup", kind: "shells" },
  "k": { type: "pickup", kind: "rockets" },
  "l": { type: "pickup", kind: "cells" },
  "1": { type: "pickup", kind: "keyblue" },
  "2": { type: "pickup", kind: "keyyellow" },
  "3": { type: "pickup", kind: "keyred" },
  "p": { type: "pickup", kind: "shotgun" },
  "n": { type: "pickup", kind: "chaingun" },
  "u": { type: "pickup", kind: "launcher" },
  "m": { type: "pickup", kind: "plasma" },
};

const RAW_LEVELS = [
  {
    name: "Hangar",
    ceil: "ceil", floor: "floorDark",
    grid: [
      "################",
      "#@....c........#",
      "#....###....+..#",
      "#....#i#.......#",
      "#....#.#...###.#",
      "#..h.....e.#o#.#",
      "######|#####.#.#",
      "#............#.#",
      "#..o...####....#",
      "#......#p.#..i.#",
      "#......#..#....#",
      "####|#####.###.#",
      "#a...........#.#",
      "#....i....l..#.#",
      "#............#E#",
      "################",
    ],
  },
  {
    name: "Refinery",
    ceil: "ceil", floor: "floorTech",
    grid: [
      "TTTTTTTTTTTTTTTTTTTT",
      "T@...c....T....e...T",
      "T...TT....T...TTT..T",
      "T...To....|.....o..T",
      "T....T.TTTTTT...T..T",
      "T.h..T.T..1.T..TT..T",
      "TTTT.T.T.TT.T......T",
      "T....T...TT.TTTT.b.T",
      "T.i..TTTT.......T..T",
      "T........T.i..n.T..T",
      "TTTT.TTT.T.....TT..T",
      "T..a.T...T.TTTTT...T",
      "T....T.x.T.....e...T",
      "T....T...TTTT.TTTTTT",
      "T.TTTT......T....A.T",
      "T....k...o..|...x..T",
      "T....T......T.....bT",
      "T..i.T.TTT..T..l...T",
      "T....T...T..T....2ET",
      "TTTTTTTTTTTTTTTTTTTT",
    ],
  },
  {
    name: "Inferno",
    ceil: "ceilSky", floor: "floorDark",
    grid: [
      "BBBBBBBBBBBBBBBBBBBB",
      "B@..e...B....i....xB",
      "B...BB..B...BBBB...B",
      "B.h.B...r........o.B",
      "B...B.BBBBBB.BBBB..B",
      "B...B.B..3.B.B..i..B",
      "BBB.B.B.BB.B.B.BBB.B",
      "B...B...BB.B......uB",
      "B.x.BBBBB..B.BBBB..B",
      "B......i.B.B....m..B",
      "BBBB.BBB.B.BBBB.BB.B",
      "B..a.B...B......B..B",
      "B....B.x.BBBB.B.B.lB",
      "B.BBBB......B.B.BBBB",
      "B..o.B.BBB..B.....AB",
      "B....k...x..B..i...B",
      "BBBB.B......B.BBBB.B",
      "B..i.B.BBB..B....2.B",
      "B....B...B..B...rEEB",
      "BBBBBBBBBBBBBBBBBBBB",
    ],
  },
];

// Parse one raw level into structured data.
function parseLevel(raw) {
  const h = raw.grid.length;
  const w = raw.grid[0].length;
  const walls = new Uint8Array(w * h);
  const doors = []; // {x,y,tex,key,exit}
  const doorMap = new Map(); // "x,y" -> door
  const things = [];
  let start = { x: 1.5, y: 1.5 };

  for (let y = 0; y < h; y++) {
    const line = raw.grid[y];
    for (let x = 0; x < w; x++) {
      const ch = line[x] || ".";
      if (WALL_TEX[ch] !== undefined) {
        walls[y * w + x] = WALL_TEX[ch];
        if (DOOR_CHARS[ch]) {
          const d = { x, y, tex: WALL_TEX[ch], open: 0, state: "closed", ...DOOR_CHARS[ch] };
          doors.push(d);
          doorMap.set(x + "," + y, d);
        }
      } else if (THINGS[ch]) {
        const t = THINGS[ch];
        if (t.type === "start") {
          start = { x: x + 0.5, y: y + 0.5 };
        } else {
          things.push({ ...t, x: x + 0.5, y: y + 0.5 });
        }
        walls[y * w + x] = 0;
      } else {
        walls[y * w + x] = 0;
      }
    }
  }

  return { name: raw.name, w, h, walls, doors, doorMap, things, start,
    ceil: raw.ceil, floor: raw.floor };
}

export function loadLevel(index) {
  const raw = RAW_LEVELS[index % RAW_LEVELS.length];
  return parseLevel(raw);
}

export const LEVEL_COUNT = RAW_LEVELS.length;
