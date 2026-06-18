// Procedural sprite generation. Sprites are drawn onto offscreen canvases so
// the world renderer (billboarded sprites) and HUD (weapons) can blit them
// with per-column depth clipping. Each sprite has a transparent background.

function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function px(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

// ---- Enemies ---------------------------------------------------------------

// An "imp": brown humanoid. Returns {idle, walk:[...], attack, pain, die:[...]}
function buildImp() {
  function frame(pose) {
    const c = makeCanvas(64, 64);
    const x = c.getContext("2d");
    const skin = "#9c5a2c", dark = "#5e3417", eye = "#ff5020";
    // legs
    const legSpread = pose === "walkA" ? 6 : pose === "walkB" ? -6 : 0;
    px(x, 26 - legSpread / 2, 46, 6, 16, dark);
    px(x, 32 + legSpread / 2, 46, 6, 16, dark);
    // torso
    px(x, 24, 24, 16, 24, skin);
    px(x, 22, 26, 4, 16, dark); // left arm
    px(x, 38, 26, 4, 16, dark); // right arm
    if (pose === "attack") {
      px(x, 18, 20, 6, 6, "#ff8030"); // raised fireball hand
      px(x, 14, 18, 6, 6, "#ffd060");
    }
    // head
    px(x, 26, 12, 12, 12, skin);
    px(x, 28, 16, 3, 3, eye);
    px(x, 33, 16, 3, 3, eye);
    // horns
    px(x, 24, 10, 3, 4, dark);
    px(x, 37, 10, 3, 4, dark);
    if (pose === "pain") {
      x.globalCompositeOperation = "source-atop";
      px(x, 0, 0, 64, 64, "rgba(255,60,40,0.5)");
      x.globalCompositeOperation = "source-over";
    }
    return c;
  }
  function deadFrame(stage) {
    const c = makeCanvas(64, 64);
    const x = c.getContext("2d");
    const skin = "#9c5a2c", blood = "#7a0d0d";
    if (stage === 0) { // crumpling
      px(x, 22, 40, 22, 20, skin);
      px(x, 28, 34, 12, 10, skin);
    } else { // gib pile
      px(x, 20, 52, 26, 8, blood);
      px(x, 24, 48, 16, 6, skin);
      px(x, 30, 50, 5, 5, "#aa1010");
    }
    return c;
  }
  return {
    idle: frame("idle"),
    walk: [frame("walkA"), frame("idle"), frame("walkB"), frame("idle")],
    attack: frame("attack"),
    pain: frame("pain"),
    die: [frame("pain"), deadFrame(0), deadFrame(1)],
    dead: deadFrame(1),
  };
}

// A "soldier": former human, hitscan shooter, greenish.
function buildSoldier() {
  function frame(pose) {
    const c = makeCanvas(64, 64);
    const x = c.getContext("2d");
    const suit = "#4d6b3a", dark = "#2f4222", skin = "#c89a6a";
    const legSpread = pose === "walkA" ? 5 : pose === "walkB" ? -5 : 0;
    px(x, 27 - legSpread / 2, 46, 6, 16, dark);
    px(x, 33 + legSpread / 2, 46, 6, 16, dark);
    px(x, 25, 24, 16, 24, suit);
    px(x, 23, 26, 4, 16, dark);
    px(x, 39, 26, 4, 16, dark);
    px(x, 28, 12, 10, 12, skin);
    px(x, 27, 10, 12, 4, dark); // helmet
    px(x, 30, 16, 2, 2, "#222");
    px(x, 34, 16, 2, 2, "#222");
    if (pose === "attack") {
      px(x, 40, 30, 14, 4, "#333"); // rifle
      px(x, 52, 29, 6, 6, "#ffe060"); // muzzle flash
    } else {
      px(x, 40, 30, 10, 4, "#333");
    }
    if (pose === "pain") {
      x.globalCompositeOperation = "source-atop";
      px(x, 0, 0, 64, 64, "rgba(255,60,40,0.5)");
      x.globalCompositeOperation = "source-over";
    }
    return c;
  }
  function deadFrame(stage) {
    const c = makeCanvas(64, 64);
    const x = c.getContext("2d");
    if (stage === 0) { px(x, 22, 40, 22, 20, "#4d6b3a"); px(x, 28, 34, 12, 10, "#c89a6a"); }
    else { px(x, 20, 52, 26, 8, "#7a0d0d"); px(x, 24, 48, 16, 6, "#4d6b3a"); }
    return c;
  }
  return {
    idle: frame("idle"),
    walk: [frame("walkA"), frame("idle"), frame("walkB"), frame("idle")],
    attack: frame("attack"),
    pain: frame("pain"),
    die: [frame("pain"), deadFrame(0), deadFrame(1)],
    dead: deadFrame(1),
  };
}

// A "baron": big pink tanky bruiser, projectile.
function buildBaron() {
  function frame(pose) {
    const c = makeCanvas(64, 64);
    const x = c.getContext("2d");
    const skin = "#b06070", dark = "#6e3340", hoof = "#2a2a2a";
    const legSpread = pose === "walkA" ? 7 : pose === "walkB" ? -7 : 0;
    px(x, 22 - legSpread / 2, 44, 8, 14, skin);
    px(x, 34 + legSpread / 2, 44, 8, 14, skin);
    px(x, 22 - legSpread / 2, 58, 8, 4, hoof);
    px(x, 34 + legSpread / 2, 58, 8, 4, hoof);
    px(x, 20, 18, 24, 28, skin);
    px(x, 16, 20, 5, 20, dark);
    px(x, 43, 20, 5, 20, dark);
    px(x, 24, 6, 16, 14, skin);
    px(x, 22, 2, 5, 6, "#e8d8c0"); // horns
    px(x, 37, 2, 5, 6, "#e8d8c0");
    px(x, 27, 10, 3, 3, "#30ff40");
    px(x, 34, 10, 3, 3, "#30ff40");
    if (pose === "attack") { px(x, 10, 16, 8, 8, "#40ff60"); px(x, 6, 14, 6, 6, "#b0ffc0"); }
    if (pose === "pain") {
      x.globalCompositeOperation = "source-atop";
      px(x, 0, 0, 64, 64, "rgba(255,60,40,0.5)");
      x.globalCompositeOperation = "source-over";
    }
    return c;
  }
  function deadFrame(stage) {
    const c = makeCanvas(64, 64);
    const x = c.getContext("2d");
    if (stage === 0) { px(x, 18, 36, 30, 24, "#b06070"); }
    else { px(x, 14, 52, 36, 10, "#7a0d0d"); px(x, 20, 46, 24, 8, "#b06070"); }
    return c;
  }
  return {
    idle: frame("idle"),
    walk: [frame("walkA"), frame("idle"), frame("walkB"), frame("idle")],
    attack: frame("attack"),
    pain: frame("pain"),
    die: [frame("pain"), deadFrame(0), deadFrame(1)],
    dead: deadFrame(1),
  };
}

// ---- Pickups (single 32x32 frames) ----------------------------------------

function buildPickup(kind) {
  const c = makeCanvas(32, 32);
  const x = c.getContext("2d");
  switch (kind) {
    case "health": // medkit
      px(x, 6, 8, 20, 16, "#e8e8e8");
      px(x, 14, 11, 4, 10, "#d02020");
      px(x, 11, 14, 10, 4, "#d02020");
      break;
    case "stim": // small health
      px(x, 10, 10, 12, 12, "#e8e8e8");
      px(x, 15, 12, 2, 8, "#20a020");
      px(x, 12, 15, 8, 2, "#20a020");
      break;
    case "armor":
      px(x, 8, 8, 16, 14, "#2a8a3a");
      px(x, 8, 8, 16, 4, "#3aca5a");
      px(x, 14, 22, 4, 4, "#2a8a3a");
      break;
    case "armorblue":
      px(x, 8, 8, 16, 14, "#2a5aca");
      px(x, 8, 8, 16, 4, "#4a8aff");
      px(x, 14, 22, 4, 4, "#2a5aca");
      break;
    case "clip": // bullets
      px(x, 10, 12, 12, 8, "#b08040");
      px(x, 10, 12, 12, 2, "#e8c060");
      break;
    case "shells":
      px(x, 9, 12, 5, 9, "#d02020");
      px(x, 16, 12, 5, 9, "#d02020");
      px(x, 9, 12, 5, 3, "#f0d040");
      px(x, 16, 12, 5, 3, "#f0d040");
      break;
    case "rockets":
      px(x, 13, 8, 6, 16, "#3a6a3a");
      px(x, 13, 8, 6, 4, "#d02020");
      break;
    case "cells":
      px(x, 10, 10, 12, 12, "#3a3a8a");
      px(x, 13, 13, 6, 6, "#60a0ff");
      break;
    case "keyblue":
      px(x, 12, 8, 8, 6, "#3060ff");
      px(x, 14, 14, 4, 10, "#3060ff");
      break;
    case "keyyellow":
      px(x, 12, 8, 8, 6, "#e8d030");
      px(x, 14, 14, 4, 10, "#e8d030");
      break;
    case "keyred":
      px(x, 12, 8, 8, 6, "#e83030");
      px(x, 14, 14, 4, 10, "#e83030");
      break;
    case "shotgun":
      px(x, 4, 14, 24, 4, "#5a4a3a");
      px(x, 4, 14, 16, 2, "#888");
      break;
    case "chaingun":
      px(x, 4, 12, 22, 8, "#444");
      px(x, 6, 13, 18, 2, "#777");
      px(x, 6, 17, 18, 2, "#777");
      break;
    case "launcher":
      px(x, 4, 13, 24, 6, "#3a5a3a");
      px(x, 24, 11, 4, 10, "#222");
      break;
    case "plasma":
      px(x, 4, 12, 22, 8, "#3a3a6a");
      px(x, 20, 13, 6, 6, "#60a0ff");
      break;
  }
  return c;
}

// ---- Weapon view models (HUD, drawn large) ---------------------------------

function buildWeaponView(kind) {
  // returns {idle, fire:[frames]} canvases sized 200x160 anchored bottom-center
  const W = 200, H = 160;
  function base(drawFn, flash) {
    const c = makeCanvas(W, H);
    const x = c.getContext("2d");
    drawFn(x);
    if (flash) {
      x.fillStyle = flash;
      x.beginPath();
      x.arc(flash._fx ?? W / 2, flash._fy ?? 30, 26, 0, Math.PI * 2);
      x.fill();
    }
    return c;
  }
  const flashY = (fx, fy) => { const f = "rgba(255,230,120,0.9)"; const o = Object(f); o._fx = fx; o._fy = fy; return o; };

  switch (kind) {
    case "fist": {
      const draw = (raised) => (x) => {
        const yoff = raised ? -18 : 0;
        px(x, 120, 90 + yoff, 50, 60, "#c89a6a");
        px(x, 116, 86 + yoff, 12, 30, "#b0845a"); // thumb
        px(x, 120, 86 + yoff, 50, 8, "#a07850");
      };
      return { idle: base(draw(false)), fire: [base(draw(true)), base(draw(true))] };
    }
    case "pistol": {
      const draw = (x) => {
        px(x, 92, 70, 16, 50, "#333");
        px(x, 92, 60, 12, 16, "#444");
        px(x, 88, 110, 28, 40, "#c89a6a"); // hand
      };
      return {
        idle: base(draw),
        fire: [base(draw, flashY(100, 52)), base(draw)],
      };
    }
    case "shotgun": {
      const draw = (pump) => (x) => {
        px(x, 70, 70 + (pump ? 6 : 0), 70, 18, "#4a3a2a");
        px(x, 70, 64, 70, 8, "#666");
        px(x, 80, 100, 50, 50, "#c89a6a");
      };
      return {
        idle: base(draw(false)),
        fire: [base(draw(false), flashY(95, 60)), base(draw(true)), base(draw(true))],
      };
    }
    case "chaingun": {
      const draw = (x) => {
        px(x, 80, 60, 50, 30, "#444");
        px(x, 86, 56, 8, 40, "#666");
        px(x, 98, 56, 8, 40, "#666");
        px(x, 110, 56, 8, 40, "#666");
        px(x, 80, 100, 50, 50, "#c89a6a");
      };
      return {
        idle: base(draw),
        fire: [base(draw, flashY(95, 48)), base(draw, flashY(113, 48))],
      };
    }
    case "launcher": {
      const draw = (x) => {
        px(x, 70, 70, 80, 26, "#3a5a3a");
        px(x, 60, 72, 14, 22, "#222");
        px(x, 90, 110, 50, 40, "#c89a6a");
      };
      return {
        idle: base(draw),
        fire: [base(draw, flashY(67, 60)), base(draw)],
      };
    }
    case "plasma": {
      const draw = (x) => {
        px(x, 74, 66, 64, 30, "#3a3a5a");
        px(x, 70, 72, 10, 18, "#60a0ff");
        px(x, 86, 104, 50, 46, "#c89a6a");
      };
      return {
        idle: base(draw),
        fire: [base(draw, "rgba(120,180,255,0.9)"), base(draw)],
      };
    }
  }
}

// ---- Projectile sprites ----------------------------------------------------

function buildProjectile(kind) {
  const c = makeCanvas(32, 32);
  const x = c.getContext("2d");
  if (kind === "fireball") {
    x.fillStyle = "#ff8020"; x.beginPath(); x.arc(16, 16, 12, 0, 7); x.fill();
    x.fillStyle = "#ffe060"; x.beginPath(); x.arc(16, 16, 6, 0, 7); x.fill();
  } else if (kind === "plasma") {
    x.fillStyle = "#60a0ff"; x.beginPath(); x.arc(16, 16, 11, 0, 7); x.fill();
    x.fillStyle = "#d0e8ff"; x.beginPath(); x.arc(16, 16, 5, 0, 7); x.fill();
  } else if (kind === "rocket") {
    px(x, 8, 12, 16, 8, "#444");
    px(x, 22, 13, 6, 6, "#d02020");
    px(x, 4, 13, 5, 6, "#ff9020");
  } else if (kind === "baronball") {
    x.fillStyle = "#40ff60"; x.beginPath(); x.arc(16, 16, 12, 0, 7); x.fill();
    x.fillStyle = "#d0ffd8"; x.beginPath(); x.arc(16, 16, 6, 0, 7); x.fill();
  }
  return c;
}

// ---- Explosion / impact animation ------------------------------------------

function buildExplosion() {
  const frames = [];
  const sizes = [8, 16, 24, 30, 24, 14];
  for (let i = 0; i < sizes.length; i++) {
    const c = makeCanvas(64, 64);
    const x = c.getContext("2d");
    const r = sizes[i];
    x.fillStyle = i < 3 ? "#ffe060" : "#ff6020";
    x.beginPath(); x.arc(32, 32, r, 0, 7); x.fill();
    x.fillStyle = "rgba(255,255,200," + (0.8 - i * 0.1) + ")";
    x.beginPath(); x.arc(32, 32, r * 0.5, 0, 7); x.fill();
    frames.push(c);
  }
  return frames;
}

export function buildSprites() {
  return {
    enemies: {
      imp: buildImp(),
      soldier: buildSoldier(),
      baron: buildBaron(),
    },
    pickups: {
      health: buildPickup("health"),
      stim: buildPickup("stim"),
      armor: buildPickup("armor"),
      armorblue: buildPickup("armorblue"),
      clip: buildPickup("clip"),
      shells: buildPickup("shells"),
      rockets: buildPickup("rockets"),
      cells: buildPickup("cells"),
      keyblue: buildPickup("keyblue"),
      keyyellow: buildPickup("keyyellow"),
      keyred: buildPickup("keyred"),
      shotgun: buildPickup("shotgun"),
      chaingun: buildPickup("chaingun"),
      launcher: buildPickup("launcher"),
      plasma: buildPickup("plasma"),
    },
    weapons: {
      fist: buildWeaponView("fist"),
      pistol: buildWeaponView("pistol"),
      shotgun: buildWeaponView("shotgun"),
      chaingun: buildWeaponView("chaingun"),
      launcher: buildWeaponView("launcher"),
      plasma: buildWeaponView("plasma"),
    },
    projectiles: {
      fireball: buildProjectile("fireball"),
      plasma: buildProjectile("plasma"),
      rocket: buildProjectile("rocket"),
      baronball: buildProjectile("baronball"),
    },
    explosion: buildExplosion(),
  };
}
