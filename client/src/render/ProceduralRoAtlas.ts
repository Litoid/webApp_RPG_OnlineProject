import {
  ITEM_ID,
  MONSTER_ARCHETYPE,
} from '@rpg/shared';
import {
  paintDropSprite,
  paintNoviceFrame,
  paintSkillIcon,
  paintSlimeSprite,
} from './ProceduralSprites.js';

export type SpriteSource = HTMLCanvasElement | HTMLImageElement;

export class ProceduralRoAtlas {
  readonly noviceFront: readonly HTMLCanvasElement[];
  readonly noviceBack: readonly HTMLCanvasElement[];
  readonly poringFrames: readonly HTMLCanvasElement[];
  readonly dropsFrames: readonly HTMLCanvasElement[];
  readonly poporingFrames: readonly HTMLCanvasElement[];
  readonly dropJellopy: HTMLCanvasElement;
  readonly dropPotion: HTMLCanvasElement;
  readonly dropCard: HTMLCanvasElement;
  readonly skillSoulBolt: HTMLCanvasElement;
  readonly skillFirstAid: HTMLCanvasElement;
  readonly skillMagnumBreak: HTMLCanvasElement;
  readonly skillDataUrls: readonly string[];

  constructor() {
    this.noviceFront = [
      paintNoviceFrame(0, false),
      paintNoviceFrame(1, false),
      paintNoviceFrame(2, false),
      paintNoviceFrame(3, false),
    ];
    this.noviceBack = [
      paintNoviceFrame(0, true),
      paintNoviceFrame(1, true),
      paintNoviceFrame(2, true),
      paintNoviceFrame(3, true),
    ];
    this.poringFrames = [
      paintSlimeSprite('#ff96b8', '#ffc4d7', '#e36491', '#5a223a', 0),
      paintSlimeSprite('#ff96b8', '#ffc4d7', '#e36491', '#5a223a', 1),
    ];
    this.dropsFrames = [
      paintSlimeSprite('#ffaa55', '#ffd29e', '#de7628', '#5c2d12', 0),
      paintSlimeSprite('#ffaa55', '#ffd29e', '#de7628', '#5c2d12', 1),
    ];
    this.poporingFrames = [
      paintSlimeSprite('#67d982', '#a8f2b8', '#3ba857', '#1b4f2b', 0),
      paintSlimeSprite('#67d982', '#a8f2b8', '#3ba857', '#1b4f2b', 1),
    ];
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

  getMonsterFrame(archetype: number, frameIdx: number): HTMLCanvasElement {
    const f = frameIdx & 1;
    if (archetype === MONSTER_ARCHETYPE.DROPS) {
      return this.dropsFrames[f] ?? this.dropsFrames[0]!;
    }
    if (archetype === MONSTER_ARCHETYPE.POPORING) {
      return this.poporingFrames[f] ?? this.poporingFrames[0]!;
    }
    return this.poringFrames[f] ?? this.poringFrames[0]!;
  }

  getDropSprite(itemId: number): HTMLCanvasElement {
    if (itemId === ITEM_ID.RED_POTION) {
      return this.dropPotion;
    }
    if (itemId === ITEM_ID.GOLDEN_PORING_CARD) {
      return this.dropCard;
    }
    return this.dropJellopy;
  }

  getSkillDataUrl(slotId: number): string {
    return this.skillDataUrls[slotId] ?? this.skillDataUrls[0]!;
  }
}
