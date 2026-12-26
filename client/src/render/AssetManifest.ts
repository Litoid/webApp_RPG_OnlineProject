// made by alienGraphs | client/src/render/AssetManifest.ts
import { ENTITY_ANIM_STATE, ITEM_ID, MONSTER_ARCHETYPE, NPC_KIND } from '@rpg/shared';
import { ProceduralRoAtlas, type SpriteSource } from './ProceduralRoAtlas.js';
import { SparkArtAtlas, type PortraitMood } from './SparkArtAtlas.js';
import type { BaseDir5 } from './SpriteDirections.js';

export type ManifestKey =
  | 'player_novice'
  | 'portrait_normal'
  | 'npc_kafra'
  | 'npc_healer'
  | 'monster_poring'
  | 'monster_drops'
  | 'monster_poporing'
  | 'monster_crawler'
  | 'monster_gunner'
  | 'monster_hive_pod'
  | 'monster_void_weaver'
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
  readonly sparkArt: SparkArtAtlas;
  private readonly overrides: Map<ManifestKey, HTMLImageElement>;
  private readonly overrideUrls: Map<ManifestKey, string>;

  constructor() {
    this.procedural = new ProceduralRoAtlas();
    this.sparkArt = new SparkArtAtlas();
    this.overrides = new Map<ManifestKey, HTMLImageElement>();
    this.overrideUrls = new Map<ManifestKey, string>();
  }

  async load(manifestUrl = '/assets/manifest.json'): Promise<void> {
    await Promise.all([
      this.loadManifestFile(manifestUrl),
      this.loadManifestFile('/assets/portrait.json'),
    ]);
  }

  private async loadManifestFile(url: string): Promise<void> {
    try {
      const resp = await fetch(url, { cache: 'no-cache' });
      if (!resp.ok) return;
      const data = (await resp.json()) as ManifestMap;
      const keys = Object.keys(data) as ManifestKey[];
      await Promise.all(
        keys.map(async (key) => {
          const imgUrl = data[key];
          if (typeof imgUrl === 'string' && imgUrl.length > 0) {
            await this.loadImage(key, imgUrl);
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

  getSprite(key: ManifestKey): SpriteSource | undefined {
    const ov = this.overrides.get(key);
    if (ov) return ov;
    switch (key) {
      case 'player_novice':
        return this.procedural.getPlayerFrame(0, ENTITY_ANIM_STATE.IDLE, 0);
      case 'monster_poring':
        return this.procedural.getMonsterFrame(MONSTER_ARCHETYPE.PORING, 0, ENTITY_ANIM_STATE.IDLE, 0);
      case 'monster_drops':
        return this.procedural.getMonsterFrame(MONSTER_ARCHETYPE.DROPS, 0, ENTITY_ANIM_STATE.IDLE, 0);
      case 'monster_poporing':
        return this.procedural.getMonsterFrame(MONSTER_ARCHETYPE.POPORING, 0, ENTITY_ANIM_STATE.IDLE, 0);
      case 'monster_crawler':
        return this.procedural.getMonsterFrame(MONSTER_ARCHETYPE.CRAWLER, 0, ENTITY_ANIM_STATE.IDLE, 0);
      case 'monster_gunner':
        return this.procedural.getMonsterFrame(MONSTER_ARCHETYPE.GUNNER, 0, ENTITY_ANIM_STATE.IDLE, 0);
      case 'monster_hive_pod':
        return this.procedural.getMonsterFrame(MONSTER_ARCHETYPE.HIVE_POD, 0, ENTITY_ANIM_STATE.IDLE, 0);
      case 'monster_void_weaver':
        return this.procedural.getMonsterFrame(MONSTER_ARCHETYPE.VOID_WEAVER, 0, ENTITY_ANIM_STATE.IDLE, 0);
      case 'drop_jellopy':
        return this.procedural.dropJellopy;
      case 'drop_potion':
        return this.procedural.dropPotion;
      case 'drop_card':
        return this.procedural.dropCard;
      case 'skill_soul_bolt':
        return this.procedural.skillSoulBolt;
      case 'skill_first_aid':
        return this.procedural.skillFirstAid;
      case 'skill_magnum_break':
        return this.procedural.skillMagnumBreak;
      default:
        return undefined;
    }
  }

  getPlayerSheet(): HTMLImageElement | undefined {
    const ov = this.overrides.get('player_novice');
    if (ov && ov.complete && ov.naturalWidth >= ov.naturalHeight * 3) {
      return ov;
    }
    return undefined;
  }

  getNpcSprite(npcKind: number): HTMLImageElement | undefined {
    const key: ManifestKey = npcKind === NPC_KIND.HEALER ? 'npc_healer' : 'npc_kafra';
    const ov = this.overrides.get(key);
    if (ov && ov.complete && ov.naturalWidth > 0) {
      return ov;
    }
    return undefined;
  }

  getPlayerSprite(
    frameIdx: number,
    dirOrFacingBack: BaseDir5 | boolean,
    animState: number = ENTITY_ANIM_STATE.IDLE,
  ): SpriteSource {
    const ov = this.overrides.get('player_novice');
    if (ov) return ov;
    const baseDir5: BaseDir5 =
      typeof dirOrFacingBack === 'boolean' ? (dirOrFacingBack ? 4 : 0) : dirOrFacingBack;
    return this.procedural.getPlayerFrame(baseDir5, animState, frameIdx);
  }

  getMonsterSprite(
    archetype: number,
    frameIdx: number,
    baseDir5: BaseDir5 = 0,
    animState: number = ENTITY_ANIM_STATE.IDLE,
  ): SpriteSource {
    const key: ManifestKey =
      archetype === MONSTER_ARCHETYPE.DROPS
        ? 'monster_drops'
        : archetype === MONSTER_ARCHETYPE.POPORING
          ? 'monster_poporing'
          : archetype === MONSTER_ARCHETYPE.CRAWLER
            ? 'monster_crawler'
            : archetype === MONSTER_ARCHETYPE.GUNNER
              ? 'monster_gunner'
              : archetype === MONSTER_ARCHETYPE.HIVE_POD
                ? 'monster_hive_pod'
                : archetype === MONSTER_ARCHETYPE.VOID_WEAVER
                  ? 'monster_void_weaver'
                  : 'monster_poring';
    const ov = this.overrides.get(key);
    if (ov) return ov;
    return this.procedural.getMonsterFrame(archetype, baseDir5, animState, frameIdx);
  }

  getDropSprite(itemId: number): SpriteSource {
    const key: ManifestKey =
      itemId === ITEM_ID.RED_POTION
        ? 'drop_potion'
        : itemId === ITEM_ID.GOLDEN_PORING_CARD
          ? 'drop_card'
          : 'drop_jellopy';
    const ov = this.overrides.get(key);
    if (ov) return ov;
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

  getPortraitUrl(mood: PortraitMood = 'normal'): string {
    return this.overrideUrls.get('portrait_normal') ?? this.sparkArt.getPortraitUrl(mood);
  }

  getSpellIconUrl(spellId: number): string {
    return this.sparkArt.getSpellIconUrl(spellId);
  }

  getItemIconUrl(itemId: number): string {
    return this.sparkArt.getItemIconUrl(itemId);
  }

  getEmoteCanvas(emoteId: number): HTMLCanvasElement {
    return this.sparkArt.getEmoteCanvas(emoteId);
  }
}
