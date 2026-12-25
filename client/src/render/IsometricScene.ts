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
import { drawPronteraFountain, drawSafeZonePillars } from './SceneDiorama.js';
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
  private running = false;

  private rightDragging = false;
  private lastDragX = 0;
  private readonly activePointers: Map<number, { x: number; y: number }> = new Map();
  private pointerDownPos: { x: number; y: number } | null = null;
  private pointerMoved = false;
  private lastPinchDist = 0;
  private lastTwoFingerX = 0;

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
    this.bindEvents();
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

  start(): void {
    if (this.running) {
      return;
    }
    this.running = true;
    this.lastFrameMs = performance.now();
    const loop = (nowMs: number): void => {
      if (!this.running) {
        return;
      }
      const dtSec = Math.min(0.1, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
      this.lastFrameMs = nowMs;
      this.store.stepInterpolation(dtSec);
      const selfEnt = this.store.getEntityById(this.store.selfId);
      const followX = selfEnt ? selfEnt.renderX : this.store.selfTx;
      const followY = selfEnt ? selfEnt.renderY : this.store.selfTy;
      this.proj.followTarget(followX, followY, dtSec);
      this.renderFrame(nowMs);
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
    this.vfx.renderGroundLayer(ctx, this.proj, nowMs);
    drawSafeZonePillars(ctx, this.proj, this.pt, nowMs);
    drawPronteraFountain(ctx, this.proj, this.pt, nowMs);

    const selfEnt = this.store.getEntityById(this.store.selfId);
    const px = selfEnt ? selfEnt.renderX : this.store.selfTx;
    const py = selfEnt ? selfEnt.renderY : this.store.selfTy;
    this.wakeOverlay.render(ctx, this.proj, px, py, nowMs);
    this.billboards.render(ctx, this.proj, this.store, nowMs);
    this.vfx.renderOverlayLayer(ctx, this.proj, nowMs);
    this.drawPollen(ctx, nowMs);
  }

  private drawVisibleTerrain(ctx: CanvasRenderingContext2D): void {
    const radius = Math.min(26, Math.ceil(Math.max(this.proj.viewportW, this.proj.viewportH) / (this.proj.getTileScale() * 1.3)) + 3);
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
            ? alt ? '#ebdcb9' : '#e2d0a8'
            : alt ? '#dfd0b0' : '#d2bf9b';
        } else if (isCrossRoad) {
          ctx.fillStyle = alt ? '#c9b07e' : '#bda270';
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

  private bindEvents(): void {
    window.addEventListener('resize', () => this.resize());
    this.canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());

    this.canvas.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      this.proj.zoomBy(ev.deltaY > 0 ? 0.92 : 1.09);
    }, { passive: false });

    this.canvas.addEventListener('pointerdown', (ev) => {
      const rect = this.canvas.getBoundingClientRect();
      const sx = ev.clientX - rect.left;
      const sy = ev.clientY - rect.top;
      if (ev.button === 2) {
        this.rightDragging = true;
        this.lastDragX = sx;
        return;
      }
      this.canvas.setPointerCapture(ev.pointerId);
      this.activePointers.set(ev.pointerId, { x: sx, y: sy });
      if (this.activePointers.size === 1) {
        this.pointerDownPos = { x: sx, y: sy };
        this.pointerMoved = false;
      } else if (this.activePointers.size === 2) {
        this.pointerMoved = true;
        const pts = Array.from(this.activePointers.values());
        this.lastPinchDist = Math.hypot(pts[1]!.x - pts[0]!.x, pts[1]!.y - pts[0]!.y);
        this.lastTwoFingerX = (pts[0]!.x + pts[1]!.x) * 0.5;
      }
    });

    this.canvas.addEventListener('pointermove', (ev) => {
      const rect = this.canvas.getBoundingClientRect();
      const sx = ev.clientX - rect.left;
      const sy = ev.clientY - rect.top;

      if (this.rightDragging) {
        this.proj.orbitYaw((sx - this.lastDragX) * 0.008);
        this.lastDragX = sx;
        return;
      }

      if (this.activePointers.has(ev.pointerId)) {
        this.activePointers.set(ev.pointerId, { x: sx, y: sy });
        if (this.activePointers.size === 2) {
          const pts = Array.from(this.activePointers.values());
          const dist = Math.hypot(pts[1]!.x - pts[0]!.x, pts[1]!.y - pts[0]!.y);
          const midX = (pts[0]!.x + pts[1]!.x) * 0.5;
          if (this.lastPinchDist > 8) {
            this.proj.zoomBy(dist / this.lastPinchDist);
          }
          this.proj.orbitYaw((midX - this.lastTwoFingerX) * 0.008);
          this.lastPinchDist = dist;
          this.lastTwoFingerX = midX;
          return;
        }
        if (this.pointerDownPos && Math.hypot(sx - this.pointerDownPos.x, sy - this.pointerDownPos.y) > 8) {
          this.pointerMoved = true;
        }
      }

      const hovered = this.proj.screenToTile(sx, sy);
      if (hovered) {
        this.vfx.setHoverTile(hovered.tx, hovered.ty);
      } else {
        this.vfx.setHoverTile(-1, -1);
      }
    });

    const endPointer = (ev: PointerEvent): void => {
      if (ev.button === 2) {
        this.rightDragging = false;
        return;
      }
      const rect = this.canvas.getBoundingClientRect();
      const sx = ev.clientX - rect.left;
      const sy = ev.clientY - rect.top;
      const wasSingleTap = this.activePointers.size === 1 && !this.pointerMoved;
      this.activePointers.delete(ev.pointerId);
      if (wasSingleTap && this.onTap) {
        const tile = this.proj.screenToClampedTile(sx, sy);
        const entity = this.hitTestEntity ? this.hitTestEntity(sx, sy) : null;
        this.onTap({ sx, sy, tile, entity });
      }
      if (this.activePointers.size === 0) {
        this.pointerDownPos = null;
        this.pointerMoved = false;
        this.lastPinchDist = 0;
      }
    };

    this.canvas.addEventListener('pointerup', endPointer);
    this.canvas.addEventListener('pointercancel', endPointer);
  }
}
