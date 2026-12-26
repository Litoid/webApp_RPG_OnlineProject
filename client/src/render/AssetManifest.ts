// made by alienGraphs | client/src/render/AssetManifest.ts
import {
  CHAR_CLASS,
  ENTITY_ANIM_STATE,
  ITEM_ID,
  MONSTER_ARCHETYPE,
  NPC_KIND,
} from '@rpg/shared';
import { ProceduralRoAtlas, type SpriteSource } from './ProceduralRoAtlas.js';
import { SparkArtAtlas, type PortraitMood } from './SparkArtAtlas.js';
import type { BaseDir5 } from './SpriteDirections.js';
import { SpritePaletteSwapCache, sliceSpriteGrid } from './SpritePaletteSwap.js';

// ===== MANIFEST KEYS =====
export type ManifestKey =
  | 'player_magi_fighter'
  | 'player_magi_fighter_f'
  | 'player_magick_archer'
  | 'player_magick_archer_m'
  | 'boss_void_weaver'
  | 'monster_crawler'
  | 'monster_gunner'
  | 'monster_hive_pod'
  | 'monster_poring'
  | 'monster_hell_elite'
  | 'npc_healer'
  | 'npc_kafra'
  | 'npc_stylist'
  | 'portrait_magi_fighter'
  | 'portrait_magi_fighter_f'
  | 'portrait_magick_archer'
  | 'portrait_magick_archer_m'
  | 'skill_icons'
  | 'player_novice'
  | 'monster_drops'
  | 'monster_poporing'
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

// ===== ASSET MANIFEST =====
export class AssetManifest {
  readonly procedural: ProceduralRoAtlas;
  readonly sparkArt: SparkArtAtlas;
  private readonly overrides = new Map<ManifestKey, HTMLImageElement>();
  private readonly overrideUrls = new Map<ManifestKey, string>();
  private readonly slicedFrames = new Map<ManifestKey, HTMLCanvasElement[]>();
  private readonly spellIconDataUrls = new Map<number, string>();
  private readonly playerPaletteCache = new SpritePaletteSwapCache();

  constructor() {
    this.procedural = new ProceduralRoAtlas();
    this.sparkArt = new SparkArtAtlas();
  }

