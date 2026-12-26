// made by alienGraphs | client/src/ui/HudMinimap.ts
import {
  ENTITY_KIND,
  MAP_ID,
  MAP_SIZE,
  SAFE_ZONE_MAX,
  SAFE_ZONE_MIN,
  VAULT_DOOR_BIT,
  VOID_WEAVER_SANCTUM_TX,
  VOID_WEAVER_SANCTUM_TY,
  getMapSpec,
  isSafeTileOnMap,
} from '@rpg/shared';
import type { WorldStateStore } from '../net/WorldStateStore.js';

const ZOOM_LEVELS = [1, 1.8, 3] as const;

const TOWN_HUTS: readonly (readonly [number, number])[] = [
  [52, 54], [76, 54], [52, 74], [76, 74],
] as const;
const OUTPOST_PIPES: readonly (readonly [number, number, number, number])[] = [
  [28, 34, 24, 3], [78, 34, 24, 3], [30, 88, 22, 3], [76, 88, 22, 3],
] as const;
const OUTPOST_MUSHROOMS: readonly (readonly [number, number])[] = [
  [22, 22], [104, 24], [104, 96], [22, 98], [40, 44], [88, 46], [42, 78], [86, 78],
] as const;

export interface HudMinimapActions {
  onToggleMoveMode?: () => void;
  onToggleFullscreen?: () => void;
  onCameraTilt?: () => void;
  onCameraRotate?: (deltaRad: number) => void;
}

// ===== TOP-RIGHT TOP-DOWN CAMERA MINIMAP =====
export class HudMinimap {
  readonly root: HTMLDivElement;
  private readonly store: WorldStateStore;
  private readonly actions: HudMinimapActions;
  private readonly titleBtn: HTMLButtonElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly coordsEl: HTMLSpanElement;
  private readonly zoneEl: HTMLSpanElement;
  private readonly moveModeBtn: HTMLButtonElement;
  private zoomIdx = 0;
  private collapsed = false;
  private lastRunning = true;

  constructor(store: WorldStateStore, actions: HudMinimapActions = {}) {
    this.store = store;
    this.actions = actions;
    this.root = document.createElement('div');
    this.root.id = 'ro-minimap-win';
    this.root.className = 'ro-window ro-minimap-win';

    const hdr = document.createElement('div');
    hdr.className = 'ro-minimap-hdr';
    this.titleBtn = document.createElement('button');
    this.titleBtn.type = 'button';
    this.titleBtn.className = 'ro-minimap-title';
    this.titleBtn.title = 'Collapse or expand minimap';
    this.titleBtn.textContent = 'Starhaven';
    this.titleBtn.addEventListener('click', () => this.toggleCollapse());

    const zoomWrap = document.createElement('div');
    zoomWrap.className = 'ro-minimap-zoom';
    const zoomOutBtn = this.makeZoomBtn('−', 'Zoom Out', () => {
      this.zoomIdx = Math.max(0, this.zoomIdx - 1);
    });
    const zoomInBtn = this.makeZoomBtn('+', 'Zoom In', () => {
      this.zoomIdx = Math.min(ZOOM_LEVELS.length - 1, this.zoomIdx + 1);
    });
    zoomWrap.append(zoomOutBtn, zoomInBtn);
    hdr.append(this.titleBtn, zoomWrap);

    this.canvas = document.createElement('canvas');
    this.canvas.width = 148;
    this.canvas.height = 148;
    this.canvas.className = 'ro-minimap-canvas';
    this.ctx = this.canvas.getContext('2d');

    const foot = document.createElement('div');
    foot.className = 'ro-minimap-coords';
    this.coordsEl = document.createElement('span');
    this.coordsEl.textContent = '(64, 64)';
    this.zoneEl = document.createElement('span');
    this.zoneEl.className = 'ro-badge ro-badge-safe';
    this.zoneEl.textContent = 'Safe';
    foot.append(this.coordsEl, this.zoneEl);

    const microBar = document.createElement('div');
    microBar.className = 'ro-minimap-micro';
    this.moveModeBtn = this.makeMicroBtn('RUN', 'Toggle Walk/Run (R or Double-Tap)', 'ro-micro-pill is-run', () => {
      this.actions.onToggleMoveMode?.();
    });
    const tiltBtn = this.makeMicroBtn('∠', 'Camera Angle / Tilt', 'ro-micro-btn', () => {
      this.actions.onCameraTilt?.();
    });
    const rotBtn = this.makeMicroBtn('↻', 'Rotate Camera 45°', 'ro-micro-btn', () => {
      this.actions.onCameraRotate?.(Math.PI / 4);
    });
    const fsBtn = this.makeMicroBtn('⛶', 'Toggle Fullscreen', 'ro-micro-btn', () => {
      this.actions.onToggleFullscreen?.();
    });
    microBar.append(this.moveModeBtn, tiltBtn, rotBtn, fsBtn);

    this.root.append(hdr, this.canvas, foot, microBar);
  }

