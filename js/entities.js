// Entities: enemies (state-machine AI), pickups, projectiles, and transient
// effects (explosions). Each exposes x, y, and getSprite() so the renderer can
// billboard it. The game loop calls update(dt, world) on active entities.

import { Sfx } from "./assets/sound.js";

// Line-of-sight test against walls (and closed doors) using a stepping march.
function hasLineOfSight(level, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  const steps = Math.ceil(dist / 0.1);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const mx = Math.floor(x0 + dx * t);
    const my = Math.floor(y0 + dy * t);
    if (mx < 0 || my < 0 || mx >= level.w || my >= level.h) return false;
    const cell = level.walls[my * level.w + mx];
    if (cell > 0) {
      const door = level.doorMap.get(mx + "," + my);
      if (!door || door.open < 0.85) return false;
    }
  }
  return true;
}

const ENEMY_STATS = {
  imp:     { hp: 60,  speed: 1.4, range: 0.0, attackRate: 1.4, damage: 14, projectile: "fireball",  pspeed: 5,  score: 100, melee: false, sightSound: true },
  soldier: { hp: 30,  speed: 1.6, range: 0.0, attackRate: 1.1, damage: 10, hitscan: true,            score: 60,  melee: false, sightSound: true },
  baron:   { hp: 350, speed: 1.1, range: 0.0, attackRate: 1.6, damage: 24, projectile: "baronball", pspeed: 6,  score: 500, melee: true,  meleeDamage: 30, sightSound: true },
};

export class Enemy {
  constructor(kind, x, y, spriteSet) {
    this.kind = kind;
    this.x = x; this.y = y;
    this.spr = spriteSet[kind];
    const st = ENEMY_STATS[kind];
    this.stats = st;
    this.hp = st.hp;
    this.state = "idle"; // idle | chase | attack | pain | dead
    this.alive = true;
    this.radius = 0.3;
    this.animTime = 0;
    this.attackCooldown = 0;
    this.painTimer = 0;
    this.dieTimer = 0;
    this.dieFrame = 0;
    this.flash = false;
    this.scale = 1.0;
    this.vMove = 0;
    this.hasSeen = false;
    this.attackWindup = 0;
  }

  getSprite() {
    if (this.state === "dead") {
      const df = this.spr.die;
      return df[Math.min(df.length - 1, this.dieFrame)] || this.spr.dead;
    }
    if (this.state === "pain") return this.spr.pain;
    if (this.state === "attack" && this.attackWindup > 0.0) return this.spr.attack;
    if (this.state === "chase") {
      const frame = Math.floor(this.animTime * 6) % this.spr.walk.length;
      return this.spr.walk[frame];
    }
    return this.spr.idle;
  }

  hurt(amount, world) {
    if (!this.alive) return;
    this.hp -= amount;
    if (this.hp <= 0) {
      this.die(world);
    } else {
      // chance to flinch
      if (Math.random() < 0.4) { this.state = "pain"; this.painTimer = 0.18; }
      if (!this.hasSeen) { this.hasSeen = true; this.state = "chase"; }
      Sfx.enemyPain();
    }
  }

  die(world) {
    this.alive = false;
    this.state = "dead";
    this.dieTimer = 0;
    this.dieFrame = 0;
    Sfx.enemyDie();
    world.onEnemyKilled(this);
  }

  update(dt, world) {
    this.animTime += dt;
    if (this.state === "dead") {
      this.dieTimer += dt;
      this.dieFrame = Math.min(this.spr.die.length - 1, Math.floor(this.dieTimer / 0.12));
      return;
    }
    if (!this.alive) return;

    const player = world.player;
    const dx = player.x - this.x, dy = player.y - this.y;
    const distToPlayer = Math.hypot(dx, dy);
    const sees = player.alive && distToPlayer < 14 && hasLineOfSight(world.level, this.x, this.y, player.x, player.y);

    if (this.painTimer > 0) {
      this.painTimer -= dt;
      if (this.painTimer <= 0) this.state = this.hasSeen ? "chase" : "idle";
      return;
    }

    if (this.state === "idle") {
      if (sees) {
        this.state = "chase";
        if (!this.hasSeen && this.stats.sightSound) Sfx.enemySight();
        this.hasSeen = true;
      }
      return;
    }

    // chase / attack logic
    if (this.attackCooldown > 0) this.attackCooldown -= dt;
    if (this.attackWindup > 0) {
      this.attackWindup -= dt;
      if (this.attackWindup <= 0) this.performAttack(world, dx, dy, distToPlayer);
      return;
    }

    const meleeReach = this.stats.melee && distToPlayer < 1.2;
    if (sees && this.attackCooldown <= 0 && (meleeReach || !this.stats.melee)) {
      // begin attack: brief windup then fire
      this.state = "attack";
      this.attackWindup = 0.25;
      this.attackCooldown = this.stats.attackRate;
      return;
    }

    // move toward player
    if (sees || this.hasSeen) {
      this.state = "chase";
      const ux = dx / (distToPlayer || 1), uy = dy / (distToPlayer || 1);
      const sp = this.stats.speed * dt;
      const nx = this.x + ux * sp, ny = this.y + uy * sp;
      // separate-axis collision against walls + other enemies
      if (this.canMove(world, nx, this.y)) this.x = nx;
      if (this.canMove(world, this.x, ny)) this.y = ny;
    }
  }

