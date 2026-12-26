// made by alienGraphs | client/src/render/IsometricScene.ts
import {
  MAP_ID,
  MAP_SIZE,
  SAFE_ZONE_MAX,
  SAFE_ZONE_MIN,
  TOWN_SPAWN_TX,
  TOWN_SPAWN_TY,
} from '@rpg/shared';
import type { ClientEntity } from '../net/WorldStateStore.js';
import type { AssetManifest } from './AssetManifest.js';
import { BillboardSprites } from './BillboardSprites.js';
import { CombatVfxLayer } from './CombatVfxLayer.js';
import { IsoProjection, type ScreenPoint, type TileCoord } from './IsoProjection.js';
import { getSelfWorldPos, getStoreMapId, type RenderStoreView } from './RenderStoreView.js';
import {
  drawSafeZonePillars,
  drawStarhavenAetherCore,
  drawTerrainTileDetails,
} from './SceneDiorama.js';
import { bindSceneInputs } from './SceneInput.js';
import {
  drawPlayerLanternAndVignette,
  drawTwilightMapProps,
  drawTwilightSky,
  getTwilightTileColor,
  isVaultWallTile,
} from './TwilightMaps.js';
import { WakeChannelingOverlay } from './WakeChannelingOverlay.js';
import { drawMapWalls } from './WallRenderer.js';

export interface SceneTapEvent {
  sx: number;
  sy: number;
  tile: TileCoord;
  entity: ClientEntity | null;
}

interface PollenParticle {
  wx: number;
  wy: number;
  wz: number;
  speed: number;
  phase: number;
}

// ===== ISOMETRIC SCENE =====
export class IsometricScene {
  readonly canvas: HTMLCanvasElement;
  readonly proj: IsoProjection;
  readonly billboards: BillboardSprites;
  readonly vfx: CombatVfxLayer;
  readonly wakeOverlay: WakeChannelingOverlay;

  private readonly ctx: CanvasRenderingContext2D;
  private readonly store: RenderStoreView;
  private readonly pollen: PollenParticle[] = [];
  private readonly pt: ScreenPoint = { x: 0, y: 0, depth: 0 };
  private readonly pA: ScreenPoint = { x: 0, y: 0, depth: 0 };
  private readonly pB: ScreenPoint = { x: 0, y: 0, depth: 0 };
  private readonly pC: ScreenPoint = { x: 0, y: 0, depth: 0 };
  private readonly pD: ScreenPoint = { x: 0, y: 0, depth: 0 };

  private onTap: ((ev: SceneTapEvent) => void) | null = null;
  private onLongPress: ((ev: SceneTapEvent) => void) | null = null;
  private onAimMove: ((tx: number, ty: number) => void) | null = null;
  private onCancelAim: (() => void) | null = null;
  private hitTestEntity: ((sx: number, sy: number) => ClientEntity | null) | null = null;
  private rafId = 0;
  private lastFrameMs = 0;
  private animTimeMs = 0;
  private running = false;
  private deathActive = false;
  private deathElapsedMs = 0;
  private smoothFrameMs = 16.6;
  private shakeIntensity = 0;
  private shakeEndMs = 0;
  private mapFadeStartMs = -1;
  private loggedRenderErr = false;