  toggleCollapse(): void {
    this.collapsed = !this.collapsed;
    this.canvas.classList.toggle('ro-hidden', this.collapsed);
  }

  update(): void {
    const mapSpec = getMapSpec(this.store.currentMapId);
    this.titleBtn.textContent = mapSpec.name;
    this.coordsEl.textContent = `(${this.store.selfTx},${this.store.selfTy})`;
    const safe = isSafeTileOnMap(this.store.currentMapId, this.store.selfTx, this.store.selfTy);
    this.zoneEl.textContent = safe ? 'Safe' : 'Field';
    this.zoneEl.className = safe ? 'ro-badge ro-badge-safe' : 'ro-badge ro-badge-field';
    if (this.store.running !== this.lastRunning) {
      this.lastRunning = this.store.running;
      this.moveModeBtn.textContent = this.lastRunning ? 'RUN' : 'WALK';
      this.moveModeBtn.className = this.lastRunning ? 'ro-micro-pill is-run' : 'ro-micro-pill is-walk';
    }

    const ctx = this.ctx;
    if (!ctx || this.collapsed) return;
    const size = this.canvas.width;
    const zoom = ZOOM_LEVELS[this.zoomIdx] ?? 1;
    const viewSpan = MAP_SIZE / zoom;
    const half = viewSpan * 0.5;
    const camX = Math.max(0, Math.min(MAP_SIZE - viewSpan, this.store.selfTx - half));
    const camY = Math.max(0, Math.min(MAP_SIZE - viewSpan, this.store.selfTy - half));
    const scale = size / viewSpan;
    const toX = (tx: number): number => (tx - camX) * scale;
    const toY = (ty: number): number => (ty - camY) * scale;

    this.drawTerrain(ctx, mapSpec.id, size, scale, toX, toY);
    this.drawLandmarks(ctx, mapSpec, scale, toX, toY);
    this.drawDynamicEntities(ctx, toX, toY);
    this.drawHeroArrow(ctx, toX, toY);
  }

