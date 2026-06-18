// Player state: position, facing, health/armor, inventory, weapons, keys.
// Movement and collision are resolved against the level wall grid + closed doors.

export const WEAPONS = [
  { id: "fist",     name: "Fist",            ammo: null,     damage: 12, rate: 0.35, auto: false, hitscan: true,  melee: true },
  { id: "pistol",   name: "Pistol",          ammo: "bullets", damage: 10, rate: 0.28, auto: false, hitscan: true,  spread: 0.02 },
  { id: "shotgun",  name: "Shotgun",         ammo: "shells",  damage: 8,  rate: 0.8,  auto: false, hitscan: true,  pellets: 7, spread: 0.12 },
  { id: "chaingun", name: "Chaingun",        ammo: "bullets", damage: 9,  rate: 0.11, auto: true,  hitscan: true,  spread: 0.05 },
  { id: "launcher", name: "Rocket Launcher", ammo: "rockets", damage: 80, rate: 0.9,  auto: false, hitscan: false, projectile: "rocket", splash: 2.2 },
  { id: "plasma",   name: "Plasma Rifle",    ammo: "cells",   damage: 18, rate: 0.1,  auto: true,  hitscan: false, projectile: "plasma" },
];

const AMMO_MAX = { bullets: 200, shells: 50, rockets: 50, cells: 300 };

export class Player {
  constructor() {
    this.reset();
  }

  reset() {
    this.x = 1.5;
    this.y = 1.5;
    this.angle = 0;
    this.health = 100;
    this.armor = 0;
    this.maxHealth = 100;
    this.alive = true;
    this.radius = 0.25;

    this.ammo = { bullets: 50, shells: 0, rockets: 0, cells: 0 };
    this.has = { fist: true, pistol: true, shotgun: false, chaingun: false, launcher: false, plasma: false };
    this.keys = { blue: false, yellow: false, red: false };
    this.weaponIndex = 1; // pistol
    this.pendingWeapon = null;

    this.bob = 0;
    this.painFlash = 0;
    this.pickupFlash = 0;
  }

  // Carry health/weapons/keys-cleared between levels (keys reset each level).
  carryOver() {
    this.keys = { blue: false, yellow: false, red: false };
    this.alive = true;
    if (this.health <= 0) this.health = 100;
  }

  get weapon() { return WEAPONS[this.weaponIndex]; }

  spawn(level) {
    this.x = level.start.x;
    this.y = level.start.y;
    this.angle = 0;
  }

  canMoveTo(level, nx, ny) {
    const r = this.radius;
    // sample the four corners of the player's bounding box
    for (const [cx, cy] of [[nx - r, ny - r], [nx + r, ny - r], [nx - r, ny + r], [nx + r, ny + r]]) {
      const mx = Math.floor(cx), my = Math.floor(cy);
      if (mx < 0 || my < 0 || mx >= level.w || my >= level.h) return false;
      const cell = level.walls[my * level.w + mx];
      if (cell > 0) {
        const door = level.doorMap.get(mx + "," + my);
        if (!door || door.open < 0.85) return false; // closed/closing door blocks
      }
    }
    return true;
  }

  move(level, forward, strafe, dt) {
    if (!this.alive) return;
    const speed = forward;
    const dx = Math.cos(this.angle), dy = Math.sin(this.angle);
    // strafe vector is perpendicular
    const sx = Math.cos(this.angle + Math.PI / 2), sy = Math.sin(this.angle + Math.PI / 2);

    let moveX = dx * speed + sx * strafe;
    let moveY = dy * speed + sy * strafe;

    // axis-separated collision so we can slide along walls
    if (this.canMoveTo(level, this.x + moveX, this.y)) this.x += moveX;
    if (this.canMoveTo(level, this.x, this.y + moveY)) this.y += moveY;

    if (forward !== 0 || strafe !== 0) this.bob += dt * 9;
  }

  rotate(da) { this.angle += da; }

  addAmmo(type, amount) {
    if (!(type in this.ammo)) return false;
    if (this.ammo[type] >= AMMO_MAX[type]) return false;
    this.ammo[type] = Math.min(AMMO_MAX[type], this.ammo[type] + amount);
    return true;
  }

  addHealth(amount, max = 100) {
    if (this.health >= max) return false;
    this.health = Math.min(max, this.health + amount);
    return true;
  }

  addArmor(amount, max = 100) {
    if (this.armor >= max) return false;
    this.armor = Math.min(max, this.armor + amount);
    return true;
  }

  giveWeapon(id) {
    const had = this.has[id];
    this.has[id] = true;
    // auto-switch to a newly acquired weapon
    const idx = WEAPONS.findIndex((w) => w.id === id);
    if (idx >= 0) this.pendingWeapon = idx;
    return !had;
  }

  damage(amount) {
    if (!this.alive) return;
    // armor absorbs 1/3 of damage in classic DOOM fashion
    if (this.armor > 0) {
      const absorbed = Math.min(this.armor, Math.floor(amount / 3));
      this.armor -= absorbed;
      amount -= absorbed;
    }
    this.health -= amount;
    this.painFlash = 1;
    if (this.health <= 0) {
      this.health = 0;
      this.alive = false;
    }
  }

  hasAmmoFor(weapon) {
    if (!weapon.ammo) return true;
    return this.ammo[weapon.ammo] > 0;
  }

  consumeAmmo(weapon, n = 1) {
    if (!weapon.ammo) return;
    this.ammo[weapon.ammo] = Math.max(0, this.ammo[weapon.ammo] - n);
  }
}