  async load(manifestUrl = '/assets/manifest.json'): Promise<void> {
    try {
      const resp = await fetch(manifestUrl, { cache: 'no-cache' });
      if (!resp.ok) return;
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
        this.onImageLoaded(key, img);
        resolve();
      };
      img.onerror = () => resolve();
      img.src = url;
    });
  }

  private onImageLoaded(key: ManifestKey, img: HTMLImageElement): void {
    if (key === 'boss_void_weaver') {
      this.slicedFrames.set(key, sliceSpriteGrid(img, 2, 2));
    } else if (
      key === 'monster_crawler' ||
      key === 'monster_gunner' ||
      key === 'monster_hive_pod' ||
      key === 'monster_poring'
    ) {
      this.slicedFrames.set(key, sliceSpriteGrid(img, 2, 1));
    } else if (key === 'skill_icons') {
      const cells = sliceSpriteGrid(img, 4, 3);
      this.slicedFrames.set(key, cells);
      for (let i = 0; i < cells.length; i++) {
        const cell = cells[i];
        if (cell) {
          this.spellIconDataUrls.set(i + 1, cell.toDataURL('image/png'));
        }
      }
    } else if (
      key === 'player_magi_fighter' ||
      key === 'player_magi_fighter_f' ||
      key === 'player_magick_archer' ||
      key === 'player_magick_archer_m'
    ) {
      this.playerPaletteCache.clear();
    }
  }

  // ===== PLAYER SPRITES =====
  getPlayerAppearanceFrame(
    classId: number,
    hairStyle: number,
    hairColor: number,
    outfitPalette: number,
    baseDir5: BaseDir5,
    animState: number,
    frameIdx: number,
    gender = 0,
  ): SpriteSource {
    const isArcher = classId === CHAR_CLASS.MAGICK_ARCHER;
    const isFemale = gender === 1;
    const key: ManifestKey = isArcher
      ? isFemale
        ? 'player_magick_archer'
        : 'player_magick_archer_m'
      : isFemale
        ? 'player_magi_fighter_f'
        : 'player_magi_fighter';
    const fallbackKey: ManifestKey = isArcher ? 'player_magick_archer' : 'player_magi_fighter';
    const sheet = this.overrides.get(key) ?? this.overrides.get(fallbackKey);
    if (!sheet) {
      return this.procedural.getPlayerFrame(baseDir5, animState, frameIdx);
    }
    const frames = this.playerPaletteCache.getSwappedFrames(
      sheet,
      classId,
      hairStyle,
      hairColor,
      outfitPalette,
      isFemale ? 1 : 0,
    );
    const cellIdx = resolvePlayerCellIndex(baseDir5, animState, frameIdx);
    return frames[cellIdx] ?? frames[0] ?? sheet;
  }

  getPlayerSprite(
    frameIdx: number,
    dirOrFacingBack: BaseDir5 | boolean,
    animState: number = ENTITY_ANIM_STATE.IDLE,
  ): SpriteSource {
    const baseDir5: BaseDir5 =
      typeof dirOrFacingBack === 'boolean' ? (dirOrFacingBack ? 4 : 0) : dirOrFacingBack;
    if (this.overrides.has('player_magi_fighter')) {
      return this.getPlayerAppearanceFrame(
        CHAR_CLASS.MAGI_FIGHTER,
        0,
        0,
        0,
        baseDir5,
        animState,
        frameIdx,
        0,
      );
    }
    const ov = this.overrides.get('player_novice');
    if (ov) return ov;
    return this.procedural.getPlayerFrame(baseDir5, animState, frameIdx);
  }

  // ===== MONSTER & NPC SPRITES =====
  getNpcSprite(npcKind: number): SpriteSource | undefined {
    const key: ManifestKey | null =
      npcKind === NPC_KIND.HEALER
        ? 'npc_healer'
        : npcKind === NPC_KIND.KAFRA_WARP
          ? 'npc_kafra'
          : npcKind === NPC_KIND.STYLIST
            ? 'npc_stylist'
            : null;
    if (!key) return undefined;
    return this.overrides.get(key);
  }

  getMonsterSprite(
    archetype: number,
    frameIdx: number,
    baseDir5: BaseDir5 = 0,
    animState: number = ENTITY_ANIM_STATE.IDLE,
  ): SpriteSource {
    if (archetype === MONSTER_ARCHETYPE.VOID_WEAVER) {
      const bossFrames = this.slicedFrames.get('boss_void_weaver');
      if (bossFrames && bossFrames.length >= 4) {
        if (animState === ENTITY_ANIM_STATE.HIT) return bossFrames[3]!;
        if (animState === ENTITY_ANIM_STATE.ATTACK || animState === ENTITY_ANIM_STATE.CAST) {
          return bossFrames[2]!;
        }
        return bossFrames[(frameIdx & 1) === 0 ? 0 : 1]!;
      }
      const ov = this.overrides.get('boss_void_weaver') ?? this.overrides.get('monster_void_weaver');
      if (ov) return ov;
    }

    if (archetype === MONSTER_ARCHETYPE.HELL_ELITE) {
      const elite = this.overrides.get('monster_hell_elite');
      if (elite) return elite;
      return this.procedural.getMonsterFrame(MONSTER_ARCHETYPE.VOID_WEAVER, baseDir5, animState, frameIdx);
    }

    const key: ManifestKey =
      archetype === MONSTER_ARCHETYPE.CRAWLER
        ? 'monster_crawler'
        : archetype === MONSTER_ARCHETYPE.GUNNER
          ? 'monster_gunner'
          : archetype === MONSTER_ARCHETYPE.HIVE_POD
            ? 'monster_hive_pod'
            : 'monster_poring';

    const sliced = this.slicedFrames.get(key);
    if (sliced && sliced.length >= 2) {
      return sliced[frameIdx & 1]!;
    }
    const ov = this.overrides.get(key);
    if (ov) return ov;
    return this.procedural.getMonsterFrame(archetype, baseDir5, animState, frameIdx);
  }

  // ===== DROPS, ICONS & PORTRAITS =====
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

  getPortraitUrl(
    mood: PortraitMood = 'normal',
    classId: number = CHAR_CLASS.MAGI_FIGHTER,
    gender = 0,
  ): string {
    const isArcher = classId === CHAR_CLASS.MAGICK_ARCHER;
    const isFemale = gender === 1;
    const key: ManifestKey = isArcher
      ? isFemale
        ? 'portrait_magick_archer'
        : 'portrait_magick_archer_m'
      : isFemale
        ? 'portrait_magi_fighter_f'
        : 'portrait_magi_fighter';
    const fallbackKey: ManifestKey = isArcher ? 'portrait_magick_archer' : 'portrait_magi_fighter';
    const url = this.overrideUrls.get(key) ?? this.overrideUrls.get(fallbackKey);
    if (url) return url;
    return this.sparkArt.getPortraitUrl(mood);
  }

  getSpellIconUrl(spellId: number): string {
    if (spellId >= 1 && spellId <= 12) {
      const slicedUrl = this.spellIconDataUrls.get(spellId);
      if (slicedUrl) return slicedUrl;
    }
    return this.sparkArt.getSpellIconUrl(spellId);
  }

  getItemIconUrl(itemId: number): string {
    return this.sparkArt.getItemIconUrl(itemId);
  }

  getEmoteCanvas(emoteId: number, nowMs = 0): HTMLCanvasElement {
    return this.sparkArt.getEmoteCanvas(emoteId, nowMs);
  }
}

// ===== FRAME INDEX RESOLVER =====
function resolvePlayerCellIndex(baseDir5: BaseDir5, animState: number, frameIdx: number): number {
  const isAction = animState === ENTITY_ANIM_STATE.ATTACK || animState === ENTITY_ANIM_STATE.CAST;
  const isWalk = animState === ENTITY_ANIM_STATE.WALK;
  const step = frameIdx & 3;

  // Row 0: [0]=Front Idle, [1]=Front Walk L, [2]=Front Walk R, [3]=Front Attack/Cast
  // Row 1: [4]=Side Idle L, [5]=Side Walk L, [6]=Back Idle, [7]=Back Walk
  if (baseDir5 <= 1) {
    if (isAction) return 3;
    if (isWalk) return step === 0 ? 1 : step === 2 ? 2 : 0;
    return 0;
  }
  if (baseDir5 === 2) {
    if (isAction) return 3;
    if (isWalk) return (step & 1) === 0 ? 5 : 4;
    return 4;
  }
  if (isAction) return 6;
  if (isWalk) return (step & 1) === 0 ? 7 : 6;
  return 6;
}
