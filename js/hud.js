// HUD drawn directly to the main 2D canvas on top of the raycast framebuffer:
//  - weapon view model (with fire animation + bob)
//  - bottom status bar: health, armor, ammo, weapon name, keys, face
//  - full-screen pain/pickup color flashes
//  - optional minimap overlay (Tab)

import { WEAPONS } from "./player.js";

export class HUD {
  constructor(ctx, W, H, sprites) {
    this.ctx = ctx;
    this.W = W;
    this.H = H;
    this.sprites = sprites;
  }

  drawFlashes(player) {
    const ctx = this.ctx;
    if (player.painFlash > 0) {
      ctx.fillStyle = `rgba(180,0,0,${player.painFlash * 0.45})`;
      ctx.fillRect(0, 0, this.W, this.H);
    }
    if (player.pickupFlash > 0) {
      ctx.fillStyle = `rgba(220,200,80,${player.pickupFlash * 0.35})`;
      ctx.fillRect(0, 0, this.W, this.H);
    }
  }

  drawWeapon(player, weaponAnim) {
    const ctx = this.ctx;
    const w = player.weapon;
    const set = this.sprites.weapons[w.id];
    if (!set) return;
    let frame = set.idle;
    if (weaponAnim.firing && set.fire.length) {
      const i = Math.min(set.fire.length - 1, Math.floor(weaponAnim.t / (weaponAnim.frameTime)));
      frame = set.fire[i] || set.idle;
    }
    // weapon bob from movement + fire kick
    const bobX = Math.sin(player.bob) * 6;
    const bobY = Math.abs(Math.cos(player.bob)) * 5 + (weaponAnim.firing ? 6 : 0);
    const barH = 60;
    const scale = this.H / 200; // weapon sprites authored at 160 tall
    const dw = frame.width * scale;
    const dh = frame.height * scale;
    const dx = (this.W - dw) / 2 + bobX;
    const dy = this.H - barH - dh + bobY + 8;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(frame, dx, dy, dw, dh);
  }

  drawStatusBar(player, level, gameStats) {
    const ctx = this.ctx;
    const barH = 58;
    const y = this.H - barH;
    // bar background
    ctx.fillStyle = "#161210";
    ctx.fillRect(0, y, this.W, barH);
    ctx.fillStyle = "#2a2018";
    ctx.fillRect(0, y, this.W, 3);

    ctx.textBaseline = "middle";
    const midY = y + barH / 2;

    const numColor = (v, lo) => (v <= lo ? "#e84030" : "#e8b04a");

    // Health
    this.label("HEALTH", 16, y + 12);
    ctx.fillStyle = numColor(player.health, 25);
    ctx.font = "bold 30px 'Courier New', monospace";
    ctx.textAlign = "left";
    ctx.fillText(`${player.health}%`, 16, midY + 6);

    // Armor
    this.label("ARMOR", 120, y + 12);
    ctx.fillStyle = "#5ab0e8";
    ctx.fillText(`${player.armor}%`, 120, midY + 6);

    // Weapon + ammo (center)
    const w = player.weapon;
    this.label("WEAPON", this.W / 2 - 60, y + 12);
    ctx.fillStyle = "#d8c8a0";
    ctx.font = "bold 18px 'Courier New', monospace";
    ctx.fillText(w.name, this.W / 2 - 60, midY - 4);
    ctx.font = "bold 26px 'Courier New', monospace";
    if (w.ammo) {
      ctx.fillStyle = numColor(player.ammo[w.ammo], 5);
      ctx.fillText(`${player.ammo[w.ammo]}`, this.W / 2 - 60, midY + 18);
    } else {
      ctx.fillStyle = "#7a6a48";
      ctx.fillText("--", this.W / 2 - 60, midY + 18);
    }

    // Keys (right of center)
    const keys = [["blue", "#3060ff"], ["yellow", "#e8d030"], ["red", "#e83030"]];
    let kx = this.W / 2 + 80;
    this.label("KEYS", kx, y + 12);
    for (const [k, col] of keys) {
      ctx.fillStyle = player.keys[k] ? col : "#333";
      ctx.fillRect(kx, midY - 4, 14, 20);
      ctx.strokeStyle = "#000";
      ctx.strokeRect(kx, midY - 4, 14, 20);
      kx += 20;
    }

    // Ammo totals + face (far right)
    const ax = this.W - 150;
    ctx.textAlign = "left";
    ctx.font = "12px 'Courier New', monospace";
    const ammos = [["BULL", "bullets"], ["SHEL", "shells"], ["RCKT", "rockets"], ["CELL", "cells"]];
    ammos.forEach(([lbl, key], i) => {
      ctx.fillStyle = "#7a6a48";
      ctx.fillText(lbl, ax, y + 12 + i * 11);
      ctx.fillStyle = "#d8c8a0";
      ctx.textAlign = "right";
      ctx.fillText(String(player.ammo[key]), ax + 60, y + 12 + i * 11);
      ctx.textAlign = "left";
    });

    // Face indicator
    this.drawFace(player, this.W - 64, midY);

    // Level name + kill count (top-right)
    ctx.textAlign = "right";
    ctx.font = "13px 'Courier New', monospace";
    ctx.fillStyle = "#9a8a60";
    ctx.fillText(`${level.name}  -  Kills ${gameStats.kills}/${gameStats.totalEnemies}`, this.W - 12, 18);
    ctx.textAlign = "left";
  }

