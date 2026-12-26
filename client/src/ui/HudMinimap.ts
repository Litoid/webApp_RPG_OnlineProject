// made by alienGraphs | client/src/ui/HudMinimap.ts
import {
  ENTITY_KIND,
  MAP_ID,
  MAP_SIZE,
  SAFE_ZONE_MAX,
  SAFE_ZONE_MIN,
  getMapSpec,
  isSafeTileOnMap,
} from '@rpg/shared';
import type { WorldStateStore } from '../net/WorldStateStore.js';

const ZOOM_LEVELS = [1, 1.8, 3] as const;

// ===== TOP-RIGHT TWILIGHT MINIMAP =====
export class HudMinimap {
  readonly root: HTMLDivElement;
  private readonly store: WorldStateStore;
  private readonly titleBtn: HTMLButtonElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly coordsEl: HTMLSpanElement;
  private readonly zoneEl: HTMLSpanElement;
  private zoomIdx = 0;
  private collapsed = false;

  constructor(store: WorldStateStore) {
    this.store = store;
    this.root = document.createElement('div');
    this.root.id = 'ro-minimap-win';
    this.root.className = 'ro-window ro-minimap-win';

    const hdr = document.createElement('div');
    hdr.className = 'ro-minimap-hdr';
    this.titleBtn = document.createElement('button');
    this.titleBtn.type = 'button';
    this.titleBtn.className = 'ro-minimap-title';
    this.titleBtn.title = 'Collapse or expand minimap';
    this.titleBtn.textContent = 'Starhaven Base';
    this.titleBtn.addEventListener('click', () => this.toggleCollapse());

    const zoomWrap = document.createElement('div');
    zoomWrap.className = 'ro-minimap-zoom';
    const zoomOutBtn = document.createElement('button');
    zoomOutBtn.type = 'button';
    zoomOutBtn.className = 'ro-zoom-btn';
    zoomOutBtn.textContent = '−';
    zoomOutBtn.title = 'Zoom Out';
    zoomOutBtn.addEventListener('click', () => {
      this.zoomIdx = Math.max(0, this.zoomIdx - 1);
    });
    const zoomInBtn = document.createElement('button');
    zoomInBtn.type = 'button';
    zoomInBtn.className = 'ro-zoom-btn';
    zoomInBtn.textContent = '+';
    zoomInBtn.title = 'Zoom In';
    zoomInBtn.addEventListener('click', () => {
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

    this.root.append(hdr, this.canvas, foot);
  }

  toggleCollapse(): void {
    this.collapsed = !this.collapsed;
    this.canvas.classList.toggle('ro-hidden', this.collapsed);
  }

  update(): void {
    const mapSpec = getMapSpec(this.store.currentMapId);
    this.titleBtn.textContent = mapSpec.name;
    this.coordsEl.textContent = `(${this.store.selfTx}, ${this.store.selfTy})`;
    const safe = isSafeTileOnMap(this.store.currentMapId, this.store.selfTx, this.store.selfTy);
    this.zoneEl.textContent = safe ? 'Safe' : 'Field';
    this.zoneEl.className = safe ? 'ro-badge ro-badge-safe' : 'ro-badge ro-badge-field';

    const ctx = this.ctx;
    if (!ctx || this.collapsed) return;
    const size = this.canvas.width;
    const zoom = ZOOM_LEVELS[this.zoomIdx] ?? 1;
    const viewSpan = MAP_SIZE / zoom;
    const half = viewSpan / 2;
    const camX = Math.max(0, Math.min(MAP_SIZE - viewSpan, this.store.selfTx - half));
    const camY = Math.max(0, Math.min(MAP_SIZE - viewSpan, this.store.selfTy - half));
    const scale = size / viewSpan;

    // Background twilight terrain
    ctx.fillStyle = mapSpec.id === MAP_ID.VOID_VAULT ? '#0b0a1f' : mapSpec.id === MAP_ID.STARHAVEN_BASE ? '#131d3d' : '#101830';
    ctx.fillRect(0, 0, size, size);

    // Subtle grid
    ctx.strokeStyle = 'rgba(121, 184, 255, 0.08)';
    ctx.lineWidth = 1;
    for (let g = 0; g <= MAP_SIZE; g += 16) {
      const gx = (g - camX) * scale;
      const gy = (g - camY) * scale;
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, size); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(size, gy); ctx.stroke();
    }

    // Plaza / dungeon chambers
    if (mapSpec.hasSafeCenterPlaza) {
      const px = (SAFE_ZONE_MIN - camX) * scale;
      const py = (SAFE_ZONE_MIN - camY) * scale;
      const pw = (SAFE_ZONE_MAX - SAFE_ZONE_MIN + 1) * scale;
      ctx.fillStyle = mapSpec.id === MAP_ID.STARHAVEN_BASE ? 'rgba(92, 130, 210, 0.34)' : 'rgba(110, 145, 220, 0.28)';
      ctx.fillRect(px, py, pw, pw);
      ctx.strokeStyle = 'rgba(245, 215, 130, 0.6)';
      ctx.strokeRect(px, py, pw, pw);
    } else {
      ctx.fillStyle = 'rgba(108, 72, 170, 0.26)';
      ctx.fillRect((24 - camX) * scale, (14 - camY) * scale, 80 * scale, 104 * scale);
      ctx.strokeStyle = 'rgba(170, 120, 255, 0.5)';
      ctx.strokeRect((24 - camX) * scale, (14 - camY) * scale, 80 * scale, 104 * scale);
    }

    // Portals (cyan), NPCs (green), Chests (gold)
    for (let i = 0; i < mapSpec.portals.length; i++) {
      const p = mapSpec.portals[i]!;
      ctx.fillStyle = '#4dd8ff';
      ctx.beginPath();
      ctx.arc((p.tx - camX) * scale, (p.ty - camY) * scale, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < mapSpec.npcs.length; i++) {
      const n = mapSpec.npcs[i]!;
      ctx.fillStyle = '#5ee69c';
      ctx.fillRect((n.tx - camX) * scale - 2.5, (n.ty - camY) * scale - 2.5, 5, 5);
    }
    for (let i = 0; i < mapSpec.chests.length; i++) {
      const c = mapSpec.chests[i]!;
      ctx.fillStyle = '#ffe052';
      ctx.fillRect((c.tx - camX) * scale - 2.5, (c.ty - camY) * scale - 2.5, 5, 5);
    }

    // Dynamic entities
    for (let i = 0; i < this.store.entities.length; i++) {
      const ent = this.store.entities[i];
      if (!ent || !ent.active) continue;
      const ex = (ent.tx - camX) * scale;
      const ey = (ent.ty - camY) * scale;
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

    // Hero directional arrow
    const hx = (this.store.selfTx - camX) * scale;
    const hy = (this.store.selfTy - camY) * scale;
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
}
