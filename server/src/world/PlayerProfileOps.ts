// made by alienGraphs | server/src/world/PlayerProfileOps.ts
import {
  CHAR_CLASS,
  EQUIP_SLOT,
  EQUIP_SLOT_COUNT,
  HAIR_COLOR_COUNT,
  HAIR_STYLE_COUNT,
  HOTBAR_SLOT_COUNT,
  OUTFIT_PALETTE_COUNT,
  SPELLBOOK_SPELLS,
  getClassSpec,
  type S2CCharacterProfilePacket,
} from '@rpg/shared';
import type { PlayerPool } from './PlayerPool.js';
import type { PlayerProgression } from './PlayerProgression.js';

const SPELL_COUNT = SPELLBOOK_SPELLS.length;

// ===== SANITIZE & CREATE / STYLE =====
export function sanitizeCharName(raw: string): string {
  const cleaned = raw.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 18);
  return cleaned.length > 0 ? cleaned : 'Adventurer';
}

export function applyCharacterCreation(
  pool: PlayerPool,
  prog: PlayerProgression,
  slot: number,
  rawClassId: number,
  rawHairStyle: number,
  rawHairColor: number,
  rawOutfitPalette: number,
  rawName: string,
  rawGender: number = 0,
): void {
  const classId = rawClassId === CHAR_CLASS.MAGICK_ARCHER ? CHAR_CLASS.MAGICK_ARCHER : CHAR_CLASS.MAGI_FIGHTER;
  const hairStyle = Math.max(0, Math.min(HAIR_STYLE_COUNT - 1, rawHairStyle | 0));
  const hairColor = Math.max(0, Math.min(Math.min(7, HAIR_COLOR_COUNT - 1), rawHairColor | 0));
  const outfitPalette = Math.max(0, Math.min(Math.min(7, OUTFIT_PALETTE_COUNT - 1), rawOutfitPalette | 0));
  const gender = rawGender ? 1 : 0;
  const safeName = sanitizeCharName(rawName);
  const spec = getClassSpec(classId);
  const wasCreated = (prog.charCreated[slot] ?? 0) === 1;
  const prevClass = prog.charClass[slot] ?? 0;

  prog.charClass[slot] = classId;
  prog.hairStyle[slot] = hairStyle;
  prog.hairColor[slot] = hairColor;
  prog.outfitPalette[slot] = outfitPalette;
  prog.gender[slot] = gender;
  prog.charNames[slot] = safeName;

  const spBase = slot * SPELL_COUNT;
  const hbBase = slot * HOTBAR_SLOT_COUNT;
  const sigIdx = spec.signatureSpellId - 1;

  if (!wasCreated) {
    prog.charCreated[slot] = 1;
    prog.str[slot] = spec.baseStats[0];
    prog.agi[slot] = spec.baseStats[1];
    prog.vit[slot] = spec.baseStats[2];
    prog.int[slot] = spec.baseStats[3];
    prog.dex[slot] = spec.baseStats[4];
    prog.luk[slot] = spec.baseStats[5];
    const eqBase = slot * EQUIP_SLOT_COUNT;
    prog.equipIds[eqBase + EQUIP_SLOT.WEAPON] = spec.starterWeaponId;
    prog.equipRarities[eqBase + EQUIP_SLOT.WEAPON] = 0;
    for (let i = 0; i < HOTBAR_SLOT_COUNT; i++) {
      prog.hotbar[hbBase + i] = spec.starterHotbar[i] ?? 0;
    }
    if (sigIdx >= 0 && sigIdx < SPELL_COUNT) {
      prog.spellLevels[spBase + sigIdx] = Math.max(1, prog.spellLevels[spBase + sigIdx] ?? 0);
    }
    const d = prog.recalcDerivedStats(slot);
    pool.hp[slot] = d.maxHp;
    pool.sp[slot] = d.maxSp;
  } else {
    if (sigIdx >= 0 && sigIdx < SPELL_COUNT) {
      prog.spellLevels[spBase + sigIdx] = Math.max(1, prog.spellLevels[spBase + sigIdx] ?? 0);
    }
    if (prevClass !== classId) {
      const oldSig = getClassSpec(prevClass).signatureSpellId;
      if ((prog.hotbar[hbBase] ?? 0) === oldSig) {
        prog.hotbar[hbBase] = spec.signatureSpellId;
      }
    }
    prog.recalcDerivedStats(slot);
  }
  pool.dirtyMask[slot] = 1;
}

export function buildCharacterProfilePacket(
  prog: PlayerProgression,
  slot: number,
): S2CCharacterProfilePacket {
  return {
    created: prog.charCreated[slot] ?? 0,
    classId: prog.charClass[slot] ?? 0,
    hairStyle: prog.hairStyle[slot] ?? 0,
    gender: prog.gender[slot] ?? 0,
    hairColor: prog.hairColor[slot] ?? 0,
    outfitPalette: prog.outfitPalette[slot] ?? 0,
    difficulty: prog.difficulty[slot] ?? 0,
    name: prog.charNames[slot] ?? '',
  };
}
