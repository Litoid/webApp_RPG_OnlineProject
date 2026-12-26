// made by alienGraphs | shared/src/constants/EntityTable.ts

// ===== ENTITY KINDS & STATES =====
export const ENTITY_KIND = {
  PLAYER: 1,
  MONSTER: 2,
  GROUND_DROP: 3,
  NPC: 4,
  PORTAL: 5,
  CHEST: 6,
} as const;

export type EntityKind = (typeof ENTITY_KIND)[keyof typeof ENTITY_KIND];

export const ENTITY_ANIM_STATE = {
  IDLE: 0,
  WALK: 1,
  CAST: 2,
  HIT: 3,
  DEAD: 4,
  ATTACK: 5,
  DASH: 6,
  JUMP: 7,
  SIDE_JUMP: 8,
  KNOCKBACK: 9,
  KNOCKDOWN: 10,
} as const;

export type EntityAnimState = (typeof ENTITY_ANIM_STATE)[keyof typeof ENTITY_ANIM_STATE];

// ===== SOCIAL ACTIONS =====
export const SOCIAL_ACTION = {
  DUEL_REQ: 1,
  DUEL_ACCEPT: 2,
  DUEL_DECLINE: 3,
  TRADE_REQ: 4,
  FRIEND_REQ: 5,
  DM: 6,
} as const;

export type SocialActionType = (typeof SOCIAL_ACTION)[keyof typeof SOCIAL_ACTION];

export const ENTITY_FLAG_BITS = {
  DIR_MASK: 0x07,
  SAFE_ZONE: 0x08,
  WAKE_GRACE: 0x10,
  LOOT_LOCKED_SELF: 0x20,
  RUNNING: 0x40,
  VARIANT_SHIFT: 6,
  VARIANT_MASK: 0xc0,
} as const;

// ===== MONSTER ARCHETYPES & VARIANTS =====
export const MONSTER_ARCHETYPE = {
  PORING: 1,
  DROPS: 2,
  POPORING: 3,
  CRAWLER: 4,
  GUNNER: 5,
  NEBULA_SLIME: 1,
  SOLAR_GLOB: 2,
  VENOM_BLOB: 3,
  VOID_CRAWLER: 4,
  STAR_GUNNER: 5,
  HIVE_POD: 6,
  VOID_WEAVER: 7,
  HELL_ELITE: 8,
} as const;

export type MonsterArchetype = (typeof MONSTER_ARCHETYPE)[keyof typeof MONSTER_ARCHETYPE];

export const MONSTER_VARIANT = {
  NORMAL: 0,
  SWIFT_MINI: 1,
  ALPHA_GIANT: 2,
} as const;

export type MonsterVariant = (typeof MONSTER_VARIANT)[keyof typeof MONSTER_VARIANT];

export function getMonsterVariantScale(variant: number): number {
  if (variant === MONSTER_VARIANT.SWIFT_MINI) {
    return 0.72;
  }
  if (variant === MONSTER_VARIANT.ALPHA_GIANT) {
    return 1.65;
  }
  return 1.0;
}

export function getMonsterFootprintRadius(archetype: number, variant: number): number {
  let base = 0.55;
  if (archetype === MONSTER_ARCHETYPE.VOID_WEAVER) {
    base = 1.35;
  } else if (archetype === MONSTER_ARCHETYPE.HELL_ELITE) {
    base = 1.1;
  } else if (archetype === MONSTER_ARCHETYPE.HIVE_POD) {
    base = 0.85;
  } else if (archetype === MONSTER_ARCHETYPE.VOID_CRAWLER || archetype === MONSTER_ARCHETYPE.STAR_GUNNER) {
    base = 0.72;
  }
  return base * getMonsterVariantScale(variant);
}

export function getMonsterDisplayName(archetype: number, variant: number): string {
  let baseName = 'Nebula Slime';
  if (archetype === MONSTER_ARCHETYPE.SOLAR_GLOB) {
    baseName = 'Solar Glob';
  } else if (archetype === MONSTER_ARCHETYPE.VENOM_BLOB) {
    baseName = 'Venom Blob';
  } else if (archetype === MONSTER_ARCHETYPE.VOID_CRAWLER) {
    baseName = 'Void Crawler';
  } else if (archetype === MONSTER_ARCHETYPE.STAR_GUNNER) {
    baseName = 'Star Gunner';
  } else if (archetype === MONSTER_ARCHETYPE.HIVE_POD) {
    baseName = 'Hive Pod';
  } else if (archetype === MONSTER_ARCHETYPE.VOID_WEAVER) {
    baseName = 'Void Weaver';
  } else if (archetype === MONSTER_ARCHETYPE.HELL_ELITE) {
    baseName = 'Abyssal Dreadnought';
  }
  if (variant === MONSTER_VARIANT.SWIFT_MINI) {
    return `Swift ${baseName}`;
  }
  if (variant === MONSTER_VARIANT.ALPHA_GIANT) {
    return `Alpha ${baseName}`;
  }
  return baseName;
}

// ===== ITEM IDS =====
export const ITEM_ID = {
  JELLOPY: 1,
  RED_POTION: 2,
  GOLDEN_PORING_CARD: 3,
  XENOGEL: 1,
  NANO_MEDKIT: 2,
  STARLIGHT_CORE_CARD: 3,
  MANA_CELL: 4,
  STAR_SHARD: 5,
  NOVICE_KNIFE: 6,
  CADET_PULSEBLADE: 6,
  APPRENTICE_STAFF: 7,
  STARWOOD_STAFF: 8,
  HUNTER_BOW: 9,
  COTTON_SHIRT: 10,
  ASTRAL_COAT: 11,
  RUNE_CIRCLET: 12,
  COMET_HAT: 13,
  VOID_HELM: 14,
  STAR_RING: 15,
  NOVA_LOOP: 16,
} as const;

export type ItemId = (typeof ITEM_ID)[keyof typeof ITEM_ID];

// ===== EMOTES & TELEGRAPHS =====
export const EMOTE_ID = {
  WAVE: 1,
  HEART: 2,
  SWEAT: 3,
  EXCLAMATION: 4,
  STAR: 5,
  GG: 6,
} as const;

export type EmoteId = (typeof EMOTE_ID)[keyof typeof EMOTE_ID];

export const TELEGRAPH_SHAPE = {
  CIRCLE: 0,
  LINE: 1,
  CONE: 2,
  SELF: 3,
} as const;

export type TelegraphShape = (typeof TELEGRAPH_SHAPE)[keyof typeof TELEGRAPH_SHAPE];

export const TELEGRAPH_COLOR = {
  ENEMY_RED: 0,
  FIRE: 1,
  ICE: 2,
  LIGHTNING: 3,
  VOID: 4,
} as const;

export type TelegraphColor = (typeof TELEGRAPH_COLOR)[keyof typeof TELEGRAPH_COLOR];

// ===== COMBAT & AUTH FLAGS =====
export const COMBAT_EVENT_FLAG_BITS = {
  RESPAWNED_TOWN: 0x01,
  COMBAT_TAGGED: 0x02,
  CRITICAL_HIT: 0x04,
  PLAYER_DIED: 0x08,
  LUCKY_DODGE: 0x10,
  MISS: 0x20,
  LEVEL_UP: 0x40,
} as const;

export const AUTH_FLAG_BITS = {
  GHOST_WAKE: 0x01,
} as const;

export const RARE_ITEM_THRESHOLD = ITEM_ID.GOLDEN_PORING_CARD;

export function isRareItem(itemId: number): boolean {
  return itemId >= RARE_ITEM_THRESHOLD;
}
