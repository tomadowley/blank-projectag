// Procedural texture generation. Each texture is a flat Uint32Array (ABGR via
// DataView-agnostic 0xAARRGGBB stored as little-endian RGBA) of size TEX*TEX.
// The raycaster samples these by integer column/row for classic affine walls.

export const TEX = 64;

// Pack r,g,b (0-255) into a 32-bit RGBA value matching canvas ImageData layout.
function rgba(r, g, b, a = 255) {
  return (a << 24) | (b << 16) | (g << 8) | r;
}

// Small deterministic PRNG so textures look identical every run.
function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeBuffer() {
  return new Uint32Array(TEX * TEX);
}

function shade(base, factor) {
  const r = Math.max(0, Math.min(255, (base & 0xff) * factor));
  const g = Math.max(0, Math.min(255, ((base >> 8) & 0xff) * factor));
  const b = Math.max(0, Math.min(255, ((base >> 16) & 0xff) * factor));
  return rgba(r, g, b);
}

// --- Individual texture painters -------------------------------------------

function brick(seed, baseR, baseG, baseB) {
  const buf = makeBuffer();
  const rnd = mulberry32(seed);
  const mortar = rgba(40, 38, 36);
  const brickH = 16, brickW = 32;
  for (let y = 0; y < TEX; y++) {
    const row = Math.floor(y / brickH);
    const offset = row % 2 ? brickW / 2 : 0;
    for (let x = 0; x < TEX; x++) {
      const inMortarY = y % brickH < 2;
      const inMortarX = (x + offset) % brickW < 2;
      let c;
      if (inMortarY || inMortarX) {
        c = mortar;
      } else {
        const n = (rnd() - 0.5) * 50;
        c = rgba(
          Math.max(0, Math.min(255, baseR + n)),
          Math.max(0, Math.min(255, baseG + n)),
          Math.max(0, Math.min(255, baseB + n))
        );
      }
      buf[y * TEX + x] = c;
    }
  }
  return buf;
}

function metal(seed, baseR, baseG, baseB, rivets = true) {
  const buf = makeBuffer();
  const rnd = mulberry32(seed);
  for (let y = 0; y < TEX; y++) {
    for (let x = 0; x < TEX; x++) {
      // vertical brushed streaks
      const streak = Math.sin(x * 0.9) * 8 + (rnd() - 0.5) * 14;
      const panel = (x % 32 < 2 || y % 32 < 2) ? -30 : 0;
      buf[y * TEX + x] = rgba(
        Math.max(0, Math.min(255, baseR + streak + panel)),
        Math.max(0, Math.min(255, baseG + streak + panel)),
        Math.max(0, Math.min(255, baseB + streak + panel))
      );
    }
  }
  if (rivets) {
    const rv = rgba(180, 180, 190);
    const dk = rgba(20, 20, 24);
    for (const [cx, cy] of [[8, 8], [56, 8], [8, 56], [56, 56], [32, 32]]) {
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          if (dx * dx + dy * dy > 5) continue;
          const px = cx + dx, py = cy + dy;
          if (px < 0 || py < 0 || px >= TEX || py >= TEX) continue;
          buf[py * TEX + px] = (dx + dy) < 0 ? rv : dk;
        }
    }
  }
  return buf;
}

function techPanel(seed) {
  const buf = makeBuffer();
  const rnd = mulberry32(seed);
  const base = rgba(48, 54, 70);
  for (let i = 0; i < buf.length; i++) {
    const n = (rnd() - 0.5) * 18;
    buf[i] = shade(base, 1 + n / 100);
  }
  // glowing strips
  for (let y = 10; y < TEX; y += 22) {
    for (let x = 6; x < TEX - 6; x++) {
      buf[y * TEX + x] = rgba(60, 200, 230);
      buf[(y + 1) * TEX + x] = rgba(30, 120, 150);
    }
  }
  // border
  for (let i = 0; i < TEX; i++) {
    buf[i] = rgba(20, 24, 32);
    buf[(TEX - 1) * TEX + i] = rgba(20, 24, 32);
    buf[i * TEX] = rgba(20, 24, 32);
    buf[i * TEX + TEX - 1] = rgba(20, 24, 32);
  }
  return buf;
}