  drawFace(player, cx, cy) {
    const ctx = this.ctx;
    const s = 36;
    ctx.fillStyle = "#9c5a2c";
    ctx.fillRect(cx - s / 2, cy - s / 2, s, s);
    // eyes
    ctx.fillStyle = player.alive ? "#fff" : "#400";
    ctx.fillRect(cx - 10, cy - 6, 6, 5);
    ctx.fillRect(cx + 4, cy - 6, 6, 5);
    ctx.fillStyle = "#000";
    const look = player.health > 50 ? 0 : 1;
    ctx.fillRect(cx - 9 + look, cy - 5, 2, 3);
    ctx.fillRect(cx + 5 + look, cy - 5, 2, 3);
    // mouth reflects health
    ctx.fillStyle = "#5a1a10";
    if (!player.alive) ctx.fillRect(cx - 8, cy + 6, 16, 3);
    else if (player.health > 60) ctx.fillRect(cx - 7, cy + 5, 14, 4);
    else if (player.health > 25) ctx.fillRect(cx - 6, cy + 7, 12, 3);
    else ctx.fillRect(cx - 4, cy + 8, 8, 2);
    // blood when hurt
    if (player.painFlash > 0) {
      ctx.fillStyle = "rgba(180,0,0,0.5)";
      ctx.fillRect(cx - s / 2, cy - s / 2, s, s / 2);
    }
  }

  label(text, x, y) {
    const ctx = this.ctx;
    ctx.fillStyle = "#7a6a48";
    ctx.font = "10px 'Courier New', monospace";
    ctx.textAlign = "left";
    ctx.fillText(text, x, y);
  }

  drawMinimap(player, level, enemies) {
    const ctx = this.ctx;
    const cell = 6;
    const mw = level.w * cell, mh = level.h * cell;
    const ox = this.W - mw - 12, oy = 30;
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = "#000";
    ctx.fillRect(ox - 2, oy - 2, mw + 4, mh + 4);
    for (let y = 0; y < level.h; y++) {
      for (let x = 0; x < level.w; x++) {
        const c = level.walls[y * level.w + x];
        if (c > 0) {
          const door = level.doorMap.get(x + "," + y);
          ctx.fillStyle = door ? "#8a5a2a" : "#555";
          ctx.fillRect(ox + x * cell, oy + y * cell, cell - 1, cell - 1);
        }
      }
    }
    // enemies
    for (const e of enemies) {
      if (!e.alive) continue;
      ctx.fillStyle = "#e83030";
      ctx.fillRect(ox + e.x * cell - 2, oy + e.y * cell - 2, 4, 4);
    }
    // player
    ctx.fillStyle = "#30e030";
    ctx.fillRect(ox + player.x * cell - 2, oy + player.y * cell - 2, 4, 4);
    ctx.strokeStyle = "#30e030";
    ctx.beginPath();
    ctx.moveTo(ox + player.x * cell, oy + player.y * cell);
    ctx.lineTo(ox + (player.x + Math.cos(player.angle) * 1.5) * cell,
               oy + (player.y + Math.sin(player.angle) * 1.5) * cell);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  drawCrosshair() {
    const ctx = this.ctx;
    const cx = this.W / 2, cy = (this.H - 58) / 2;
    ctx.strokeStyle = "rgba(220,210,160,0.6)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - 6, cy); ctx.lineTo(cx - 2, cy);
    ctx.moveTo(cx + 2, cy); ctx.lineTo(cx + 6, cy);
    ctx.moveTo(cx, cy - 6); ctx.lineTo(cx, cy - 2);
    ctx.moveTo(cx, cy + 2); ctx.lineTo(cx, cy + 6);
    ctx.stroke();
  }
}