  // ===== TOP-DOWN TERRAIN & ARCHITECTURE =====
  private drawTerrain(
    ctx: CanvasRenderingContext2D,
    mapId: number,
    size: number,
    scale: number,
    toX: (tx: number) => number,
    toY: (ty: number) => number,
  ): void {
    if (mapId === MAP_ID.STARHAVEN_BASE) {
      ctx.fillStyle = '#15253d';
      ctx.fillRect(0, 0, size, size);
      // Outer twilight meadow ring & cross stone roads
      ctx.fillStyle = 'rgba(42, 86, 78, 0.42)';
      ctx.fillRect(toX(10), toY(10), 108 * scale, 108 * scale);
      ctx.fillStyle = 'rgba(116, 136, 180, 0.46)';
      ctx.fillRect(toX(60), toY(42), 8 * scale, 48 * scale);
      ctx.fillRect(toX(40), toY(60), 48 * scale, 8 * scale);
      // Flagstone central plaza
      const pw = (SAFE_ZONE_MAX - SAFE_ZONE_MIN + 1) * scale;
      ctx.fillStyle = 'rgba(130, 152, 212, 0.42)';
      ctx.fillRect(toX(SAFE_ZONE_MIN), toY(SAFE_ZONE_MIN), pw, pw);
      ctx.strokeStyle = 'rgba(245, 215, 130, 0.7)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(toX(SAFE_ZONE_MIN), toY(SAFE_ZONE_MIN), pw, pw);
      // Fountain center
      ctx.fillStyle = '#4ad8ff';
      ctx.beginPath();
      ctx.arc(toX(64), toY(64), Math.max(2.5, 2.2 * scale), 0, Math.PI * 2);
      ctx.fill();
      // Town huts (warm amber roofs)
      for (let i = 0; i < TOWN_HUTS.length; i++) {
        const h = TOWN_HUTS[i]!;
        ctx.fillStyle = '#b9884d';
        ctx.fillRect(toX(h[0] - 3), toY(h[1] - 2.5), 6 * scale, 5 * scale);
        ctx.strokeStyle = 'rgba(255, 232, 168, 0.7)';
        ctx.strokeRect(toX(h[0] - 3), toY(h[1] - 2.5), 6 * scale, 5 * scale);
      }
      // Stylist / town grove trees
      ctx.fillStyle = 'rgba(66, 168, 122, 0.72)';
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(toX(64 + Math.cos(ang) * 32), toY(64 + Math.sin(ang) * 32), Math.max(2, 2.6 * scale), 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    if (mapId === MAP_ID.NEBULA_OUTPOST) {
      ctx.fillStyle = '#121833';
      ctx.fillRect(0, 0, size, size);
      // Crystal ridge north & alien forest flank
      ctx.fillStyle = 'rgba(90, 62, 152, 0.42)';
      ctx.fillRect(toX(8), toY(8), 112 * scale, 22 * scale);
      ctx.fillStyle = 'rgba(34, 92, 102, 0.38)';
      ctx.fillRect(toX(8), toY(30), 22 * scale, 78 * scale);
      ctx.fillRect(toX(98), toY(30), 22 * scale, 78 * scale);
      // Conduit pipes
      ctx.fillStyle = 'rgba(92, 198, 224, 0.48)';
      for (let i = 0; i < OUTPOST_PIPES.length; i++) {
        const p = OUTPOST_PIPES[i]!;
        ctx.fillRect(toX(p[0]), toY(p[1]), p[2] * scale, p[3] * scale);
      }
      // Safe landing pad
      const pw = (SAFE_ZONE_MAX - SAFE_ZONE_MIN + 1) * scale;
      ctx.fillStyle = 'rgba(110, 145, 220, 0.34)';
      ctx.fillRect(toX(SAFE_ZONE_MIN), toY(SAFE_ZONE_MIN), pw, pw);
      ctx.strokeStyle = 'rgba(94, 232, 255, 0.6)';
      ctx.strokeRect(toX(SAFE_ZONE_MIN), toY(SAFE_ZONE_MIN), pw, pw);
      // Bioluminescent mushrooms
      ctx.fillStyle = '#c870ff';
      for (let i = 0; i < OUTPOST_MUSHROOMS.length; i++) {
        const m = OUTPOST_MUSHROOMS[i]!;
        ctx.beginPath();
        ctx.arc(toX(m[0]), toY(m[1]), Math.max(2, 1.8 * scale), 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    // Void Vault Dungeon chambers
    ctx.fillStyle = '#090717';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(72, 50, 122, 0.38)';
    ctx.fillRect(toX(26), toY(82), 76 * scale, 36 * scale); // Room 0 (Entry)
    ctx.fillStyle = 'rgba(84, 58, 146, 0.44)';
    ctx.fillRect(toX(26), toY(48), 76 * scale, 34 * scale); // Room 1 (Hall)
    ctx.fillStyle = 'rgba(132, 48, 168, 0.48)';
    ctx.fillRect(toX(26), toY(12), 76 * scale, 36 * scale); // Room 2 (Void Sanctum)
    ctx.strokeStyle = 'rgba(176, 122, 255, 0.72)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(toX(26), toY(12), 76 * scale, 106 * scale);
    // Side walls in middle room
    ctx.strokeRect(toX(44), toY(48), 0.5 * scale, 12 * scale);
    ctx.strokeRect(toX(44), toY(68), 0.5 * scale, 14 * scale);
    ctx.strokeRect(toX(84), toY(48), 0.5 * scale, 12 * scale);
    ctx.strokeRect(toX(84), toY(68), 0.5 * scale, 14 * scale);
    // Sealed / Unlocked energy doors (red = sealed, cyan = open)
    const southOpen = (this.store.unlockedDoorsMask & VAULT_DOOR_BIT.SOUTH_DOOR) !== 0;
    const sanctumOpen = (this.store.unlockedDoorsMask & VAULT_DOOR_BIT.SANCTUM_DOOR) !== 0;
    ctx.fillStyle = southOpen ? '#4dd8ff' : '#ff405f';
    ctx.fillRect(toX(60), toY(81.5), 8 * scale, Math.max(2.5, 2 * scale));
    ctx.fillStyle = sanctumOpen ? '#4dd8ff' : '#ff405f';
    ctx.fillRect(toX(60), toY(47.5), 8 * scale, Math.max(2.5, 2 * scale));
    // Void Weaver boss sanctum sigil
    ctx.strokeStyle = 'rgba(218, 118, 255, 0.8)';
    ctx.beginPath();
    ctx.arc(toX(VOID_WEAVER_SANCTUM_TX), toY(VOID_WEAVER_SANCTUM_TY), Math.max(4, 5 * scale), 0, Math.PI * 2);
    ctx.stroke();
  }

  private drawLandmarks(
    ctx: CanvasRenderingContext2D,
    mapSpec: ReturnType<typeof getMapSpec>,
    scale: number,
    toX: (tx: number) => number,
    toY: (ty: number) => number,
  ): void {
    for (let i = 0; i < mapSpec.portals.length; i++) {
      const p = mapSpec.portals[i]!;
      const px = toX(p.tx);
      const py = toY(p.ty);
      ctx.strokeStyle = '#5ee8ff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(4, 2.8 * scale), 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(77, 216, 255, 0.45)';
      ctx.fill();
    }
    for (let i = 0; i < mapSpec.npcs.length; i++) {
      const n = mapSpec.npcs[i]!;
      ctx.fillStyle = '#5ee69c';
      ctx.fillRect(toX(n.tx) - 2.5, toY(n.ty) - 2.5, 5, 5);
    }
    for (let i = 0; i < mapSpec.chests.length; i++) {
      const c = mapSpec.chests[i]!;
      ctx.fillStyle = '#ffe052';
      ctx.fillRect(toX(c.tx) - 2.5, toY(c.ty) - 2.5, 5, 5);
    }
  }

  private drawDynamicEntities(
    ctx: CanvasRenderingContext2D,
    toX: (tx: number) => number,
    toY: (ty: number) => number,
  ): void {
    for (let i = 0; i < this.store.entities.length; i++) {
      const ent = this.store.entities[i];
      if (!ent || !ent.active) continue;
      const ex = toX(ent.tx);
      const ey = toY(ent.ty);
      if (ent.kind === ENTITY_KIND.MONSTER) {
        ctx.fillStyle = '#ff4f6d';
        ctx.fillRect(ex - 2, ey - 2, 4, 4);
      } else if (ent.kind === ENTITY_KIND.PLAYER && ent.entityId !== this.store.selfId) {
        ctx.fillStyle = '#6ec8ff';
        ctx.beginPath();
        ctx.arc(ex, ey, 3, 0, Math.PI * 2);
        ctx.fill();
      } else if (ent.kind === ENTITY_KIND.GROUND_DROP) {
        ctx.fillStyle = '#ffe066';
        ctx.fillRect(ex - 1, ey - 1, 2, 2);
      }
    }
  }

  private drawHeroArrow(
    ctx: CanvasRenderingContext2D,
    toX: (tx: number) => number,
    toY: (ty: number) => number,
  ): void {
    const hx = toX(this.store.selfTx);
    const hy = toY(this.store.selfTy);
    const selfEnt = this.store.getEntityById(this.store.selfId);
    const dir = selfEnt ? selfEnt.facingAndFlags & 0x07 : 0;
    const angle = ((dir * 45) - 90) * (Math.PI / 180);
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(angle);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(-4, -4);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private makeZoomBtn(label: string, title: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ro-zoom-btn';
    btn.textContent = label;
    btn.title = title;
    btn.addEventListener('click', onClick);
    return btn;
  }

  private makeMicroBtn(label: string, title: string, className: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = className;
    btn.textContent = label;
    btn.title = title;
    btn.setAttribute('aria-label', title);
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      onClick();
    });
    return btn;
  }
}
