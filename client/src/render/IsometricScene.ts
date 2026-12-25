import {
  MAP_SIZE,
  SAFE_ZONE_MAX,
  SAFE_ZONE_MIN,
  TOWN_SPAWN_TX,
  TOWN_SPAWN_TY,
} from '@rpg/shared';
import type { ClientEntity, WorldStateStore } from '../net/WorldStateStore.js';
import type { AssetManifest } from './AssetManifest.js';
import { BillboardSprites } from './BillboardSprites.js';
import { CombatVfxLayer } from './CombatVfxLayer.js';
import { IsoProjection, type ScreenPoint, type TileCoord } from './IsoProjection.js';
import {
  drawFieldTrees,
  drawPronteraFountain,
  drawSafeZonePillars,
  drawTerrainTileDetails,
  drawTownDecorations,
} from './SceneDiorama.js';
import { bindSceneInputs } from './SceneInput.js';
import { WakeChannelingOverlay } from './WakeChannelingOverlay.js';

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

export class IsometricScene {
  readonly canvas: HTMLCanvasElement;
  readonly proj: IsoProjection;
  readonly billboards: BillboardSprites;
  readonly vfx: CombatVfxLayer;
  readonly wakeOverlay: WakeChannelingOverlay;

  private readonly ctx: CanvasRenderingContext2D;
  private readonly store: WorldStateStore;
  private readonly pollen: PollenParticle[] = [];
  private readonly pt: ScreenPoint = { x: 0, y: 0, depth: 0 };
  private readonly pA: ScreenPoint = { x: 0, y: 0, depth: 0 };
  private readonly pB: ScreenPoint = { x: 0, y: 0, depth: 0 };
  private readonly pC: ScreenPoint = { x: 0, y: 0, depth: 0 };
  private readonly pD: ScreenPoint = { x: 0, y: 0, depth: 0 };

  private onTap: ((ev: SceneTapEvent) => void) | null = null;
  private hitTestEntity: ((sx: number, sy: number) => ClientEntity | null) | null = null;
  private rafId = 0;
  private lastFrameMs = 0;
  private animTimeMs = 0;
  private running = false;
  private deathActive = false;
  private deathElapsedMs = 0;
  private smoothFrameMs = 16.6;

  constructor(
    canvas: HTMLCanvasElement,
    store: WorldStateStore,
    assets: AssetManifest,
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas2D context unavailable');
    }
    this.ctx = ctx;
    this.store = store;
    this.proj = new IsoProjection();
    this.billboards = new BillboardSprites(assets);
    this.vfx = new CombatVfxLayer();
    this.wakeOverlay = new WakeChannelingOverlay();