  constructor(
    canvas: HTMLCanvasElement,
    store: RenderStoreView,
    assets: AssetManifest,
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas2D context unavailable');
    this.ctx = ctx;
    this.store = store;
    this.proj = new IsoProjection();
    this.billboards = new BillboardSprites(assets);
    this.vfx = new CombatVfxLayer();
    this.wakeOverlay = new WakeChannelingOverlay();

    for (let i = 0; i < 42; i++) {
      this.pollen.push({
        wx: TOWN_SPAWN_TX - 22 + ((i * 37) % 44),
        wy: TOWN_SPAWN_TY - 22 + ((i * 23) % 44),
        wz: 0.4 + ((i * 11) % 16) * 0.12,
        speed: 0.35 + (i % 5) * 0.1,
        phase: i * 0.7,
      });
    }

    this.resize();
    bindSceneInputs(this.canvas, this.proj, this.vfx, {
      onResize: () => this.resize(),
      hitTestEntity: (sx, sy) => (this.hitTestEntity ? this.hitTestEntity(sx, sy) : null),
      onTap: (sx, sy, tile, entity) => {
        if (this.onTap) this.onTap({ sx, sy, tile, entity });
      },
      onLongPress: (sx, sy, tile, entity) => {
        if (this.onLongPress) this.onLongPress({ sx, sy, tile, entity });
      },
      onAimMove: (tx, ty) => {
        if (this.onAimMove) this.onAimMove(tx, ty);
      },
      onCancelAim: () => {
        if (this.onCancelAim) this.onCancelAim();
      },
    });

    if (typeof window !== 'undefined') {
      const recoverResize = (): void => {
        this.resize();
        window.setTimeout(() => this.resize(), 120);
      };
      window.addEventListener('orientationchange', recoverResize);
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) recoverResize();
      });
      document.addEventListener('fullscreenchange', recoverResize);
    }
  }

  // ===== PUBLIC API =====
  setTapHandler(cb: (ev: SceneTapEvent) => void): void {
    this.onTap = cb;
  }

  setLongPressHandler(cb: (ev: SceneTapEvent) => void): void {
    this.onLongPress = cb;
  }

  setAimMoveHandler(cb: (tx: number, ty: number) => void): void {
    this.onAimMove = cb;
  }

  setCancelAimHandler(cb: () => void): void {
    this.onCancelAim = cb;
  }

  setEntityHitTester(cb: (sx: number, sy: number) => ClientEntity | null): void {
    this.hitTestEntity = cb;
  }

  screenToTile(sx: number, sy: number): TileCoord | null {
    return this.proj.screenToTile(sx, sy);
  }

  triggerMapFade(): void {
    this.mapFadeStartMs = this.animTimeMs || performance.now();
  }

  rotateCamera(deltaRad: number): void {
    this.proj.orbitYaw(deltaRad);
  }

  tiltCamera(delta: number): void {
    this.proj.adjustTilt(delta);
  }

  zoomCamera(delta: number): void {
    this.proj.setZoom(this.proj.zoom + delta);
  }

  triggerShake(intensity = 5, durationMs = 180): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeEndMs = Math.max(this.shakeEndMs, this.animTimeMs + durationMs);
  }

  spawnChestBurst(tx: number, ty: number): void {
    this.vfx.spawnChestBurst(tx, ty, this.animTimeMs);
    this.triggerShake(3.5, 140);
  }

  setDeathMode(dead: boolean, elapsedMs: number): void {
    this.deathActive = dead;
    this.deathElapsedMs = Math.max(0, elapsedMs);
    this.canvas.style.filter = dead ? 'grayscale(1) contrast(1.06) brightness(0.84)' : 'none';
  }

  startEntityCast(entityId: number, skillId: number, durationMs = 500): void {
    this.vfx.startEntityCast(entityId, skillId, durationMs, this.animTimeMs);
  }

  spawnCombatEffect(
    srcX: number,
    srcY: number,
    dstX: number,
    dstY: number,
    skillId: number,
    hpDelta: number,
    isCrit: boolean,
    isHeal: boolean,
    targetDied: boolean,
  ): void {
    if (isCrit) this.triggerShake(6, 180);
    this.vfx.spawnCombatEffect(srcX, srcY, dstX, dstY, skillId, hpDelta, isCrit, isHeal, targetDied, this.animTimeMs);
  }

  getFpsStats(): { fps: number; frameMs: number } {
    const ms = Math.max(1, this.smoothFrameMs);
    return { fps: Math.min(120, Math.round(1000 / ms)), frameMs: Math.round(ms * 10) / 10 };
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastFrameMs = performance.now();
    this.animTimeMs = this.lastFrameMs;
    const loop = (nowMs: number): void => {
      if (!this.running) return;
      // Schedule next frame at TOP so the loop can never die permanently
      this.rafId = requestAnimationFrame(loop);

      const rawDtMs = Math.min(100, Math.max(1, nowMs - this.lastFrameMs));
      this.lastFrameMs = nowMs;
      this.smoothFrameMs = this.smoothFrameMs * 0.9 + rawDtMs * 0.1;

      const inDeathSlowMo = this.deathActive && this.deathElapsedMs < 1200;
      const timeScale = inDeathSlowMo ? 0.25 : 1;
      if (this.deathActive) this.deathElapsedMs += rawDtMs;
      const dtSec = (rawDtMs / 1000) * timeScale;
      this.animTimeMs = inDeathSlowMo ? this.animTimeMs + rawDtMs * timeScale : nowMs;

      try {
        this.store.stepInterpolation(dtSec);
        const selfPos = getSelfWorldPos(this.store);
        this.proj.followTarget(selfPos.x, selfPos.y, dtSec);
        this.renderFrame(this.animTimeMs);
      } catch (err) {
        if (!this.loggedRenderErr) {
          this.loggedRenderErr = true;
          console.error('[IsometricScene]', err);
        }
        try {
          this.ctx.restore();
        } catch {
          // Ignore restore underflow on recovered frame
        }
      }
    };
    this.rafId = requestAnimationFrame(loop);
  }

  stop(): void {
    this.running = false;
    if (this.rafId !== 0) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  resize(): void {
    const parent = this.canvas.parentElement;
    const width = parent ? parent.clientWidth : window.innerWidth;
    const height = parent ? parent.clientHeight : window.innerHeight;
    if (width <= 0 || height <= 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.floor(width * dpr));
    this.canvas.height = Math.max(1, Math.floor(height * dpr));
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.proj.setViewport(width, height);
  }

  // ===== FRAME RENDER PIPELINE =====
  private renderFrame(nowMs: number): void {
    // Auto-recover canvas dimensions after OAuth redirect, orientation, or fullscreen toggle
    const cw = this.canvas.clientWidth;
    const ch = this.canvas.clientHeight;
    if (cw > 0 && ch > 0 && (cw !== this.proj.viewportW || ch !== this.proj.viewportH)) {
      this.resize();
    }

    const ctx = this.ctx;
    const w = this.proj.viewportW;
    const h = this.proj.viewportH;
    const mapId = getStoreMapId(this.store);
    const selfPos = getSelfWorldPos(this.store);

    ctx.save();
    if (nowMs < this.shakeEndMs) {
      const amt = this.shakeIntensity * ((this.shakeEndMs - nowMs) / 180);
      ctx.translate((Math.random() - 0.5) * amt * 2, (Math.random() - 0.5) * amt * 2);
    } else {
      this.shakeIntensity = 0;
    }

    drawTwilightSky(ctx, w, h, mapId);
    this.drawVisibleTerrain(ctx, mapId);
    this.vfx.renderGroundLayer(ctx, this.proj, nowMs, this.store);

    if (mapId === MAP_ID.STARHAVEN_BASE || mapId === MAP_ID.NEBULA_OUTPOST) {
      drawSafeZonePillars(ctx, this.proj, this.pt, nowMs);
    }
    if (mapId === MAP_ID.STARHAVEN_BASE) {
      drawStarhavenAetherCore(ctx, this.proj, this.pt, nowMs);
    }
    drawMapWalls(ctx, this.proj, mapId, nowMs, this.pA, this.pB, this.pC, this.pD);
    drawTwilightMapProps(ctx, this.proj, mapId, this.pt, nowMs);

    this.wakeOverlay.render(ctx, this.proj, selfPos.x, selfPos.y, nowMs);
    this.billboards.render(ctx, this.proj, this.store, nowMs);
    this.vfx.renderOverlayLayer(ctx, this.proj, nowMs, this.store);
    this.drawFireflies(ctx, mapId, nowMs);
    drawPlayerLanternAndVignette(ctx, this.proj, selfPos.x, selfPos.y, mapId, this.pt);
    ctx.restore();

    // Silky smooth portal fade-to-black curtain (350ms out, 350ms in)
    if (this.mapFadeStartMs >= 0) {
      const elapsed = nowMs - this.mapFadeStartMs;
      if (elapsed >= 700) {
        this.mapFadeStartMs = -1;
      } else {
        const alpha = elapsed < 350 ? elapsed / 350 : 1 - (elapsed - 350) / 350;
        ctx.save();
        ctx.fillStyle = `rgba(6, 8, 18, ${Math.max(0, Math.min(1, alpha))})`;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
    }
  }

  private drawVisibleTerrain(ctx: CanvasRenderingContext2D, mapId: number): void {
    const scale = this.proj.getTileScale();
    const radius = Math.min(26, Math.ceil(Math.max(this.proj.viewportW, this.proj.viewportH) / (scale * 1.3)) + 3);
    const minTx = Math.max(0, Math.floor(this.proj.camX) - radius);
    const maxTx = Math.min(MAP_SIZE - 1, Math.ceil(this.proj.camX) + radius);
    const minTy = Math.max(0, Math.floor(this.proj.camY) - radius);
    const maxTy = Math.min(MAP_SIZE - 1, Math.ceil(this.proj.camY) + radius);

    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        const a = this.proj.worldToScreen(tx - 0.5, ty - 0.5, 0, this.pA);
        const b = this.proj.worldToScreen(tx + 0.5, ty - 0.5, 0, this.pB);
        const c = this.proj.worldToScreen(tx + 0.5, ty + 0.5, 0, this.pC);
        const d = this.proj.worldToScreen(tx - 0.5, ty + 0.5, 0, this.pD);
        if ((a.x < -60 && b.x < -60 && c.x < -60 && d.x < -60) || (a.x > this.proj.viewportW + 60 && b.x > this.proj.viewportW + 60)) {
          continue;
        }

        ctx.fillStyle = getTwilightTileColor(mapId, tx, ty);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
        ctx.closePath();
        ctx.fill();

        const isSafe = tx >= SAFE_ZONE_MIN && tx <= SAFE_ZONE_MAX && ty >= SAFE_ZONE_MIN && ty <= SAFE_ZONE_MAX;
        const isCrossRoad = Math.abs(tx - TOWN_SPAWN_TX) <= 1 || Math.abs(ty - TOWN_SPAWN_TY) <= 1;
        drawTerrainTileDetails(ctx, (a.x + c.x) * 0.5, (a.y + c.y) * 0.5, tx, ty, isSafe, isCrossRoad, scale);

        if (mapId === MAP_ID.VOID_VAULT && isVaultWallTile(tx, ty)) {
          ctx.fillStyle = '#262142';
          ctx.fillRect((a.x + c.x) * 0.5 - scale * 0.36, (a.y + c.y) * 0.5 - scale * 0.72, scale * 0.72, scale * 0.72);
        }
      }
    }
  }

  private drawFireflies(ctx: CanvasRenderingContext2D, mapId: number, nowMs: number): void {
    const t = nowMs * 0.001;
    ctx.save();
    ctx.fillStyle = mapId === MAP_ID.VOID_VAULT ? 'rgba(196, 128, 255, 0.65)' : 'rgba(128, 240, 255, 0.62)';
    for (let i = 0; i < this.pollen.length; i++) {
      const m = this.pollen[i];
      if (!m) continue;
      const wx = m.wx + Math.sin(t * m.speed + m.phase) * 0.6;
      const wy = m.wy + Math.cos(t * m.speed * 0.8 + m.phase) * 0.6;
      const p = this.proj.worldToScreen(wx, wy, m.wz, this.pt);
      if (p.x >= 0 && p.x <= this.proj.viewportW && p.y >= 0 && p.y <= this.proj.viewportH) {
        ctx.fillRect(p.x, p.y, 2, 2);
      }
    }
    ctx.restore();
  }
}
