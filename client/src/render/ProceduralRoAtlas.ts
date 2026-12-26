// made by alienGraphs | client/src/render/ProceduralRoAtlas.ts
import {
  ENTITY_ANIM_STATE,
  ITEM_ID,
  MONSTER_ARCHETYPE,
} from '@rpg/shared';
import { paintNoviceDirFrame } from './ProceduralCharacters.js';
import { paintSlimeDirFrame } from './ProceduralMonsters.js';
import {
  paintDropSprite,
  paintSkillIcon,
} from './ProceduralSprites.js';
import type { BaseDir5 } from './SpriteDirections.js';

export type SpriteSource = HTMLCanvasElement | HTMLImageElement;

const BASE_DIRS: readonly BaseDir5[] = [0, 1, 2, 3, 4];

const PLAYER_STATES: readonly number[] = [
  ENTITY_ANIM_STATE.IDLE,
  ENTITY_ANIM_STATE.WALK,
  ENTITY_ANIM_STATE.CAST,
  ENTITY_ANIM_STATE.ATTACK,
  ENTITY_ANIM_STATE.HIT,
  ENTITY_ANIM_STATE.DEAD,
];

const MONSTER_STATES: readonly number[] = [
  ENTITY_ANIM_STATE.IDLE,
  ENTITY_ANIM_STATE.WALK,
  ENTITY_ANIM_STATE.ATTACK,
  ENTITY_ANIM_STATE.HIT,
  ENTITY_ANIM_STATE.DEAD,
];

const ALL_ARCHETYPES: readonly number[] = [
  MONSTER_ARCHETYPE.PORING,
  MONSTER_ARCHETYPE.DROPS,
  MONSTER_ARCHETYPE.POPORING,
  MONSTER_ARCHETYPE.CRAWLER,
  MONSTER_ARCHETYPE.GUNNER,
  MONSTER_ARCHETYPE.HIVE_POD,
  MONSTER_ARCHETYPE.VOID_WEAVER,
];

function stateFrameCount(animState: number): number {
  return animState === ENTITY_ANIM_STATE.WALK ? 4 : 1;
}

function monsterFrameCount(animState: number): number {
  return animState === ENTITY_ANIM_STATE.IDLE || animState === ENTITY_ANIM_STATE.WALK ? 2 : 1;
}

export class ProceduralRoAtlas {
  readonly dropJellopy: HTMLCanvasElement;
  readonly dropPotion: HTMLCanvasElement;
  readonly dropCard: HTMLCanvasElement;
  readonly skillSoulBolt: HTMLCanvasElement;
  readonly skillFirstAid: HTMLCanvasElement;
  readonly skillMagnumBreak: HTMLCanvasElement;
  readonly skillDataUrls: readonly string[];

  private readonly playerFrames: Map<number, HTMLCanvasElement> = new Map();
  private readonly monsterFrames: Map<number, HTMLCanvasElement> = new Map();

  constructor() {
    for (let di = 0; di < BASE_DIRS.length; di++) {
      const dir5 = BASE_DIRS[di]!;
      for (let si = 0; si < PLAYER_STATES.length; si++) {
        const state = PLAYER_STATES[si]!;
        const frames = stateFrameCount(state);
        for (let f = 0; f < frames; f++) {
          const key = (dir5 << 8) | (state << 4) | f;
          this.playerFrames.set(key, paintNoviceDirFrame(dir5, state, f));
        }
      }
    }

    for (let ai = 0; ai < ALL_ARCHETYPES.length; ai++) {
      const arch = ALL_ARCHETYPES[ai]!;
      for (let di = 0; di < BASE_DIRS.length; di++) {
        const dir5 = BASE_DIRS[di]!;
        for (let si = 0; si < MONSTER_STATES.length; si++) {
          const state = MONSTER_STATES[si]!;
          const frames = monsterFrameCount(state);
          for (let f = 0; f < frames; f++) {
            const key = (arch << 12) | (dir5 << 8) | (state << 4) | f;
            this.monsterFrames.set(key, paintSlimeDirFrame(arch, dir5, state, f));
          }
        }
      }
    }

    this.dropJellopy = paintDropSprite(ITEM_ID.JELLOPY);
    this.dropPotion = paintDropSprite(ITEM_ID.RED_POTION);
    this.dropCard = paintDropSprite(ITEM_ID.GOLDEN_PORING_CARD);
    this.skillSoulBolt = paintSkillIcon(1);
    this.skillFirstAid = paintSkillIcon(2);
    this.skillMagnumBreak = paintSkillIcon(3);
    this.skillDataUrls = [
      this.skillSoulBolt.toDataURL('image/png'),
      this.skillFirstAid.toDataURL('image/png'),
      this.skillMagnumBreak.toDataURL('image/png'),
    ];
  }

  getPlayerFrame(baseDir5: BaseDir5, animState: number, frameIdx: number): HTMLCanvasElement {
    const normalizedState =
      animState === ENTITY_ANIM_STATE.WALK ||
      animState === ENTITY_ANIM_STATE.CAST ||
      animState === ENTITY_ANIM_STATE.ATTACK ||
      animState === ENTITY_ANIM_STATE.HIT ||
      animState === ENTITY_ANIM_STATE.DEAD
        ? animState
        : ENTITY_ANIM_STATE.IDLE;
    const f = normalizedState === ENTITY_ANIM_STATE.WALK ? frameIdx & 3 : 0;
    const key = (baseDir5 << 8) | (normalizedState << 4) | f;
    return this.playerFrames.get(key) ?? this.playerFrames.get(0)!;
  }

  getMonsterFrame(
    archetype: number,
    baseDir5: BaseDir5 = 0,
    animState: number = ENTITY_ANIM_STATE.IDLE,
    frameIdx = 0,
  ): HTMLCanvasElement {
    const arch =
      archetype >= MONSTER_ARCHETYPE.PORING && archetype <= MONSTER_ARCHETYPE.VOID_WEAVER
        ? archetype
        : MONSTER_ARCHETYPE.PORING;
    const normalizedState =
      animState === ENTITY_ANIM_STATE.WALK ||
      animState === ENTITY_ANIM_STATE.ATTACK ||
      animState === ENTITY_ANIM_STATE.HIT ||
      animState === ENTITY_ANIM_STATE.DEAD
        ? animState
        : ENTITY_ANIM_STATE.IDLE;
    const f =
      normalizedState === ENTITY_ANIM_STATE.IDLE || normalizedState === ENTITY_ANIM_STATE.WALK
        ? frameIdx & 1
        : 0;
    const key = (arch << 12) | (baseDir5 << 8) | (normalizedState << 4) | f;
    return this.monsterFrames.get(key) ?? this.monsterFrames.get(arch << 12)!;
  }

  getDropSprite(itemId: number): HTMLCanvasElement {
    if (itemId === ITEM_ID.RED_POTION) return this.dropPotion;
    if (itemId === ITEM_ID.GOLDEN_PORING_CARD) return this.dropCard;
    return this.dropJellopy;
  }

  getSkillSprite(slotId: number): HTMLCanvasElement {
    if (slotId === 1) return this.skillFirstAid;
    if (slotId === 2) return this.skillMagnumBreak;
    return this.skillSoulBolt;
  }

  getSkillDataUrl(slotId: number): string {
    return this.skillDataUrls[slotId] ?? this.skillDataUrls[0]!;
  }
}