    for (let i = 0; i < 40; i++) {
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
        if (this.onTap) {
          this.onTap({ sx, sy, tile, entity });
        }
      },
    });
  }

  setTapHandler(cb: (ev: SceneTapEvent) => void): void {
    this.onTap = cb;
  }

  setEntityHitTester(cb: (sx: number, sy: number) => ClientEntity | null): void {
    this.hitTestEntity = cb;
  }

  rotateCamera(deltaRad: number): void {
    this.proj.orbitYaw(deltaRad);
  }

  setDeathMode(dead: boolean, elapsedMs: number): void {
    this.deathActive = dead;
    this.deathElapsedMs = Math.max(0, elapsedMs);
    this.canvas.style.filter = dead ? 'grayscale(1) contrast(1.06) brightness(0.88)' : 'none';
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
    this.vfx.spawnCombatEffect(
      srcX,
      srcY,
      dstX,
      dstY,
      skillId,
      hpDelta,
      isCrit,
      isHeal,
      targetDied,
      this.animTimeMs,
    );
  }

  getFpsStats(): { fps: number; frameMs: number } {
    const ms = Math.max(1, this.smoothFrameMs);
    return {
      fps: Math.min(120, Math.round(1000 / ms)),
      frameMs: Math.round(ms * 10) / 10,
    };
  }

  start(): void {
    if (this.running) {
      return;
    }
    this.running = true;
    this.lastFrameMs = performance.now();
    this.animTimeMs = this.lastFrameMs;
    const loop = (nowMs: number): void => {
      if (!this.running) {
        return;
      }
      const rawDtMs = Math.min(100, Math.max(1, nowMs - this.lastFrameMs));
      this.lastFrameMs = nowMs;
      this.smoothFrameMs = this.smoothFrameMs * 0.9 + rawDtMs * 0.1;

      const timeScale = this.deathActive && this.deathElapsedMs < 1200 ? 0.25 : 1;
      if (this.deathActive) {
        this.deathElapsedMs += rawDtMs;
      }
      const dtSec = (rawDtMs / 1000) * timeScale;
      this.animTimeMs += rawDtMs * timeScale;

      this.store.stepInterpolation(dtSec);
      const selfEnt = this.store.getEntityById(this.store.selfId);
      const followX = selfEnt ? selfEnt.renderX : this.store.selfTx;
      const followY = selfEnt ? selfEnt.renderY : this.store.selfTy;
      this.proj.followTarget(followX, followY, dtSec);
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

    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#5a94c9');
    sky.addColorStop(0.55, '#8ac0e8');
    sky.addColorStop(1, '#3b6e52');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    this.drawVisibleTerrain(ctx);
    this.vfx.renderGroundLayer(ctx, this.proj, nowMs, this.store);
    drawSafeZonePillars(ctx, this.proj, this.pt, nowMs);
    drawTownDecorations(ctx, this.proj, this.pt, nowMs);
    drawFieldTrees(ctx, this.proj, this.pt, nowMs);
    drawPronteraFountain(ctx, this.proj, this.pt, nowMs);

    const selfEnt = this.store.getEntityById(this.store.selfId);
    const px = selfEnt ? selfEnt.renderX : this.store.selfTx;
    const py = selfEnt ? selfEnt.renderY : this.store.selfTy;
    this.wakeOverlay.render(ctx, this.proj, px, py, nowMs);
    this.billboards.render(ctx, this.proj, this.store, nowMs);
    this.vfx.renderOverlayLayer(ctx, this.proj, nowMs, this.store);
    this.drawPollen(ctx, nowMs);
  }

  private drawVisibleTerrain(ctx: CanvasRenderingContext2D): void {
    const scale = this.proj.getTileScale();
    const radius = Math.min(26, Math.ceil(Math.max(this.proj.viewportW, this.proj.viewportH) / (scale * 1.3)) + 3);
    const minTx = Math.max(0, Math.floor(this.proj.camX) - radius);
    const maxTx = Math.min(MAP_SIZE - 1, Math.ceil(this.proj.camX) + radius);
    const minTy = Math.max(0, Math.floor(this.proj.camY) - radius);
    const maxTy = Math.min(MAP_SIZE - 1, Math.ceil(this.proj.camY) + radius);

    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        const isSafe = tx >= SAFE_ZONE_MIN && tx <= SAFE_ZONE_MAX && ty >= SAFE_ZONE_MIN && ty <= SAFE_ZONE_MAX;
        const alt = ((tx + ty) & 1) === 0;
        const isCrossRoad = Math.abs(tx - TOWN_SPAWN_TX) <= 1 || Math.abs(ty - TOWN_SPAWN_TY) <= 1;

        const a = this.proj.worldToScreen(tx - 0.5, ty - 0.5, 0, this.pA);
        const b = this.proj.worldToScreen(tx + 0.5, ty - 0.5, 0, this.pB);
        const c = this.proj.worldToScreen(tx + 0.5, ty + 0.5, 0, this.pC);
        const d = this.proj.worldToScreen(tx - 0.5, ty + 0.5, 0, this.pD);

        if (a.x < -60 && b.x < -60 && c.x < -60 && d.x < -60) {
          continue;
        }
        if (a.x > this.proj.viewportW + 60 && b.x > this.proj.viewportW + 60) {
          continue;
        }

        if (isSafe) {
          ctx.fillStyle = isCrossRoad
            ? alt ? '#eddcb8' : '#e4d1a8'
            : alt ? '#dfd0b0' : '#d2bf9b';
        } else if (isCrossRoad) {
          ctx.fillStyle = alt ? '#ccb280' : '#bfa370';
        } else {
          ctx.fillStyle = alt ? '#66b85c' : '#56a64d';
        }

        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(c.x, c.y);
        ctx.lineTo(d.x, d.y);
        ctx.closePath();
        ctx.fill();

        const cx = (a.x + c.x) * 0.5;
        const cy = (a.y + c.y) * 0.5;
        drawTerrainTileDetails(ctx, cx, cy, tx, ty, isSafe, isCrossRoad, scale);

        const isEdge =
          tx === SAFE_ZONE_MIN || tx === SAFE_ZONE_MAX || ty === SAFE_ZONE_MIN || ty === SAFE_ZONE_MAX;
        if (isSafe && isEdge) {
          ctx.strokeStyle = 'rgba(248, 224, 148, 0.72)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
      }
    }
  }

  private drawPollen(ctx: CanvasRenderingContext2D, nowMs: number): void {
    const t = nowMs * 0.001;
    ctx.save();
    ctx.fillStyle = 'rgba(255, 250, 210, 0.72)';
    for (let i = 0; i < this.pollen.length; i++) {
      const m = this.pollen[i];
      if (!m) {
        continue;
      }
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