function door(seed) {
  const buf = makeBuffer();
  for (let y = 0; y < TEX; y++) {
    for (let x = 0; x < TEX; x++) {
      let c = rgba(120, 96, 40);
      if (x < 4 || x >= TEX - 4) c = rgba(70, 56, 24);
      // central seam
      if (Math.abs(x - TEX / 2) < 2) c = rgba(40, 32, 14);
      // hazard chevrons
      const band = ((x + y) % 16);
      if (y > 6 && y < TEX - 6 && (x > 8 && x < TEX - 8)) {
        if (band < 8) c = rgba(200, 170, 30);
        else c = rgba(30, 28, 24);
      }
      buf[y * TEX + x] = c;
    }
  }
  return buf;
}

function exitDoor(seed) {
  const buf = makeBuffer();
  for (let y = 0; y < TEX; y++) {
    for (let x = 0; x < TEX; x++) {
      let c = rgba(30, 40, 60);
      if (x < 5 || x >= TEX - 5 || y < 5 || y >= TEX - 5) c = rgba(80, 90, 110);
      // big glowing arrow / EXIT bar
      if (y > 26 && y < 38 && x > 10 && x < TEX - 10) c = rgba(60, 230, 90);
      buf[y * TEX + x] = c;
    }
  }
  return buf;
}

function keyDoor(seed, kr, kg, kb) {
  const buf = metal(seed, 70, 70, 80, false);
  // colored lock plate
  for (let y = 24; y < 40; y++)
    for (let x = 24; x < 40; x++) buf[y * TEX + x] = rgba(kr, kg, kb);
  for (let y = 28; y < 36; y++)
    for (let x = 28; x < 36; x++) buf[y * TEX + x] = rgba(kr * 0.4, kg * 0.4, kb * 0.4);
  return buf;
}

function stone(seed) {
  const buf = makeBuffer();
  const rnd = mulberry32(seed);
  for (let i = 0; i < buf.length; i++) {
    const v = 70 + (rnd() - 0.5) * 40;
    buf[i] = rgba(v, v * 0.95, v * 0.85);
  }
  // cracks
  for (let k = 0; k < 6; k++) {
    let x = Math.floor(rnd() * TEX), y = Math.floor(rnd() * TEX);
    for (let s = 0; s < 30; s++) {
      if (x < 0 || y < 0 || x >= TEX || y >= TEX) break;
      buf[y * TEX + x] = rgba(30, 28, 26);
      x += Math.floor(rnd() * 3) - 1;
      y += 1;
    }
  }
  return buf;
}

function blood(seed) {
  const buf = brick(seed, 90, 30, 28);
  const rnd = mulberry32(seed + 9);
  for (let k = 0; k < 10; k++) {
    let x = Math.floor(rnd() * TEX), y = Math.floor(rnd() * 20);
    for (let s = 0; s < 40; s++) {
      if (x < 0 || y < 0 || x >= TEX || y >= TEX) break;
      buf[y * TEX + x] = rgba(60, 8, 8);
      y += 1;
      x += Math.floor(rnd() * 3) - 1;
    }
  }
  return buf;
}

// --- Public registry --------------------------------------------------------

// Index 0 is reserved for "no texture". Wall map values index into this.
export function buildTextures() {
  return [
    null,
    brick(1, 130, 70, 50),     // 1 brown brick
    techPanel(2),              // 2 tech panel
    metal(3, 90, 92, 100),     // 3 metal
    door(4),                   // 4 normal door
    stone(5),                  // 5 gray stone
    blood(6),                  // 6 blood brick
    keyDoor(7, 60, 90, 220),   // 7 blue key door
    keyDoor(8, 220, 200, 40),  // 8 yellow key door
    keyDoor(9, 200, 40, 40),   // 9 red key door
    exitDoor(10),              // 10 exit
    metal(11, 60, 75, 60, true), // 11 green metal
  ];
}

// Flat-color floor/ceiling palette per "flat" id.
export const FLATS = {
  floorDark: rgba(48, 44, 40),
  floorTech: rgba(36, 42, 52),
  ceil: rgba(28, 26, 30),
  ceilSky: rgba(40, 48, 70),
};

export { rgba };
