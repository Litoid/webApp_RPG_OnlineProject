// made by alienGraphs | client/src/render/SceneInput.ts
import type { ClientEntity } from '../net/WorldStateStore.js';
import type { CombatVfxLayer } from './CombatVfxLayer.js';
import type { IsoProjection, TileCoord } from './IsoProjection.js';

export interface SceneInputCallbacks {
  onResize: () => void;
  onTap: (sx: number, sy: number, tile: TileCoord, entity: ClientEntity | null) => void;
  hitTestEntity: (sx: number, sy: number) => ClientEntity | null;
  onAimMove?: (tx: number, ty: number) => void;
  onCancelAim?: () => void;
}

export function bindSceneInputs(
  canvas: HTMLCanvasElement,
  proj: IsoProjection,
  vfx: CombatVfxLayer,
  callbacks: SceneInputCallbacks,
): void {
  let rightDragging = false;
  let rightMoved = false;
  let lastDragX = 0;
  const activePointers = new Map<number, { x: number; y: number }>();
  let pointerDownPos: { x: number; y: number } | null = null;
  let pointerMoved = false;
  let lastPinchDist = 0;
  let lastTwoFingerX = 0;

  window.addEventListener('resize', () => callbacks.onResize());
  canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());

  canvas.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    proj.zoomBy(ev.deltaY > 0 ? 0.92 : 1.09);
  }, { passive: false });

  canvas.addEventListener('pointerdown', (ev) => {
    const rect = canvas.getBoundingClientRect();
    const sx = ev.clientX - rect.left;
    const sy = ev.clientY - rect.top;
    if (ev.button === 2) {
      rightDragging = true;
      rightMoved = false;
      lastDragX = sx;
      return;
    }
    canvas.setPointerCapture(ev.pointerId);
    activePointers.set(ev.pointerId, { x: sx, y: sy });
    if (activePointers.size === 1) {
      pointerDownPos = { x: sx, y: sy };
      pointerMoved = false;
    } else if (activePointers.size === 2) {
      pointerMoved = true;
      const pts = Array.from(activePointers.values());
      lastPinchDist = Math.hypot(pts[1]!.x - pts[0]!.x, pts[1]!.y - pts[0]!.y);
      lastTwoFingerX = (pts[0]!.x + pts[1]!.x) * 0.5;
    }
  });

  canvas.addEventListener('pointermove', (ev) => {
    const rect = canvas.getBoundingClientRect();
    const sx = ev.clientX - rect.left;
    const sy = ev.clientY - rect.top;

    if (rightDragging) {
      const dx = sx - lastDragX;
      if (Math.abs(dx) > 2) {
        rightMoved = true;
      }
      proj.orbitYaw(dx * 0.008);
      lastDragX = sx;
      return;
    }

    if (activePointers.has(ev.pointerId)) {
      activePointers.set(ev.pointerId, { x: sx, y: sy });
      if (activePointers.size === 2) {
        const pts = Array.from(activePointers.values());
        const dist = Math.hypot(pts[1]!.x - pts[0]!.x, pts[1]!.y - pts[0]!.y);
        const midX = (pts[0]!.x + pts[1]!.x) * 0.5;
        if (lastPinchDist > 8) {
          proj.zoomBy(dist / lastPinchDist);
        }
        proj.orbitYaw((midX - lastTwoFingerX) * 0.008);
        lastPinchDist = dist;
        lastTwoFingerX = midX;
        return;
      }
      if (pointerDownPos && Math.hypot(sx - pointerDownPos.x, sy - pointerDownPos.y) > 8) {
        pointerMoved = true;
      }
    }

    const hovered = proj.screenToTile(sx, sy);
    if (hovered) {
      vfx.setHoverTile(hovered.tx, hovered.ty);
      if (callbacks.onAimMove) {
        callbacks.onAimMove(hovered.tx, hovered.ty);
      }
    } else {
      vfx.setHoverTile(-1, -1);
    }
  });

  const endPointer = (ev: PointerEvent): void => {
    if (ev.button === 2) {
      if (!rightMoved && callbacks.onCancelAim) {
        callbacks.onCancelAim();
      }
      rightDragging = false;
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const sx = ev.clientX - rect.left;
    const sy = ev.clientY - rect.top;
    const wasSingleTap = activePointers.size === 1 && !pointerMoved;
    activePointers.delete(ev.pointerId);
    if (wasSingleTap) {
      const tile = proj.screenToClampedTile(sx, sy);
      const entity = callbacks.hitTestEntity(sx, sy);
      callbacks.onTap(sx, sy, tile, entity);
    }
    if (activePointers.size === 0) {
      pointerDownPos = null;
      pointerMoved = false;
      lastPinchDist = 0;
    }
  };

  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
}
