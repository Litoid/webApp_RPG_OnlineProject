// made by alienGraphs | client/src/render/IsoProjection.ts
import { MAP_SIZE, TOWN_SPAWN_TX, TOWN_SPAWN_TY, clampTile } from '@rpg/shared';

export interface ScreenPoint {
  x: number;
  y: number;
  depth: number;
}

export interface TileCoord {
  tx: number;
  ty: number;
}

// World-space unit vectors for dir8 (0=N, 1=NE, 2=E, 3=SE, 4=S, 5=SW, 6=W, 7=NW)
const WORLD_DIR_X: readonly number[] = [0, 0.7071, 1, 0.7071, 0, -0.7071, -1, -0.7071];
const WORLD_DIR_Y: readonly number[] = [-1, -0.7071, 0, 0.7071, 1, 0.7071, 0, -0.7071];

export class IsoProjection {
  camX = TOWN_SPAWN_TX;
  camY = TOWN_SPAWN_TY;
  yawRad = Math.PI / 4;
  zoom = 1.0;
  viewportW = 1280;
  viewportH = 720;

  private cosYaw = Math.cos(Math.PI / 4);
  private sinYaw = Math.sin(Math.PI / 4);
  private readonly tiltRatio = 0.56;
  private readonly baseTileSize = 36;

  setViewport(width: number, height: number): void {
    this.viewportW = Math.max(1, width);
    this.viewportH = Math.max(1, height);
  }

  setYaw(rad: number): void {
    this.yawRad = rad;
    this.cosYaw = Math.cos(rad);
    this.sinYaw = Math.sin(rad);
  }

  orbitYaw(deltaRad: number): void {
    this.setYaw(this.yawRad + deltaRad);
  }

  setZoom(nextZoom: number): void {
    this.zoom = Math.max(0.55, Math.min(2.2, nextZoom));
  }

  zoomBy(factor: number): void {
    this.setZoom(this.zoom * factor);
  }

  getTileScale(): number {
    const mobileBoost = this.viewportW <= 640 ? 0.92 : 1.0;
    return this.baseTileSize * this.zoom * mobileBoost;
  }

  followTarget(targetX: number, targetY: number, dtSec: number): void {
    const t = Math.min(1, dtSec * 8);
    this.camX += (targetX - this.camX) * t;
    this.camY += (targetY - this.camY) * t;
  }

  worldToScreen(wx: number, wy: number, wz: number, out: ScreenPoint): ScreenPoint {
    const dx = wx - this.camX;
    const dy = wy - this.camY;
    const rx = dx * this.cosYaw - dy * this.sinYaw;
    const ry = dx * this.sinYaw + dy * this.cosYaw;
    const scale = this.getTileScale();
    out.x = this.viewportW * 0.5 + rx * scale;
    out.y = this.viewportH * 0.52 + ry * scale * this.tiltRatio - wz * scale * 0.92;
    out.depth = ry;
    return out;
  }

  screenToWorld(sx: number, sy: number): { wx: number; wy: number } {
    const scale = this.getTileScale();
    const rx = (sx - this.viewportW * 0.5) / scale;
    const ry = (sy - this.viewportH * 0.52) / (scale * this.tiltRatio);
    const dx = rx * this.cosYaw + ry * this.sinYaw;
    const dy = -rx * this.sinYaw + ry * this.cosYaw;
    return {
      wx: this.camX + dx,
      wy: this.camY + dy,
    };
  }

  // ===== CAMERA-RELATIVE DIRECTION TRANSFORMS =====
  screenDirToWorldDir(sdx: number, sdy: number): { wx: number; wy: number } {
    const rx = sdx;
    const ry = sdy / this.tiltRatio;
    const wx = rx * this.cosYaw + ry * this.sinYaw;
    const wy = -rx * this.sinYaw + ry * this.cosYaw;
    const len = Math.hypot(wx, wy);
    if (len < 1e-5) return { wx: 0, wy: 0 };
    return { wx: wx / len, wy: wy / len };
  }

  worldVecToDir8(wx: number, wy: number): number {
    const angle = Math.atan2(wx, -wy);
    return ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8;
  }

  worldDirToScreenDir8(dir8: number): number {
    const idx = ((Math.round(dir8) % 8) + 8) % 8;
    const dx = WORLD_DIR_X[idx] ?? 0;
    const dy = WORLD_DIR_Y[idx] ?? 1;
    const rx = dx * this.cosYaw - dy * this.sinYaw;
    const ry = dx * this.sinYaw + dy * this.cosYaw;
    const angle = Math.atan2(-rx, ry);
    return ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8;
  }

  screenToTile(sx: number, sy: number): TileCoord | null {
    const world = this.screenToWorld(sx, sy);
    const tx = Math.floor(world.wx + 0.5);
    const ty = Math.floor(world.wy + 0.5);
    if (tx < 0 || ty < 0 || tx >= MAP_SIZE || ty >= MAP_SIZE) {
      return null;
    }
    return { tx, ty };
  }

  screenToClampedTile(sx: number, sy: number): TileCoord {
    const world = this.screenToWorld(sx, sy);
    return {
      tx: clampTile(Math.floor(world.wx + 0.5)),
      ty: clampTile(Math.floor(world.wy + 0.5)),
    };
  }
}
