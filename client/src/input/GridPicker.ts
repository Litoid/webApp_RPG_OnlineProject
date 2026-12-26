// made by alienGraphs | client/src/input/GridPicker.ts
import { ENTITY_KIND, MONSTER_ARCHETYPE } from '@rpg/shared';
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

  /** Hit-test against each entity's full visual sprite bounding box (body + head, not just feet). */
  pickEntity(sx: number, sy: number): ClientEntity | null {
    const scale = this.proj.getTileScale();
    let best: ClientEntity | null = null;
    let bestScore = Infinity;

    for (let i = 0; i < this.store.entities.length; i++) {
      const ent = this.store.entities[i];
      if (!ent || !ent.active || ent.entityId === this.store.selfId) {
        continue;
      }
      const p = this.proj.worldToScreen(ent.renderX, ent.renderY, 0, this.pt);
      const isBoss = ent.kind === ENTITY_KIND.MONSTER && ent.archetypeOrItemId === MONSTER_ARCHETYPE.VOID_WEAVER;
      let halfW = scale * 0.72;
      let topH = scale * 1.55;
      let botPad = scale * 0.25;

      if (isBoss) {
        halfW = scale * 1.15;
        topH = scale * 2.15;
        botPad = scale * 0.35;
      } else if (ent.kind === ENTITY_KIND.NPC || ent.kind === ENTITY_KIND.PORTAL) {
        halfW = scale * 0.78;
        topH = scale * 1.78;
      } else if (ent.kind === ENTITY_KIND.CHEST || ent.kind === ENTITY_KIND.GROUND_DROP) {
        halfW = scale * 0.58;
        topH = scale * 0.85;
      }

      if (sx < p.x - halfW || sx > p.x + halfW || sy < p.y - topH || sy > p.y + botPad) {
        continue;
      }
      const centerY = p.y - topH * 0.45;
      const score = Math.hypot(sx - p.x, sy - centerY);
      if (score < bestScore) {
        best = ent;
        bestScore = score;
      }
    }
    return best;
  }
}
