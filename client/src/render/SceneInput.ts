// made by alienGraphs | client/src/render/SceneInput.ts
import type { ClientEntity } from '../net/WorldStateStore.js';
import type { CombatVfxLayer } from './CombatVfxLayer.js';
import type { IsoProjection, TileCoord } from './IsoProjection.js';

// ===== INPUT CALLBACKS =====
export interface SceneInputCallbacks {
  onResize: () => void;
  onTap: (sx: number, sy: number, tile: TileCoord, entity: ClientEntity | null) => void;
  hitTestEntity: (sx: number, sy: number) => ClientEntity | null;
  onLongPress?: (sx: number, sy: number, tile: TileCoord, entity: ClientEntity) => void;
  onAimMove?: (tx: number, ty: number) => void;
  onCancelAim?: () => void;
}

// ===== SCENE INPUT BINDING =====
export function bindSceneInputs(
  canvas: HTMLCanvasElement,
  proj: IsoProjection,
  vfx: CombatVfxLayer,
  callbacks: SceneInputCallbacks,
): void {
  let rightDragging = false;
  let rightMoved = false;
  let lastDragX = 0;
  let lastDragY = 0;
  const activePointers = new Map<number, { x: number; y: number }>();
  let pointerDownPos: { x: number; y: number } | null = null;
  let pointerMoved = false;
  let longPressFired = false;
  let longPressTimer: number | null = null;
  let lastPinchDist = 0;
  let lastTwoFingerX = 0;
  let lastTwoFingerY = 0;

  const clearLongPress = (): void => {
    if (longPressTimer !== null) {
      window.clearTimeout(longPressTimer);
      longPressTimer = null;
    }
  };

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
      lastDragY = sy;
      return;
    }
    canvas.setPointerCapture(ev.pointerId);
    activePointers.set(ev.pointerId, { x: sx, y: sy });
    if (activePointers.size === 1) {
      pointerDownPos = { x: sx, y: sy };
      pointerMoved = false;
      longPressFired = false;
      clearLongPress();
      if (callbacks.onLongPress) {
        const downX = sx;
        const downY = sy;
        longPressTimer = window.setTimeout(() => {
          longPressTimer = null;
          if (activePointers.size === 1 && !pointerMoved) {
            const entity = callbacks.hitTestEntity(downX, downY);
            if (entity) {
              longPressFired = true;
              const tile = proj.screenToClampedTile(downX, downY);
              callbacks.onLongPress?.(downX, downY, tile, entity);
            }
          }
        }, 450);
      }
    } else if (activePointers.size === 2) {
      pointerMoved = true;
      clearLongPress();
      const pts = Array.from(activePointers.values());
      lastPinchDist = Math.hypot(pts[1]!.x - pts[0]!.x, pts[1]!.y - pts[0]!.y);
      lastTwoFingerX = (pts[0]!.x + pts[1]!.x) * 0.5;
      lastTwoFingerY = (pts[0]!.y + pts[1]!.y) * 0.5;
    }
  });

  canvas.addEventListener('pointermove', (ev) => {
    const rect = canvas.getBoundingClientRect();
    const sx = ev.clientX - rect.left;
    const sy = ev.clientY - rect.top;

    if (rightDragging) {
      const dx = sx - lastDragX;
      const dy = sy - lastDragY;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) rightMoved = true;
      proj.orbitYaw(dx * 0.008);
      proj.adjustTilt(dy * 0.0028);
      lastDragX = sx;
      lastDragY = sy;
      return;
    }

    if (activePointers.has(ev.pointerId)) {
      activePointers.set(ev.pointerId, { x: sx, y: sy });
      if (activePointers.size === 2) {
        const pts = Array.from(activePointers.values());
        const dist = Math.hypot(pts[1]!.x - pts[0]!.x, pts[1]!.y - pts[0]!.y);
        const midX = (pts[0]!.x + pts[1]!.x) * 0.5;
        const midY = (pts[0]!.y + pts[1]!.y) * 0.5;
        if (lastPinchDist > 8) proj.zoomBy(dist / lastPinchDist);
        proj.orbitYaw((midX - lastTwoFingerX) * 0.008);
        proj.adjustTilt((midY - lastTwoFingerY) * 0.0028);
        lastPinchDist = dist;
        lastTwoFingerX = midX;
        lastTwoFingerY = midY;
        return;
      }
      if (pointerDownPos && Math.hypot(sx - pointerDownPos.x, sy - pointerDownPos.y) > 10) {
        pointerMoved = true;
        clearLongPress();
      }
    }

    const hovered = proj.screenToTile(sx, sy);
    if (hovered) {
      vfx.setHoverTile(hovered.tx, hovered.ty);
      if (callbacks.onAimMove) callbacks.onAimMove(hovered.tx, hovered.ty);
    } else {
      vfx.setHoverTile(-1, -1);
    }
  });

  const endPointer = (ev: PointerEvent): void => {
    if (ev.button === 2) {
      if (!rightMoved && callbacks.onCancelAim) callbacks.onCancelAim();
      rightDragging = false;
      return;
    }
    clearLongPress();
    const rect = canvas.getBoundingClientRect();
    const sx = ev.clientX - rect.left;
    const sy = ev.clientY - rect.top;
    const wasSingleTap = activePointers.size === 1 && !pointerMoved && !longPressFired;
    activePointers.delete(ev.pointerId);
    if (wasSingleTap) {
      const tile = proj.screenToClampedTile(sx, sy);
      const entity = callbacks.hitTestEntity(sx, sy);
      callbacks.onTap(sx, sy, tile, entity);
    }
    if (activePointers.size === 0) {
      pointerDownPos = null;
      pointerMoved = false;
      longPressFired = false;
      lastPinchDist = 0;
    }
  };

  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
}