  performAttack(world, dx, dy, dist) {
    this.state = "chase";
    const player = world.player;
    if (!player.alive) return;
    if (!hasLineOfSight(world.level, this.x, this.y, player.x, player.y)) return;
    const st = this.stats;
    if (st.melee && dist < 1.5) {
      player.damage(st.meleeDamage || st.damage);
      Sfx.punch();
      return;
    }
    if (st.hitscan) {
      // instant hit with slight miss chance scaling by distance
      if (Math.random() < Math.max(0.35, 1 - dist / 16)) player.damage(st.damage);
      Sfx.enemyShoot();
      return;
    }
    if (st.projectile) {
      const ang = Math.atan2(dy, dx);
      world.spawnProjectile(st.projectile, this.x, this.y, ang, st.pspeed, st.damage, this);
      Sfx.enemyShoot();
    }
  }

  canMove(world, nx, ny) {
    const r = this.radius;
    const level = world.level;
    for (const [cx, cy] of [[nx - r, ny - r], [nx + r, ny - r], [nx - r, ny + r], [nx + r, ny + r]]) {
      const mx = Math.floor(cx), my = Math.floor(cy);
      if (mx < 0 || my < 0 || mx >= level.w || my >= level.h) return false;
      const cell = level.walls[my * level.w + mx];
      if (cell > 0) {
        const door = level.doorMap.get(mx + "," + my);
        if (!door || door.open < 0.85) return false;
      }
    }
    return true;
  }
}

const PICKUP_DEF = {
  health:    { sprite: "health",    apply: (p) => p.addHealth(25),      msg: "Picked up a medikit" },
  stim:      { sprite: "stim",      apply: (p) => p.addHealth(10),      msg: "Picked up a stimpack" },
  armor:     { sprite: "armor",     apply: (p) => p.addArmor(50, 100),  msg: "Picked up armor" },
  armorblue: { sprite: "armorblue", apply: (p) => p.addArmor(100, 200), msg: "Picked up mega armor!" },
  clip:      { sprite: "clip",      apply: (p) => p.addAmmo("bullets", 20), msg: "Picked up a clip" },
  shells:    { sprite: "shells",    apply: (p) => p.addAmmo("shells", 8),   msg: "Picked up shells" },
  rockets:   { sprite: "rockets",   apply: (p) => p.addAmmo("rockets", 5),  msg: "Picked up rockets" },
  cells:     { sprite: "cells",     apply: (p) => p.addAmmo("cells", 40),   msg: "Picked up an energy cell" },
  keyblue:   { sprite: "keyblue",   apply: (p) => { p.keys.blue = true; return true; },   msg: "Picked up the BLUE keycard", weapon: false },
  keyyellow: { sprite: "keyyellow", apply: (p) => { p.keys.yellow = true; return true; }, msg: "Picked up the YELLOW keycard" },
  keyred:    { sprite: "keyred",    apply: (p) => { p.keys.red = true; return true; },    msg: "Picked up the RED keycard" },
  shotgun:   { sprite: "shotgun",   apply: (p) => { p.giveWeapon("shotgun"); p.addAmmo("shells", 8); return true; }, msg: "Got the SHOTGUN!", weapon: true },
  chaingun:  { sprite: "chaingun",  apply: (p) => { p.giveWeapon("chaingun"); p.addAmmo("bullets", 40); return true; }, msg: "Got the CHAINGUN!", weapon: true },
  launcher:  { sprite: "launcher",  apply: (p) => { p.giveWeapon("launcher"); p.addAmmo("rockets", 5); return true; }, msg: "Got the ROCKET LAUNCHER!", weapon: true },
  plasma:    { sprite: "plasma",    apply: (p) => { p.giveWeapon("plasma"); p.addAmmo("cells", 40); return true; }, msg: "Got the PLASMA RIFLE!", weapon: true },
};

