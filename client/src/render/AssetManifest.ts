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
  private readonly spellIconUrls: Map<number, string>;
  private readonly itemIconUrls: Map<string, string>;
  private readonly footTrimCache: Map<string, number>;

  constructor() {
    this.procedural = new ProceduralRoAtlas();
    this.sparkArt = new SparkArtAtlas();
    this.overrides = new Map<ManifestKey, HTMLImageElement>();
    this.overrideUrls = new Map<ManifestKey, string>();
    this.spellIconUrls = new Map<number, string>();
    this.itemIconUrls = new Map<string, string>();
    this.footTrimCache = new Map<string, number>();
  }

  async load(manifestUrl = '/assets/manifest.json'): Promise<void> {
    await Promise.all([
      this.loadManifestFile(manifestUrl),
      this.loadManifestFile('/assets/portrait.json'),
      this.loadSpellIconsFile('/assets/spell_icons.json'),
      this.loadItemIconsFile('/assets/item_icons.json'),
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

  private async loadSpellIconsFile(url: string): Promise<void> {
    try {
      const resp = await fetch(url, { cache: 'no-cache' });
      if (!resp.ok) return;
      const data = (await resp.json()) as Record<string, string>;
      for (const [k, v] of Object.entries(data)) {
        const id = Number(k);
        if (Number.isFinite(id) && typeof v === 'string' && v.length > 0) {
          this.spellIconUrls.set(id, v);
        }
      }
    } catch {
      return;
    }
  }

  private async loadItemIconsFile(url: string): Promise<void> {
    try {
      const resp = await fetch(url, { cache: 'no-cache' });
      if (!resp.ok) return;
      const data = (await resp.json()) as Record<string, string>;
      for (const [k, v] of Object.entries(data)) {
        if (typeof v === 'string' && v.length > 0) {
          this.itemIconUrls.set(k, v);
        }
      }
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

  getFootTrimRatio(key: ManifestKey, cellIdx = 0, cellCount = 1): number {
    const cacheKey = `${key}:${cellIdx}:${cellCount}`;
    const cached = this.footTrimCache.get(cacheKey);
    if (cached !== undefined) return cached;

    const img = this.overrides.get(key);
    if (!img || !img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0) {
      return 0;
    }

    const cells = Math.max(1, cellCount);
    const clampedIdx = Math.max(0, Math.min(cells - 1, cellIdx));
    const cellW = Math.max(1, Math.floor(img.naturalWidth / cells));
    const cellH = img.naturalHeight;

    try {
      const scanW = Math.min(cellW, 96);
      const scanH = Math.min(cellH, 96);
      const off = document.createElement('canvas');
      off.width = scanW;
      off.height = scanH;
      const octx = off.getContext('2d');
      if (!octx) return 0;
      octx.drawImage(img, clampedIdx * cellW, 0, cellW, cellH, 0, 0, scanW, scanH);
      const pixels = octx.getImageData(0, 0, scanW, scanH).data;
      let maxOpaqueY = scanH - 1;
      let found = false;
      for (let y = scanH - 1; y >= 0 && !found; y--) {
        const rowOff = y * scanW * 4;
        for (let x = 0; x < scanW; x++) {
          if ((pixels[rowOff + x * 4 + 3] ?? 0) > 18) {
            maxOpaqueY = y;
            found = true;
            break;
          }
        }
      }
      const ratio = found ? Math.max(0, Math.min(0.42, (scanH - 1 - maxOpaqueY) / scanH)) : 0;
      this.footTrimCache.set(cacheKey, ratio);
      return ratio;
    } catch {
      this.footTrimCache.set(cacheKey, 0);
      return 0;
    }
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

  getMonsterManifestKey(archetype: number): ManifestKey {
    return archetype === MONSTER_ARCHETYPE.DROPS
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
  }

  getMonsterSprite(
    archetype: number,
    frameIdx: number,
    baseDir5: BaseDir5 = 0,
    animState: number = ENTITY_ANIM_STATE.IDLE,
  ): SpriteSource {
    const key = this.getMonsterManifestKey(archetype);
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
    return this.spellIconUrls.get(spellId) ?? this.sparkArt.getSpellIconUrl(spellId);
  }

  getNamedItemIconUrl(name: string): string | undefined {
    return this.itemIconUrls.get(name);
  }

  getItemIconUrl(itemId: number): string {
    if (itemId === ITEM_ID.RED_POTION) {
      return this.itemIconUrls.get('hp_potion') ?? this.sparkArt.getItemIconUrl(itemId);
    }
    if (itemId === ITEM_ID.MANA_CELL) {
      return this.itemIconUrls.get('mp_potion') ?? this.sparkArt.getItemIconUrl(itemId);
    }
    if (itemId === ITEM_ID.JELLOPY || itemId === ITEM_ID.GOLDEN_PORING_CARD) {
      return this.itemIconUrls.get('star_shard') ?? this.sparkArt.getItemIconUrl(itemId);
    }
    if (
      itemId === ITEM_ID.APPRENTICE_STAFF ||
      itemId === ITEM_ID.STARWOOD_STAFF ||
      itemId === ITEM_ID.NOVICE_KNIFE ||
      itemId === ITEM_ID.HUNTER_BOW
    ) {
      return this.itemIconUrls.get('staff') ?? this.sparkArt.getItemIconUrl(itemId);
    }
    return this.itemIconUrls.get('scrap') ?? this.sparkArt.getItemIconUrl(itemId);
  }

  getEmoteCanvas(emoteId: number): HTMLCanvasElement {
    return this.sparkArt.getEmoteCanvas(emoteId);
  }
}
