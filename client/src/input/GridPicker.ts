// made by alienGraphs | client/src/input/GridPicker.ts
import { ENTITY_KIND } from '@rpg/shared';
import type { ClientEntity, WorldStateStore } from '../net/WorldStateStore.js';
import type { IsoProjection, ScreenPoint, TileCoord } from '../render/IsoProjection.js';

export class GridPicker {
  private readonly proj: IsoProjection;
  private readonly store: WorldStateStore;
  private readonly pt: ScreenPoint = { x: 0, y: 0, depth: 0 };

  constructor(proj: IsoProjection, store: WorldStateStore) {
    this.proj = proj;
    this.store = store;
  }

  pickTile(sx: number, sy: number): TileCoord {
    return this.proj.screenToClampedTile(sx, sy);
  }

  pickEntity(sx: number, sy: number): ClientEntity | null {
    const scale = this.proj.getTileScale();
    let best: ClientEntity | null = null;
    let bestDist = Infinity;

    for (let i = 0; i < this.store.entities.length; i++) {
      const ent = this.store.entities[i];
      if (!ent || !ent.active || ent.entityId === this.store.selfId) {
        continue;
      }
      const p = this.proj.worldToScreen(ent.renderX, ent.renderY, 0, this.pt);
      const hitRadius =
        ent.kind === ENTITY_KIND.GROUND_DROP ? scale * 0.52 : scale * 0.62;
      const centerY =
        ent.kind === ENTITY_KIND.GROUND_DROP ? p.y - scale * 0.22 : p.y - scale * 0.4;
      const dx = sx - p.x;
      const dy = sy - centerY;
      const dist = Math.hypot(dx, dy);
      if (dist <= hitRadius && dist < bestDist) {
        best = ent;
        bestDist = dist;
      }
    }
    return best;
  }
}
