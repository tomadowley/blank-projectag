// The Game owns the world state and the fixed-timestep update + render loop.
// It wires together input, the player, level, entities, weapons firing,
// doors, the renderer, and the HUD, and drives level/menu/state transitions.

import { Renderer, FOV } from "./renderer.js";
import { HUD } from "./hud.js";
import { Player, WEAPONS } from "./player.js";
import { Enemy, Pickup, Projectile, Effect, hasLineOfSight } from "./entities.js";
import { loadLevel, LEVEL_COUNT } from "./levels.js";
import { Sfx, initAudio, resumeAudio } from "./assets/sound.js";

const STATE = { MENU: 0, PLAY: 1, PAUSE: 2, DEAD: 3, VICTORY: 4 };

export class Game {
  constructor(canvas, textures, sprites, ui) {
    this.canvas = canvas;
    this.W = canvas.width;
    this.H = canvas.height;
    this.textures = textures;
    this.sprites = sprites;
    this.ui = ui;

    this.renderer = new Renderer(canvas, textures, sprites);
    this.hud = new HUD(canvas.getContext("2d"), this.W, this.H, sprites);
    this.player = new Player();

    this.state = STATE.MENU;
    this.levelIndex = 0;
    this.showMap = false;

    this.weaponAnim = { firing: false, t: 0, frameTime: 0.06 };
    this.fireCooldown = 0;
    this.useCooldown = 0;

    this.input = {
      forward: 0, strafe: 0, turn: 0,
      fire: false, use: false, run: false,
      mouseDX: 0,
    };

    this.messages = [];
    this.gameStats = { kills: 0, totalEnemies: 0, secrets: 0 };

    this.lastTime = 0;
    this._boundLoop = this.loop.bind(this);
  }

  // ---- Level lifecycle ----

  startGame() {
    this.levelIndex = 0;
    this.player.reset();
    this.loadCurrentLevel();
    this.state = STATE.PLAY;
  }

  loadCurrentLevel() {
    this.level = loadLevel(this.levelIndex);
    this.player.spawn(this.level);
    this.player.carryOver();

    this.enemies = [];
    this.pickups = [];
    this.projectiles = [];
    this.effects = [];

    for (const t of this.level.things) {
      if (t.type === "enemy") {
        this.enemies.push(new Enemy(t.kind, t.x, t.y, this.sprites.enemies));
      } else if (t.type === "pickup") {
        this.pickups.push(new Pickup(t.kind, t.x, t.y, this.sprites.pickups));
      }
    }
    this.gameStats = { kills: 0, totalEnemies: this.enemies.length, secrets: 0 };
    this.message(`Entering: ${this.level.name}`);
  }

  restartLevel() {
    this.player.health = 100;
    this.player.armor = Math.min(this.player.armor, 0);
    this.loadCurrentLevel();
    this.state = STATE.PLAY;
  }

  nextLevel() {
    this.levelIndex++;
    if (this.levelIndex >= LEVEL_COUNT) {
      // game finished -> loop back to first level but keep playing
      this.levelIndex = 0;
      this.player.reset();
    }
    this.loadCurrentLevel();
    this.state = STATE.PLAY;
  }

  // ---- World callbacks used by entities ----

  message(text) {
    this.messages.push({ text, t: 0 });
    if (this.messages.length > 5) this.messages.shift();
  }

  onEnemyKilled(enemy) {
    this.gameStats.kills++;
  }

  spawnProjectile(kind, x, y, angle, speed, damage, owner, splash = 0) {
    this.projectiles.push(new Projectile(kind, x, y, angle, speed, damage, owner, this.sprites.projectiles, splash));
  }

  spawnExplosion(x, y) {
    this.effects.push(new Effect(x, y, this.sprites.explosion));
  }

  // ---- Input handling from main.js ----

  setState(s) { this.state = s; }

