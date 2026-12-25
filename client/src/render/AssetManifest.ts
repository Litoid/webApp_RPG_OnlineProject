import { ITEM_ID, MONSTER_ARCHETYPE } from '@rpg/shared';
import { ProceduralRoAtlas, type SpriteSource } from './ProceduralRoAtlas.js';

export type ManifestKey =
  | 'player_novice'
  | 'monster_poring'
  | 'monster_drops'
  | 'monster_poporing'
  | 'drop_jellopy'
  | 'drop_potion'
  | 'drop_card'
  | 'tile_prontera_stone'
  | 'tile_prt_grass'
  | 'skill_soul_bolt'
  | 'skill_first_aid'
  | 'skill_magnum_break';

type ManifestMap = Partial<Record<ManifestKey, string | null>>;

export class AssetManifest {
  readonly procedural: ProceduralRoAtlas;
  private readonly overrides: Map<ManifestKey, HTMLImageElement>;
  private readonly overrideUrls: Map<ManifestKey, string>;

  constructor() {
    this.procedural = new ProceduralRoAtlas();
    this.overrides = new Map<ManifestKey, HTMLImageElement>();
    this.overrideUrls = new Map<ManifestKey, string>();
  }

  async load(manifestUrl = '/assets/manifest.json'): Promise<void> {
    try {
      const resp = await fetch(manifestUrl, { cache: 'no-cache' });
      if (!resp.ok) {
        return;
      }
      const data = (await resp.json()) as ManifestMap;
      const keys = Object.keys(data) as ManifestKey[];
      await Promise.all(
        keys.map(async (key) => {
          const url = data[key];
          if (typeof url === 'string' && url.length > 0) {
            await this.loadImage(key, url);
          }
        }),
      );
    } catch {
      return;
    }
  }

  private loadImage(key: ManifestKey, url: string): Promise<void> {
    return new Promise<void>((resolve) => {
      const img = new Image();
      img.onload = () => {
        this.overrides.set(key, img);
        this.overrideUrls.set(key, url);
        resolve();
      };
      img.onerror = () => resolve();
      img.src = url;
    });
  }

  getPlayerSprite(frameIdx: number, facingBack: boolean): SpriteSource {
    const ov = this.overrides.get('player_novice');
    if (ov) {
      return ov;
    }
    const frames = facingBack ? this.procedural.noviceBack : this.procedural.noviceFront;
    return frames[frameIdx & 3] ?? frames[0]!;
  }

  getMonsterSprite(archetype: number, frameIdx: number): SpriteSource {
    const key: ManifestKey =
      archetype === MONSTER_ARCHETYPE.DROPS
        ? 'monster_drops'
        : archetype === MONSTER_ARCHETYPE.POPORING
          ? 'monster_poporing'
          : 'monster_poring';
    const ov = this.overrides.get(key);
    if (ov) {
      return ov;
    }
    return this.procedural.getMonsterFrame(archetype, frameIdx);
  }

  getDropSprite(itemId: number): SpriteSource {
    const key: ManifestKey =
      itemId === ITEM_ID.RED_POTION
        ? 'drop_potion'
        : itemId === ITEM_ID.GOLDEN_PORING_CARD
          ? 'drop_card'
          : 'drop_jellopy';
    const ov = this.overrides.get(key);
    if (ov) {
      return ov;
    }
    return this.procedural.getDropSprite(itemId);
  }

  getSkillIconUrl(slotId: number): string {
    const key: ManifestKey =
      slotId === 1
        ? 'skill_first_aid'
        : slotId === 2
          ? 'skill_magnum_break'
          : 'skill_soul_bolt';
    return this.overrideUrls.get(key) ?? this.procedural.getSkillDataUrl(slotId);
  }
}