export class Pickup {
  constructor(kind, x, y, spriteSet) {
    this.kind = kind;
    this.x = x; this.y = y;
    this.def = PICKUP_DEF[kind];
    this.sprite = spriteSet[this.def.sprite];
    this.alive = true;
    this.scale = 0.5;
    this.vMove = 64; // float a bit above the floor
    this.bob = Math.random() * 6;
  }

  getSprite() { return this.alive ? this.sprite : null; }

  update(dt, world) {
    if (!this.alive) return;
    this.bob += dt * 3;
    this.vMove = 64 + Math.sin(this.bob) * 6;
    const p = world.player;
    const d2 = (p.x - this.x) ** 2 + (p.y - this.y) ** 2;
    if (d2 < 0.36) {
      const took = this.def.apply(p);
      if (took !== false) {
        this.alive = false;
        if (this.def.weapon) Sfx.pickupWeapon(); else Sfx.pickup();
        world.message(this.def.msg);
        p.pickupFlash = 0.3;
      }
    }
  }
}

export class Projectile {
  constructor(kind, x, y, angle, speed, damage, owner, spriteSet, splash) {
    this.kind = kind;
    this.x = x; this.y = y;
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.damage = damage;
    this.owner = owner; // the entity that fired it (null = player)
    this.sprite = spriteSet[kind];
    this.alive = true;
    this.scale = 0.4;
    this.vMove = 16;
    this.splash = splash || 0;
    this.life = 5;
  }

  getSprite() { return this.alive ? this.sprite : null; }

  update(dt, world) {
    if (!this.alive) return;
    this.life -= dt;
    if (this.life <= 0) { this.alive = false; return; }
    const steps = 3;
    for (let i = 0; i < steps; i++) {
      this.x += (this.vx * dt) / steps;
      this.y += (this.vy * dt) / steps;
      if (this.hitCheck(world)) return;
    }
  }

  hitCheck(world) {
    const level = world.level;
    const mx = Math.floor(this.x), my = Math.floor(this.y);
    if (mx < 0 || my < 0 || mx >= level.w || my >= level.h) { this.explode(world); return true; }
    const cell = level.walls[my * level.w + mx];
    if (cell > 0) {
      const door = level.doorMap.get(mx + "," + my);
      if (!door || door.open < 0.85) { this.explode(world); return true; }
    }
    // entity collisions
    if (this.owner === null) {
      // player projectile -> enemies
      for (const e of world.enemies) {
        if (!e.alive) continue;
        if ((e.x - this.x) ** 2 + (e.y - this.y) ** 2 < 0.2) {
          if (this.splash > 0) this.explode(world);
          else { e.hurt(this.damage, world); this.alive = false; }
          return true;
        }
      }
    } else {
      // enemy projectile -> player
      const p = world.player;
      if (p.alive && (p.x - this.x) ** 2 + (p.y - this.y) ** 2 < 0.2) {
        p.damage(this.damage);
        this.alive = false;
        if (this.splash > 0) this.explode(world);
        return true;
      }
    }
    return false;
  }

  explode(world) {
    this.alive = false;
    if (this.splash > 0) {
      world.spawnExplosion(this.x, this.y);
      Sfx.explosion();
      // radius damage to enemies (and player if from player too-close)
      for (const e of world.enemies) {
        if (!e.alive) continue;
        const d = Math.hypot(e.x - this.x, e.y - this.y);
        if (d < this.splash) e.hurt(Math.floor(this.damage * (1 - d / this.splash)), world);
      }
      const p = world.player;
      const dp = Math.hypot(p.x - this.x, p.y - this.y);
      if (dp < this.splash) p.damage(Math.floor(this.damage * 0.5 * (1 - dp / this.splash)));
    } else if (this.kind !== "rocket") {
      Sfx.hitWall();
    }
  }
}

export class Effect {
  constructor(x, y, frames) {
    this.x = x; this.y = y;
    this.frames = frames;
    this.t = 0;
    this.alive = true;
    this.scale = 0.7;
    this.vMove = 0;
  }
  getSprite() {
    const i = Math.floor(this.t / 0.05);
    if (i >= this.frames.length) return null;
    return this.frames[i];
  }
  update(dt) {
    this.t += dt;
    if (this.t / 0.05 >= this.frames.length) this.alive = false;
  }
}

export { ENEMY_STATS, PICKUP_DEF, hasLineOfSight };