  fireWeapon() {
    const p = this.player;
    if (!p.alive) return;
    const w = p.weapon;
    if (this.fireCooldown > 0) return;
    if (!p.hasAmmoFor(w)) {
      Sfx.noAmmo();
      this.fireCooldown = 0.2;
      return;
    }
    this.fireCooldown = w.rate;
    this.weaponAnim.firing = true;
    this.weaponAnim.t = 0;
    p.consumeAmmo(w);

    if (w.hitscan) {
      const shots = w.pellets || 1;
      for (let i = 0; i < shots; i++) {
        const spread = (w.spread || 0) * (Math.random() - 0.5) * 2;
        this.hitscan(p.angle + spread, w.damage);
      }
      if (w.melee) Sfx.punch();
      else if (w.id === "shotgun") Sfx.shotgun();
      else if (w.id === "chaingun") Sfx.chaingun();
      else Sfx.pistol();
    } else {
      // projectile weapon
      const splash = w.splash || 0;
      this.spawnProjectile(w.projectile, p.x + Math.cos(p.angle) * 0.4, p.y + Math.sin(p.angle) * 0.4,
        p.angle, w.projectile === "rocket" ? 8 : 12, w.damage, null, splash);
      if (w.id === "launcher") Sfx.rocket();
      else Sfx.plasma();
    }
  }

