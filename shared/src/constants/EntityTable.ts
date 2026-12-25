export const ENTITY_KIND = {
  PLAYER: 1,
  MONSTER: 2,
  GROUND_DROP: 3,
} as const;

export type EntityKind = (typeof ENTITY_KIND)[keyof typeof ENTITY_KIND];

export const ENTITY_ANIM_STATE = {
  IDLE: 0,
  WALK: 1,
  CAST: 2,
  HIT: 3,
  DEAD: 4,
  ATTACK: 5,
} as const;

export type EntityAnimState = (typeof ENTITY_ANIM_STATE)[keyof typeof ENTITY_ANIM_STATE];

export const ENTITY_FLAG_BITS = {
  DIR_MASK: 0x07,
  SAFE_ZONE: 0x08,
  WAKE_GRACE: 0x10,
  LOOT_LOCKED_SELF: 0x20,
} as const;

export const MONSTER_ARCHETYPE = {
  PORING: 1,
  DROPS: 2,
  POPORING: 3,
} as const;

export type MonsterArchetype = (typeof MONSTER_ARCHETYPE)[keyof typeof MONSTER_ARCHETYPE];

export const ITEM_ID = {
  JELLOPY: 1,
  RED_POTION: 2,
  GOLDEN_PORING_CARD: 3,
} as const;

export type ItemId = (typeof ITEM_ID)[keyof typeof ITEM_ID];

export const COMBAT_EVENT_FLAG_BITS = {
  RESPAWNED_TOWN: 0x01,
  COMBAT_TAGGED: 0x02,
  CRITICAL_HIT: 0x04,
  PLAYER_DIED: 0x08,
} as const;

export const AUTH_FLAG_BITS = {
  GHOST_WAKE: 0x01,
} as const;

export const RARE_ITEM_THRESHOLD = ITEM_ID.GOLDEN_PORING_CARD;

export function isRareItem(itemId: number): boolean {
  return itemId >= RARE_ITEM_THRESHOLD;
}
