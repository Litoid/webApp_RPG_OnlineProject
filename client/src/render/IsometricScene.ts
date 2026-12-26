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
  drawPronteraFountain,
  drawSafeZonePillars,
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

export interface SceneTapEvent {
  sx: number;
  sy: number;
  tile: TileCoord;
  entity: ClientEntity | null;
  tapCount: 1 | 2;
}

interface PollenParticle {
  wx: number;
  wy: number;
  wz: number;
  speed: number;
  phase: number;
}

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
  private shakeDurationMs = 180;
  private shakeEndMs = 0;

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
      onTap: (sx, sy, tile, entity, tapCount) => {
        if (this.onTap) this.onTap({ sx, sy, tile, entity, tapCount });
      },
      onAimMove: (tx, ty) => {
        if (this.onAimMove) this.onAimMove(tx, ty);
      },
      onCancelAim: () => {
        if (this.onCancelAim) this.onCancelAim();
      },
    });
  }

  setTapHandler(cb: (ev: SceneTapEvent) => void): void { this.onTap = cb; }
  setAimMoveHandler(cb: (tx: number, ty: number) => void): void { this.onAimMove = cb; }
  setCancelAimHandler(cb: () => void): void { this.onCancelAim = cb; }
  setEntityHitTester(cb: (sx: number, sy: number) => ClientEntity | null): void { this.hitTestEntity = cb; }
  rotateCamera(deltaRad: number): void { this.proj.orbitYaw(deltaRad); }

  triggerShake(intensity = 5, durationMs = 180): void {
    const dur = Math.max(80, durationMs);
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeDurationMs = Math.max(this.shakeDurationMs, dur);
    this.shakeEndMs = Math.max(this.shakeEndMs, this.animTimeMs + dur);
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
      const rawDtMs = Math.min(100, Math.max(1, nowMs - this.lastFrameMs));
      this.lastFrameMs = nowMs;
      this.smoothFrameMs = this.smoothFrameMs * 0.9 + rawDtMs * 0.1;

      const timeScale = this.deathActive && this.deathElapsedMs < 1200 ? 0.25 : 1;
      if (this.deathActive) this.deathElapsedMs += rawDtMs;
      const dtSec = (rawDtMs / 1000) * timeScale;
      this.animTimeMs += rawDtMs * timeScale;

      this.store.stepInterpolation(dtSec);
      const selfPos = getSelfWorldPos(this.store);
      this.proj.followTarget(selfPos.x, selfPos.y, dtSec);
      this.renderFrame(this.animTimeMs);
      this.rafId = requestAnimationFrame(loop);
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
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.floor(width * dpr));
    this.canvas.height = Math.max(1, Math.floor(height * dpr));
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.proj.setViewport(width, height);
  }

  private renderFrame(nowMs: number): void {
    const ctx = this.ctx;
    const w = this.proj.viewportW;
    const h = this.proj.viewportH;
    const mapId = getStoreMapId(this.store);
    const selfPos = getSelfWorldPos(this.store);

    ctx.save();
    if (nowMs < this.shakeEndMs) {
      const ratio = Math.max(0, Math.min(1, (this.shakeEndMs - nowMs) / this.shakeDurationMs));
      const amt = this.shakeIntensity * ratio;
      ctx.translate((Math.random() - 0.5) * amt * 2, (Math.random() - 0.5) * amt * 2);
    } else {
      this.shakeIntensity = 0;
      this.shakeDurationMs = 180;
    }

    drawTwilightSky(ctx, w, h, mapId);
    this.drawVisibleTerrain(ctx, mapId);
    this.vfx.renderGroundLayer(ctx, this.proj, nowMs, this.store);

    if (mapId === MAP_ID.STARHAVEN_BASE || mapId === MAP_ID.NEBULA_OUTPOST) {
      drawSafeZonePillars(ctx, this.proj, this.pt, nowMs);
    }
    if (mapId === MAP_ID.STARHAVEN_BASE) {
      drawPronteraFountain(ctx, this.proj, this.pt, nowMs);
    }
    drawTwilightMapProps(ctx, this.proj, mapId, this.pt, nowMs);

    this.wakeOverlay.render(ctx, this.proj, selfPos.x, selfPos.y, nowMs);
    this.vfx.renderPlayerCastCircles(ctx, this.proj, nowMs, this.store);
    this.billboards.render(ctx, this.proj, this.store, nowMs);
    this.vfx.renderOverlayLayer(ctx, this.proj, nowMs, this.store);
    this.drawFireflies(ctx, mapId, nowMs);
    drawPlayerLanternAndVignette(ctx, this.proj, selfPos.x, selfPos.y, mapId, this.pt);
    ctx.restore();

    this.renderDamageAndLowHpVignette(ctx, w, h, nowMs);
  }

  private renderDamageAndLowHpVignette(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    nowMs: number,
  ): void {
    const cx = w * 0.5;
    const cy = h * 0.5;
    const outerR = Math.hypot(cx, cy);

    // 1. Progressive low-HP darkening + heartbeat red vignette (<50% HP)
    const hp = this.store.selfHp ?? this.store.selfMaxHp ?? 100;
    const maxHp = Math.max(1, this.store.selfMaxHp ?? 100);
    const hpRatio = Math.max(0, Math.min(1, hp / maxHp));
    if (!this.deathActive && hpRatio < 0.5) {
      const severity = (0.5 - hpRatio) / 0.5; // 0..1
      const pulse = 0.5 + 0.5 * Math.sin(nowMs * (0.0055 + severity * 0.0085));
      const innerR = outerR * Math.max(0.18, 0.56 - severity * 0.34);
      const redAlpha = Math.min(0.68, severity * (0.34 + pulse * 0.24));
      const darkAlpha = Math.min(0.76, severity * severity * (0.52 + pulse * 0.22));
      const grad = ctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
      grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      grad.addColorStop(0.62, `rgba(168, 12, 24, ${redAlpha.toFixed(3)})`);
      grad.addColorStop(1, `rgba(18, 2, 6, ${Math.max(redAlpha, darkAlpha).toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    // 2. Sharp red screen-edge flash when getting hit (340ms decay)
    const hitAge = this.store.lastHitAtMs ? performance.now() - this.store.lastHitAtMs : 9999;
    if (hitAge >= 0 && hitAge < 340) {
      const t = 1 - hitAge / 340;
      const edgeAlpha = 0.62 * t * t;
      const hitGrad = ctx.createRadialGradient(cx, cy, outerR * 0.38, cx, cy, outerR);
      hitGrad.addColorStop(0, 'rgba(255, 24, 38, 0)');
      hitGrad.addColorStop(0.7, `rgba(255, 24, 38, ${(edgeAlpha * 0.55).toFixed(3)})`);
      hitGrad.addColorStop(1, `rgba(255, 24, 38, ${edgeAlpha.toFixed(3)})`);
      ctx.fillStyle = hitGrad;
      ctx.fillRect(0, 0, w, h);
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
          ctx.fillStyle = '#2d3145';
          ctx.fillRect((a.x + c.x) * 0.5 - scale * 0.36, (a.y + c.y) * 0.5 - scale * 0.72, scale * 0.72, scale * 0.72);
        } else if (isSafe && mapId !== MAP_ID.VOID_VAULT && (tx === SAFE_ZONE_MIN || tx === SAFE_ZONE_MAX || ty === SAFE_ZONE_MIN || ty === SAFE_ZONE_MAX)) {
          ctx.strokeStyle = 'rgba(79, 230, 240, 0.36)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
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