  // Hitscan: march a ray; first enemy hit before a wall takes damage.
  hitscan(angle, damage) {
    const p = this.player;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const maxDist = 20;
    const step = 0.05;
    let best = null, bestDist = Infinity;
    // find nearest enemy along the ray (approximate by distance to line)
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const ex = e.x - p.x, ey = e.y - p.y;
      const proj = ex * dx + ey * dy;
      if (proj <= 0 || proj > maxDist) continue;
      const perp = Math.abs(ex * dy - ey * dx);
      if (perp < e.radius + 0.15 && proj < bestDist) {
        // ensure no wall between player and that point
        if (hasLineOfSight(this.level, p.x, p.y, e.x, e.y)) {
          best = e; bestDist = proj;
        }
      }
    }
    // is there a wall closer than the enemy? march to check
    let wallDist = maxDist;
    for (let d = 0; d < maxDist; d += step) {
      const mx = Math.floor(p.x + dx * d), my = Math.floor(p.y + dy * d);
      if (mx < 0 || my < 0 || mx >= this.level.w || my >= this.level.h) { wallDist = d; break; }
      const cell = this.level.walls[my * this.level.w + mx];
      if (cell > 0) {
        const door = this.level.doorMap.get(mx + "," + my);
        if (!door || door.open < 0.85) { wallDist = d; break; }
      }
    }
    if (best && bestDist <= wallDist) {
      best.hurt(damage, this);
    }
  }

  // Space / use: open doors (and trigger exit) in front of the player.
  useAction() {
    const p = this.player;
    if (this.useCooldown > 0) return;
    this.useCooldown = 0.3;
    const cx = Math.floor(p.x + Math.cos(p.angle) * 0.8);
    const cy = Math.floor(p.y + Math.sin(p.angle) * 0.8);
    const door = this.level.doorMap.get(cx + "," + cy);
    if (!door) return;
    if (door.exit) {
      Sfx.exit();
      this.victory();
      return;
    }
    if (door.key && !p.keys[door.key]) {
      Sfx.doorLocked();
      this.message(`You need the ${door.key.toUpperCase()} keycard`);
      return;
    }
    if (door.state === "closed") {
      door.state = "opening";
      Sfx.doorOpen();
    } else if (door.state === "open") {
      door.state = "closing";
    }
  }

  victory() {
    this.state = STATE.VICTORY;
    const s = this.gameStats;
    this.ui.showVictory({
      level: this.level.name,
      kills: s.kills,
      total: s.totalEnemies,
      health: this.player.health,
      isFinal: this.levelIndex === LEVEL_COUNT - 1,
    });
  }

  switchWeapon(num) {
    const idx = num - 1;
    if (idx < 0 || idx >= WEAPONS.length) return;
    const w = WEAPONS[idx];
    if (!this.player.has[w.id]) return;
    if (this.player.weaponIndex !== idx) {
      this.player.weaponIndex = idx;
      Sfx.switchWeapon();
    }
  }

  // ---- Update ----

  update(dt) {
    if (this.state !== STATE.PLAY) return;
    const p = this.player;

    // timers
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.useCooldown > 0) this.useCooldown -= dt;
    if (p.painFlash > 0) p.painFlash = Math.max(0, p.painFlash - dt * 2);
    if (p.pickupFlash > 0) p.pickupFlash = Math.max(0, p.pickupFlash - dt * 3);

    // pending weapon switch (from pickups)
    if (p.pendingWeapon !== null) {
      this.player.weaponIndex = p.pendingWeapon;
      p.pendingWeapon = null;
    }

    // movement
    const baseSpeed = (this.input.run ? 3.4 : 2.2) * dt;
    p.move(this.level, this.input.forward * baseSpeed, this.input.strafe * baseSpeed, dt);
    // turning: keyboard + mouse
    p.rotate(this.input.turn * 2.6 * dt + this.input.mouseDX * 0.0025);
    this.input.mouseDX = 0;

    // firing
    if (this.input.fire) {
      const w = p.weapon;
      if (w.auto || !this._firedThisPress) {
        this.fireWeapon();
        this._firedThisPress = true;
      }
    } else {
      this._firedThisPress = false;
    }

    if (this.input.use) { this.useAction(); this.input.use = false; }

    // weapon animation
    if (this.weaponAnim.firing) {
      this.weaponAnim.t += dt;
      const set = this.sprites.weapons[p.weapon.id];
      if (this.weaponAnim.t > set.fire.length * this.weaponAnim.frameTime) {
        this.weaponAnim.firing = false;
      }
    }

    // doors animate
    for (const d of this.level.doors) {
      if (d.state === "opening") {
        d.open = Math.min(1, d.open + dt * 1.6);
        if (d.open >= 1) { d.state = "open"; d.timer = 4; }
      } else if (d.state === "open") {
        d.timer -= dt;
        // auto-close if nothing standing in the doorway
        if (d.timer <= 0 && !this.entityInCell(d.x, d.y)) d.state = "closing";
      } else if (d.state === "closing") {
        d.open = Math.max(0, d.open - dt * 1.6);
        if (d.open <= 0) d.state = "closed";
      }
    }

    // entities
    for (const e of this.enemies) e.update(dt, this);
    for (const pk of this.pickups) pk.update(dt, this);
    for (const pr of this.projectiles) pr.update(dt, this);
    for (const ef of this.effects) ef.update(dt);
    this.projectiles = this.projectiles.filter((p) => p.alive);
    this.effects = this.effects.filter((e) => e.alive);

    // remove fully-decayed corpses? keep them as decoration (depth-sorted)
    // death check
    if (!p.alive && this.state === STATE.PLAY) {
      this.state = STATE.DEAD;
      Sfx.death();
      this.ui.showGameOver();
    }

    // message fade
    for (const m of this.messages) m.t += dt;
    this.messages = this.messages.filter((m) => m.t < 4);
  }

  entityInCell(cx, cy) {
    const p = this.player;
    if (Math.floor(p.x) === cx && Math.floor(p.y) === cy) return true;
    for (const e of this.enemies) {
      if (e.alive && Math.floor(e.x) === cx && Math.floor(e.y) === cy) return true;
    }
    return false;
  }

  // ---- Render ----

  render() {
    // gather visible sprites: enemies (incl. corpses), pickups, projectiles, effects
    const sprites = [];
    for (const e of this.enemies) sprites.push(e);
    for (const pk of this.pickups) if (pk.alive) sprites.push(pk);
    for (const pr of this.projectiles) sprites.push(pr);
    for (const ef of this.effects) sprites.push(ef);

    this.renderer.renderWorld(this.player, this.level, sprites);

    const ctx = this.canvas.getContext("2d");
    this.hud.drawWeapon(this.player, this.weaponAnim);
    this.hud.drawFlashes(this.player);
    this.hud.drawCrosshair();
    this.hud.drawStatusBar(this.player, this.level, this.gameStats);
    if (this.showMap) this.hud.drawMinimap(this.player, this.level, this.enemies);

    this.ui.renderMessages(this.messages);
  }

  loop(time) {
    const dt = Math.min(0.05, (time - this.lastTime) / 1000 || 0);
    this.lastTime = time;
    this.update(dt);
    if (this.state === STATE.PLAY || this.state === STATE.PAUSE) this.render();
    requestAnimationFrame(this._boundLoop);
  }

  start() {
    initAudio();
    requestAnimationFrame(this._boundLoop);
  }
}

export { STATE };
