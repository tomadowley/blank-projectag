// Software raycasting renderer in the classic DOOM/Wolfenstein style:
//  - DDA grid raycast for textured walls
//  - per-column depth buffer (zbuffer) for sprite occlusion
//  - flat-shaded floor/ceiling with distance fog
//  - billboarded sprites (enemies, pickups, projectiles, effects) sorted by depth
//  - HUD weapon view model + status bar drawn on top
//
// The framebuffer is a single ImageData; we write 32-bit RGBA words via a
// Uint32Array view for speed.

import { TEX, FLATS } from "./assets/textures.js";

const FOV = Math.PI / 3; // 60 degrees

export class Renderer {
  constructor(canvas, textures, sprites) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.W = canvas.width;
    this.H = canvas.height;
    this.textures = textures;
    this.sprites = sprites;

    this.image = this.ctx.createImageData(this.W, this.H);
    this.buf32 = new Uint32Array(this.image.data.buffer);
    this.zbuffer = new Float32Array(this.W);

    // offscreen canvas for sampling sprite pixels
    this._tmp = document.createElement("canvas");
    this._tmpCtx = this._tmp.getContext("2d", { willReadFrequently: true });

    this.darkness = 1.0; // fog strength multiplier
  }

  // Distance-based shading factor (0..1).
  fog(dist) {
    const f = 1 - dist / 16;
    return Math.max(0.15, Math.min(1, f)) ;
  }

  // Apply a brightness factor to a packed RGBA color.
  static shade(c, f) {
    const r = (c & 0xff) * f;
    const g = ((c >> 8) & 0xff) * f;
    const b = ((c >> 16) & 0xff) * f;
    return (0xff << 24) | (b << 16) | (g << 8) | r;
  }

  renderWorld(player, level, sprites) {
    const { W, H, buf32, zbuffer } = this;
    const posX = player.x, posY = player.y;
    const dirX = Math.cos(player.angle), dirY = Math.sin(player.angle);
    // camera plane perpendicular to direction, scaled to FOV
    const planeLen = Math.tan(FOV / 2);
    const planeX = -dirY * planeLen, planeY = dirX * planeLen;

    const ceilColor = FLATS[level.ceil] || FLATS.ceil;
    const floorColor = FLATS[level.floor] || FLATS.floorDark;

    // --- Floor & ceiling (horizontal spans via per-row distance) ---
    const halfH = H / 2;
    for (let y = 0; y < H; y++) {
      const isFloor = y > halfH;
      // row distance from camera for this horizontal scanline
      const p = isFloor ? (y - halfH) : (halfH - y);
      const rowDist = p === 0 ? 1e6 : halfH / p;
      const f = this.fog(rowDist);
      const base = isFloor ? floorColor : ceilColor;
      const shaded = Renderer.shade(base, f);
      const rowStart = y * W;
      for (let x = 0; x < W; x++) buf32[rowStart + x] = shaded;
    }

    // --- Walls (one DDA ray per column) ---
    for (let x = 0; x < W; x++) {
      const cameraX = (2 * x) / W - 1;
      const rayX = dirX + planeX * cameraX;
      const rayY = dirY + planeY * cameraX;

      let mapX = Math.floor(posX);
      let mapY = Math.floor(posY);

      const deltaX = Math.abs(1 / rayX);
      const deltaY = Math.abs(1 / rayY);

      let stepX, stepY, sideDistX, sideDistY;
      if (rayX < 0) { stepX = -1; sideDistX = (posX - mapX) * deltaX; }
      else { stepX = 1; sideDistX = (mapX + 1 - posX) * deltaX; }
      if (rayY < 0) { stepY = -1; sideDistY = (posY - mapY) * deltaY; }
      else { stepY = 1; sideDistY = (mapY + 1 - posY) * deltaY; }

      let hit = 0, side = 0, tex = 0;
      let doorOffset = 0;
      let guard = 0;
      while (hit === 0 && guard++ < 64) {
        if (sideDistX < sideDistY) { sideDistX += deltaX; mapX += stepX; side = 0; }
        else { sideDistY += deltaY; mapY += stepY; side = 1; }
        if (mapX < 0 || mapY < 0 || mapX >= level.w || mapY >= level.h) { hit = 1; tex = 5; break; }
        const cell = level.walls[mapY * level.w + mapX];
        if (cell > 0) {
          const door = level.doorMap.get(mapX + "," + mapY);
          if (door) {
            // door recedes into wall as it opens; skip if fully open
            if (door.open >= 0.98) continue;
            doorOffset = door.open;
            tex = cell;
            hit = 1;
          } else {
            tex = cell;
            hit = 1;
          }
        }
      }

      // perpendicular distance (avoids fisheye)
      let perpDist;
      if (side === 0) perpDist = (sideDistX - deltaX);
      else perpDist = (sideDistY - deltaY);
      if (perpDist < 0.0001) perpDist = 0.0001;
      zbuffer[x] = perpDist;

      const lineHeight = Math.floor(H / perpDist);
      let drawStart = Math.floor(-lineHeight / 2 + halfH);
      let drawEnd = Math.floor(lineHeight / 2 + halfH);
      const clampedStart = Math.max(0, drawStart);
      const clampedEnd = Math.min(H - 1, drawEnd);

      // texture x coordinate
      let wallX;
      if (side === 0) wallX = posY + perpDist * rayY;
      else wallX = posX + perpDist * rayX;
      wallX -= Math.floor(wallX);
      // doors slide: shift the texture sampling by openness
      let texX = Math.floor(wallX * TEX);
      if (doorOffset > 0) {
        texX = Math.floor((wallX + doorOffset) * TEX) % TEX;
      }
      if ((side === 0 && rayX > 0) || (side === 1 && rayY < 0)) texX = TEX - texX - 1;

      const texture = this.textures[tex] || this.textures[5];
      const f = this.fog(perpDist) * (side === 1 ? 0.7 : 1.0);

      const step = TEX / lineHeight;
      let texPos = (clampedStart - halfH + lineHeight / 2) * step;
      for (let y = clampedStart; y <= clampedEnd; y++) {
        const texY = Math.min(TEX - 1, Math.max(0, texPos | 0));
        texPos += step;
        const c = texture[texY * TEX + texX];
        buf32[y * W + x] = Renderer.shade(c, f);
      }
    }

    // --- Sprites (billboarded, depth-sorted back-to-front) ---
    this.renderSprites(player, sprites, dirX, dirY, planeX, planeY);

    this.ctx.putImageData(this.image, 0, 0);
  }

  renderSprites(player, sprites, dirX, dirY, planeX, planeY) {
    const { W, H, buf32, zbuffer } = this;
    const posX = player.x, posY = player.y;

    // compute distance and sort
    const list = sprites.map((s) => ({
      s,
      dist: (posX - s.x) ** 2 + (posY - s.y) ** 2,
    }));
    list.sort((a, b) => b.dist - a.dist);

    const invDet = 1.0 / (planeX * dirY - dirX * planeY);

    for (const { s } of list) {
      const canvas = s.getSprite();
      if (!canvas) continue;
      const spriteX = s.x - posX;
      const spriteY = s.y - posY;

      const transformX = invDet * (dirY * spriteX - dirX * spriteY);
      const transformY = invDet * (-planeY * spriteX + planeX * spriteY);
      if (transformY <= 0.05) continue; // behind camera

      const spriteScreenX = Math.floor((W / 2) * (1 + transformX / transformY));

      const scale = s.scale || 1;
      const vMove = s.vMove || 0; // vertical offset in pixels (for floor pickups)
      const spriteHeight = Math.abs(Math.floor(H / transformY)) * scale;
      const spriteWidth = spriteHeight; // square sprites

      const vMoveScreen = Math.floor(vMove / transformY);
      const centerY = H / 2 + vMoveScreen;

      let drawStartY = Math.floor(centerY - spriteHeight / 2);
      let drawEndY = Math.floor(centerY + spriteHeight / 2);
      let drawStartX = Math.floor(spriteScreenX - spriteWidth / 2);
      let drawEndX = Math.floor(spriteScreenX + spriteWidth / 2);

      const clipStartX = Math.max(0, drawStartX);
      const clipEndX = Math.min(W - 1, drawEndX);
      const clipStartY = Math.max(0, drawStartY);
      const clipEndY = Math.min(H - 1, drawEndY);
      if (clipStartX > clipEndX || clipStartY > clipEndY) continue;

      // read sprite pixels once
      const sw = canvas.width, sh = canvas.height;
      this._tmp.width = sw; this._tmp.height = sh;
      this._tmpCtx.clearRect(0, 0, sw, sh);
      this._tmpCtx.drawImage(canvas, 0, 0);
      const sdata = this._tmpCtx.getImageData(0, 0, sw, sh).data;

      const f = this.fog(transformY);
      const flash = s.flash ? 1.6 : 1.0;

      for (let x = clipStartX; x <= clipEndX; x++) {
        if (transformY >= zbuffer[x]) continue; // occluded by wall
        const texX = Math.floor(((x - drawStartX) * sw) / spriteWidth);
        if (texX < 0 || texX >= sw) continue;
        for (let y = clipStartY; y <= clipEndY; y++) {
          const texY = Math.floor(((y - drawStartY) * sh) / spriteHeight);
          if (texY < 0 || texY >= sh) continue;
          const si = (texY * sw + texX) * 4;
          const a = sdata[si + 3];
          if (a < 128) continue;
          let r = sdata[si], g = sdata[si + 1], b = sdata[si + 2];
          r = Math.min(255, r * f * flash);
          g = Math.min(255, g * f * flash);
          b = Math.min(255, b * f * flash);
          buf32[y * W + x] = (0xff << 24) | (b << 16) | (g << 8) | r;
        }
      }
    }
  }
}

export { FOV };
