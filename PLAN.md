# 3D Isometric Browser RPG — Decoupled Architecture & Swarm Task Plan

## 1. Exact Folder Tree & Interface Contracts Between Tracks

### 1.1 Monorepo Folder Tree (Zero-Collision Ownership Layout)

```text
webApp_RPG_OnlineProject/
├── package.json                                  # [T0: worker-shared] npm workspaces: shared, ghost, server, client
├── tsconfig.base.json                            # [T0: worker-shared] strict TS, erasableSyntaxOnly, ES2023
├── .gitignore                                    # [T0: worker-shared] node_modules, dist, .env*
│
├── shared/                                       # [T0: worker-shared] Track 1 — Zero-dependency binary & math contracts
│   ├── package.json                              # name: "@rpg/shared"
│   ├── tsconfig.json
│   └── src/
│       ├── index.ts                              # Barrel export of all frozen contracts
│       ├── constants/
│       │   ├── SessionState.ts                   # 0=OFFLINE, 1=ACTIVE, 2=GHOST_IDLE, 3=RESYNCING + WsCloseCode (4000..4005)
│       │   ├── WorldConstants.ts                 # 128x128 grid, SafeZone [48..79], TownSpawn (64,64), AOI 8x8 cells, Tick=10Hz
│       │   ├── SkillTable.ts                     # Flat typed/tuple table for slotId 0..2 (F1..F3) -> skillId 1..3
│       │   └── EntityTable.ts                    # EntityKind (1=PLAYER, 2=MONSTER, 3=GROUND_DROP), monster & item integer IDs
│       ├── math/
│       │   ├── GridMath.ts                       # Chebyshev/Manhattan integer distance, AOI cell index, walk/safe bitmask lookup
│       │   └── CooldownMath.ts                   # uint32 tick comparisons: isSkillReady, nextReadyTick, remainingCooldownTicks
│       ├── protocol/
│       │   ├── PacketIds.ts                      # C2S (0x01..0x07) & S2C (0x81..0x8A) uint8 opcodes + fixed byte sizes
│       │   ├── BinaryView.ts                     # Safe slice-aware DataView wrapper (honors byteOffset + byteLength, little-endian)
│       │   └── Codecs.ts                         # Zero-allocation binary encoders/decoders into caller-supplied Uint8Array scratch buffers
│       └── contracts/
│           └── GhostContracts.ts                 # Pure DI interfaces: IGhostClientController, IGhostClientHost, IGhostServerParkCoordinator
│
├── ghost/                                        # [T1: worker-ghost] Track 4 — Decoupled Ghost-Idle state machines (imports @rpg/shared only)
│   ├── package.json                              # name: "@rpg/ghost"
│   ├── tsconfig.json
│   └── src/
│       ├── index.ts
│       ├── client/
│       │   ├── GhostIdleController.ts            # 180s input timer, combat-tag deferral retry, frozen snapshot latch, >250ms wake channeling flag
│       │   └── QueuedActionBuffer.ts             # Single-slot latest-intent latch (MOVE | USE_SKILL | PICKUP_DROP) + post-resync replay validator
│       └── server/
│           └── GhostParkCoordinator.ts           # Combat-tag 100-tick gate, Firestore flush handshake before S2C_GHOST_PARK_ACK, 30-tick wake grace
│
├── server/                                       # [T2: worker-server] Track 2 — Authoritative 10Hz Node.js WS engine (except src/index.ts)
│   ├── package.json                              # name: "@rpg/server" (ws, firebase-admin, @rpg/shared, @rpg/ghost)
│   ├── tsconfig.json
│   └── src/
│       ├── index.ts                              # [T5: worker-integrator] 30-line composition root wiring HTTP static + WS + Ghost + Firestore
│       ├── config/
│       │   └── ServerConfig.ts                   # PORT=8080, MAX_ACTIVE_PLAYERS=200, WS_MAX_PAYLOAD=4096, SIGTERM_TIMEOUT_MS=8000
│       ├── auth/
│       │   └── FirebaseTokenVerifier.ts          # firebase-admin verifyIdToken (Google + Anonymous UIDs), outside hot tick loop
│       ├── world/
│       │   ├── PlayerPool.ts                     # Pre-allocated SoA typed arrays (200 slots); uid->slotId Map touched ONLY on connect/disconnect
│       │   ├── MonsterPool.ts                    # Pre-allocated SoA typed arrays (128 PvE monsters outside safe zone, roam/aggro/leash)
│       │   ├── DropPool.ts                       # Pre-allocated SoA typed arrays (256 ground drops: 100-tick killer lock, 300-tick despawn)
│       │   ├── SpatialHashGrid.ts                # Flat Int16Array linked-list buckets across 16x16 AOI cells (zero per-tick heap allocs)
│       │   ├── CombatSystem.ts                   # Safe-zone gate, range check, tick cooldown check, SP cost, 0 HP -> Town (64,64) @ 50% HP
│       │   └── TickLoop.ts                       # Drift-compensated 100ms monotonic performance.now() fixed-tick loop
│       ├── net/
│       │   ├── WsGateway.ts                      # Channel cap (200), 4004 duplicate-UID eviction, 45m make-before-break nonce swap (4001)
│       │   └── StaticFileHandler.ts              # Serves pre-built client/dist on HTTP GET with immutable asset caching + /healthz
│       └── persistence/
│           └── FirestoreWriteCoalescer.ts        # Dirty-slot bitset; writes ONLY on Ghost park, disconnect, rare drop, or SIGTERM WriteBatch
│
├── client/                                       # [T3: worker-client] Track 3 — Three.js RO isometric client + WS (except index.html & src/main.ts)
│   ├── package.json                              # name: "@rpg/client" (three, firebase, vite, @rpg/shared, @rpg/ghost)
│   ├── tsconfig.json
│   ├── vite.config.ts
│   ├── index.html                                # [T5: worker-integrator] Mount root & RO HUD window containers
│   ├── public/
│   │   └── assets/
│   │       └── manifest.json                     # [T3: worker-client] Swappable sprite/tile override map (empty overrides fall back to procedural RO art)
│   └── src/
│       ├── main.ts                               # [T5: worker-integrator] 30-line composition root wiring Auth + WsTransport + Scene + Ghost
│       ├── auth/
│       │   └── FirebaseClientAuth.ts             # RO classic login modal: Google Sign-In + Anonymous Auth ("Play as Guest")
│       ├── net/
│       │   ├── WsTransport.ts                    # Binary ArrayBuffer WS, 45m dual-socket make-before-break swap, 1-5s jittered reconnect, terminal close guards
│       │   └── WorldStateStore.ts                # Fixed typed snapshot tables + freezeMode latch for GHOST_IDLE neighbor preservation
│       ├── render/
│       │   ├── AssetManifest.ts                  # Loads external .png overrides from public/assets/manifest.json or falls back to ProceduralRoAtlas
│       │   ├── ProceduralRoAtlas.ts              # Crisp pixel-art Canvas2D sprite sheets (RO Novice/Mage, Poring slimes, Jellopy/Potion/Card drops, tiles)
│       │   ├── IsometricScene.ts                 # 45° RO camera (right-drag yaw orbit + wheel zoom), Prontera flagstone safe zone + fountain + emerald field
│       │   ├── BillboardSprites.ts               # Nearest-filtered 2D sprite quads, drop shadows, under-feet green/pink HP bars, 60fps ambient breathing
│       │   ├── CombatVfxLayer.ts                 # Cyan RO tile hover cursor, click move ripple, stacked arc damage numbers, overhead "Skill !!" callouts
│       │   └── WakeChannelingOverlay.ts          # Classic RO cast bar & magic circle under feet when RESYNCING exceeds 250ms (Cloud Run cold start)
│       ├── input/
│       │   ├── GridPicker.ts                     # Raycast ground plane -> integer tile (0..127, 0..127) & entity hit-testing
│       │   └── SkillHotkeyBar.ts                 # F1-F3 numeric bindings (slotId 0..2, skillId 1..3, cooldownTicks)
│       └── ui/
│           ├── RoTheme.css                       # Classic RO steel-blue (#7B96C4->#4A669C) & pearl-white (#F4F6FA) beveled floating windows
│           └── HudController.ts                  # RO Basic Info window, F1-F3 Shortcut Bar, corner Mini-Map, Inventory drawer, & translucent Chat/Combat Log
│
├── infra/                                        # [T4: worker-infra] Track 5 — Container, Cloud Run single-channel config, Firestore security
│   ├── Dockerfile                                # Multi-stage node:22-alpine build -> non-root runtime serving static + /ws on $PORT (8080)
│   ├── .dockerignore
│   ├── cloudrun.service.yaml                     # Knative service: minScale="0", maxScale="1", containerConcurrency=1000, timeoutSeconds=3600
│   ├── deploy-cloudrun.sh                        # Idempotent gcloud run services replace / deploy script with session-affinity & cpu-throttling
│   ├── firebase.json                             # Firestore rules & indexes wiring
│   ├── firestore.rules                           # Denies ALL direct client writes to characters (stats/pos/inventory) and drops
│   └── firestore.indexes.json
│
└── tests/                                        # [T5: worker-integrator] End-to-end protocol, state-machine, and static anti-hallucination checks
    ├── protocol.binary.test.ts                   # Byte-offset, non-zero Buffer slab byteOffset, and endianness round-trip checks
    ├── ghost-idle.lifecycle.test.ts              # 180s timer, 100-tick combat deferral, Firestore flush-before-ACK, frozen scene, wake grace & replay
    ├── ws-resilience.loop.test.ts                # 45m dual-socket swap (4001), duplicate tab kick (4004), ghost park (4000), SIGTERM jitter (4003)
    └── static-hotloop-audit.mjs                  # AST/regex gate failing CI on hot-loop string lookups, raw DataView(buf.buffer), or client Firestore writes
```

---

### 1.2 Frozen Interface Contracts Between Tracks (`@rpg/shared`)

All inter-track communication compiles strictly against `@rpg/shared`. Runtime string-backed TypeScript `enum` declarations are forbidden; tracks use `as const` numeric tables and erased types only.

#### A. Session States, Close Codes, Grid & Skill Constants (`shared/src/constants/*.ts`)

```ts
// SessionState.ts
export const SESSION_STATE = {
  OFFLINE: 0,
  ACTIVE: 1,
  GHOST_IDLE: 2,
  RESYNCING: 3,
} as const;
export type SessionStateCode = (typeof SESSION_STATE)[keyof typeof SESSION_STATE];

export const WS_CLOSE_CODE = {
  GHOST_IDLE_PARKED: 4000,   // Clean idle disconnect -> DO NOT auto-reconnect; wake on next user input
  RENEWAL_SUPERSEDED: 4001,  // Retired socket after 45m make-before-break swap -> DO NOT auto-reconnect
  CHANNEL_FULL: 4002,        // 200 active player cap reached -> DO NOT auto-reconnect
  SERVER_DRAINING: 4003,     // Cloud Run SIGTERM after batch save -> Reconnect with 1000..5000ms random jitter
  DUPLICATE_SESSION: 4004,   // Newer tab authenticated same UID -> Freeze old tab; DO NOT auto-reconnect
  AUTH_INVALID: 4005,        // Invalid/expired Firebase ID token -> Force re-auth; DO NOT auto-reconnect
} as const;

// WorldConstants.ts
export const TICK_HZ = 10;
export const TICK_MS = 100;
export const MAX_ACTIVE_PLAYERS = 200;       // Leaves 800 socket headroom under Cloud Run concurrency=1000 for 45m swaps
export const MAP_SIZE = 128;                 // Integer tiles 0..127 on X and Y
export const SAFE_ZONE_MIN = 48;             // Central 32x32 Town Safe Zone: tx in [48, 79] && ty in [48, 79]
export const SAFE_ZONE_MAX = 79;
export const TOWN_SPAWN_TX = 64;
export const TOWN_SPAWN_TY = 64;
export const AOI_CELL_SHIFT = 3;             // 8x8 tiles/cell -> 16x16 = 256 flat buckets; 3x3 cell neighborhood = 24x24 tiles
export const MOVE_TICKS_PER_TILE = 2;        // Max 5 tiles/sec
export const GHOST_IDLE_TIMEOUT_MS = 180_000;
export const COMBAT_TAG_TICKS = 100;         // 10.0s out-of-combat required before field Ghost-Idle despawn
export const WAKE_GRACE_TICKS = 30;          // 3.0s untargetable/invulnerable grace window after Ghost-Idle wake resync
export const DROP_OWNER_LOCK_TICKS = 100;    // 10.0s killer-locked loot pickup
export const DROP_DESPAWN_TICKS = 300;       // 30.0s ground drop lifetime
export const WS_SILENT_RENEW_MS = 2_700_000; // 45 minutes (15m safety margin below Cloud Run 60m hard timeout)
export const RECONNECT_JITTER_MIN_MS = 1_000;
export const RECONNECT_JITTER_MAX_MS = 5_000;
export const COLD_START_CHANNELING_DELAY_MS = 250;

// SkillTable.ts — Indexed strictly by numeric slotId (0..2 -> F1..F3) and skillId (1..3)
export interface SkillSpec {
  readonly slotId: 0 | 1 | 2;
  readonly skillId: 1 | 2 | 3;
  readonly targetMode: 0 | 1 | 2; // 0=SELF, 1=ENTITY, 2=GROUND_TILE
  readonly rangeTiles: number;    // Chebyshev integer tile distance
  readonly aoeRadiusTiles: number;
  readonly cooldownTicks: number; // Integer server ticks (100ms/tick)
  readonly spCost: number;
  readonly power: number;
  readonly offensive: 0 | 1;      // 1 = blocked inside safe zone [48..79, 48..79]
}

export const SKILL_SLOTS: readonly [SkillSpec, SkillSpec, SkillSpec] = [
  { slotId: 0, skillId: 1, targetMode: 1, rangeTiles: 6, aoeRadiusTiles: 0, cooldownTicks: 15, spCost: 10, power: 35, offensive: 1 }, // F1: Soul Bolt
  { slotId: 1, skillId: 2, targetMode: 0, rangeTiles: 0, aoeRadiusTiles: 0, cooldownTicks: 40, spCost: 15, power: 45, offensive: 0 }, // F2: First Aid
  { slotId: 2, skillId: 3, targetMode: 2, rangeTiles: 3, aoeRadiusTiles: 2, cooldownTicks: 60, spCost: 25, power: 50, offensive: 1 }, // F3: Magnum Break
] as const;
```

#### B. Binary Wire Protocol (`shared/src/protocol/*.ts` — Little-Endian `ArrayBuffer` / `DataView`)

Every gameplay packet uses fixed integer offsets in Little-Endian byte order. UTF-8 decoding occurs **only** on `0x01 C2S_AUTH` and `0x02 C2S_RENEW_AUTH` outside the 10 Hz tick loop. `BinaryView.ts` wraps `new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)` to prevent Node.js `Buffer` slab-offset corruption.

| Opcode | Name | Dir | Byte Size | Exact Little-Endian Payload Layout |
| :--- | :--- | :---: | :---: | :--- |
| `0x01` | `C2S_AUTH` | C→S | `4 + N` | `[0] u8 op`, `[1] u8 flags (bit0=isGhostWake)`, `[2..3] u16 tokenLen`, `[4..4+N-1] utf8 idToken` |
| `0x02` | `C2S_RENEW_AUTH` | C→S | `8 + N` | `[0] u8 op`, `[1] u8 rsv`, `[2..5] u32 handoverNonce`, `[6..7] u16 tokenLen`, `[8..8+N-1] utf8 idToken` |
| `0x03` | `C2S_MOVE_TARGET` | C→S | `5` | `[0] u8 op`, `[1] u8 tx (0..127)`, `[2] u8 ty (0..127)`, `[3..4] u16 clientSeq` |
| `0x04` | `C2S_USE_SKILL` | C→S | `8` | `[0] u8 op`, `[1] u8 slotId (0..2)`, `[2] u8 skillId (1..3)`, `[3..4] u16 targetEntityId`, `[5] u8 tx`, `[6] u8 ty`, `[7] u8 seq` |
| `0x05` | `C2S_PICKUP_DROP` | C→S | `3` | `[0] u8 op`, `[1..2] u16 dropEntityId` |
| `0x06` | `C2S_GHOST_PARK` | C→S | `5` | `[0] u8 op`, `[1..4] u32 lastSeenServerTick` |
| `0x07` | `C2S_PING` | C→S | `5` | `[0] u8 op`, `[1..4] u32 clientTimeLowMs` |
| `0x81` | `S2C_WELCOME` | S→C | `24` | `[0] u8 op`, `[1..2] u16 selfId`, `[3..6] u32 tick`, `[7..10] u32 handoverNonce`, `[11] u8 tx`, `[12] u8 ty`, `[13..14] u16 hp`, `[15..16] u16 maxHp`, `[17..18] u16 sp`, `[19..20] u16 maxSp`, `[21..22] u16 graceTicks`, `[23] u8 slotMask` |
| `0x82` | `S2C_RENEW_ACK` | S→C | `9` | `[0] u8 op`, `[1..4] u32 tick`, `[5..8] u32 nextHandoverNonce` |
| `0x83` | `S2C_SNAPSHOT_FULL` | S→C | `7 + 12*K` | `[0] u8 op`, `[1..4] u32 tick`, `[5..6] u16 count`, followed by `K × 12B EntityRecord` |
| `0x84` | `S2C_SNAPSHOT_DELTA` | S→C | `9 + 12*U + 2*R` | `[0] u8 op`, `[1..4] u32 tick`, `[5..6] u16 upserts`, `[7..8] u16 removes`, `U × 12B EntityRecord`, `R × u16 id` |
| `0x85` | `S2C_SKILL_RESULT` | S→C | `14` | `[0] u8 op`, `[1] u8 status (0=OK,1=CD,2=RANGE,3=SAFE,4=SP,5=TGT)`, `[2] u8 slotId`, `[3] u8 skillId`, `[4..5] u16 casterId`, `[6..7] u16 targetId`, `[8] u8 tx`, `[9] u8 ty`, `[10..13] u32 readyAtTick` |
| `0x86` | `S2C_COMBAT_EVENT` | S→C | `12` | `[0] u8 op`, `[1..2] u16 srcId`, `[3..4] u16 dstId`, `[5] u8 skillId`, `[6..7] i16 hpDelta`, `[8..9] u16 newHp`, `[10..11] u16 flags (bit0=respawnedTown, bit1=combatTagged)` |
| `0x87` | `S2C_INVENTORY_SYNC` | S→C | `3 + 4*M` | `[0] u8 op`, `[1..2] u16 count`, `M × [u8 invSlot, u8 itemId, u16 qty]` |
| `0x88` | `S2C_GHOST_PARK_DEFERRED` | S→C | `7` | `[0] u8 op`, `[1..4] u32 tick`, `[5..6] u16 retryAfterTicks` |
| `0x89` | `S2C_GHOST_PARK_ACK` | S→C | `7` | `[0] u8 op`, `[1..4] u32 savedTick`, `[5] u8 savedTx`, `[6] u8 savedTy` |
| `0x8A` | `S2C_PONG` | S→C | `9` | `[0] u8 op`, `[1..4] u32 clientTimeLowMs`, `[5..8] u32 serverTick` |

`EntityRecord` (`12 bytes`): `[+0..1] u16 entityId`, `[+2] u8 kind`, `[+3] u8 archetypeOrItemId`, `[+4] u8 tx`, `[+5] u8 ty`, `[+6] u8 facingAndFlags (bits0..2=dir, bit3=safeZone, bit4=wakeGrace, bit5=lootLockedToSelf)`, `[+7] u8 animState`, `[+8..9] u16 hpOrQty`, `[+10..11] u16 maxHpOrLockTicks`.

#### C. Ghost-Idle Dependency-Inversion Contracts (`shared/src/contracts/GhostContracts.ts`)

```ts
import type { SessionStateCode } from '../constants/SessionState.js';

export const QUEUED_ACTION_KIND = {
  NONE: 0,
  MOVE: 1,
  SKILL: 2,
  PICKUP: 3,
} as const;

export interface QueuedPlayerAction {
  kind: 0 | 1 | 2 | 3;
  tx: number;
  ty: number;
  slotId: 0 | 1 | 2;
  skillId: 1 | 2 | 3;
  targetEntityId: number;
}

export interface IGhostClientHost {
  nowMs(): number;
  getLastServerTick(): number;
  sendGhostParkPacket(lastSeenTick: number): void;
  setWorldFreeze(frozen: boolean): void;
  setChannelingOverlayVisible(visible: boolean): void;
  openWakeWebSocket(): void;
  entityExistsInFreshSnapshot(entityId: number): boolean;
  dispatchLiveAction(action: Readonly<QueuedPlayerAction>): void;
}

export interface IGhostClientController {
  getState(): SessionStateCode;
  onTransportAuthenticated(serverTick: number): void;
  onTransportClosed(closeCode: number): void;
  onPlayerActionInput(action: Readonly<QueuedPlayerAction>): boolean; // returns true if consumed/queued by Ghost-Idle or Resyncing
  onParkDeferred(serverTick: number, retryAfterTicks: number): void;
  onParkAck(savedTick: number, savedTx: number, savedTy: number): void;
  onFullSnapshotReceived(serverTick: number): void;
  tickFrame(nowMs: number): void;
}

export interface IGhostServerSlotAccess {
  getSlotState(slotIndex: number): SessionStateCode;
  setSlotState(slotIndex: number, state: SessionStateCode): void;
  getLastCombatTick(slotIndex: number): number;
  getSlotCoords(slotIndex: number): { tx: number; ty: number };
  setWakeGraceUntilTick(slotIndex: number, graceUntilTick: number): void;
  flushSlotToFirestoreImmediate(slotIndex: number): Promise<void>;
  sendParkDeferred(slotIndex: number, serverTick: number, retryAfterTicks: number): void;
  sendParkAckAndClose4000(slotIndex: number, serverTick: number, tx: number, ty: number): void;
}

export interface IGhostServerParkCoordinator {
  handleParkRequest(slotIndex: number, currentTick: number, host: IGhostServerSlotAccess): Promise<void>;
  applyWakeProtection(slotIndex: number, isGhostWake: boolean, currentTick: number, host: IGhostServerSlotAccess): number;
}
```

#### D. Firestore Persistence Schema (`characters/{uid}`) & Security Contract (`infra/firestore.rules`)

- Document path: `characters/{uid}` (integer fields only except display label: `tx`, `ty`, `hp`, `maxHp`, `sp`, `maxSp`, `level`, `exp`, `invSlots: number[]` packed as `(itemId << 16) | qty`, `updatedAtMs`).
- Server Admin SDK is the **sole writer**. Client SDK has `allow read: if request.auth != null && request.auth.uid == uid; allow write: if false;` on `/characters/{uid}` and `allow read, write: if false;` on `/drops/{dropId}` and `/{document=**}`.

#### E. Ragnarok Online (RO) Initial Visual & Classic UI Contract (`client/src/render/**`, `client/src/ui/**`)

Phase 1 must be **immediately visual and playable in a classic Ragnarok Online aesthetic** with zero external binary asset failures, while allowing drop-in `.png` replacements later without code changes:
- **Hot-Swappable `AssetManifest.ts`**: Resolves every texture key (`player_novice`, `monster_poring`, `drop_jellopy`, `drop_potion`, `drop_card`, `tile_prontera_stone`, `tile_prt_grass`, `skill_icons`) against `public/assets/manifest.json`; any null/missing URL automatically generates a crisp nearest-filtered (`THREE.NearestFilter`) pixel-art sprite sheet in `ProceduralRoAtlas.ts`.
- **3D Diorama Map (`IsometricScene.ts`)**: `45°` isometric tilt with classic RO right-mouse-drag horizontal yaw orbit and wheel zoom; central Safe Zone `[48..79, 48..79]` rendered as warm sandstone Prontera plaza flagstones with a 3D fountain centerpiece at `(64, 64)` and glowing safe-zone gate pillars; outer hunting field `[0..127, 0..127]` rendered as sunlit emerald checkerboard meadow tiles with dirt roads, raised cliff borders, and drifting sunlit pollen particles.
- **2D Billboard Sprites & Combat Feedback (`BillboardSprites.ts`, `CombatVfxLayer.ts`)**: Chibi RO-proportioned character billboards (1px dark pixel outline, ground shadow ellipse, 8-dir facing, idle breathing, 4-frame walk bob, cast pose, hit flash) and bouncy pink droplet Poring monsters; translucent **cyan tile hover cursor** snapping to `(tx, ty)`, classic RO **under-feet green/pink HP bar** on damaged entities, overhead `"Soul Bolt !!"` / `"First Aid !!"` / `"Magnum Break !!"` cast banner, and arc-popping stacked damage/heal digits (`WakeChannelingOverlay.ts` renders an RO ground magic circle + green overhead cast bar during `>250ms` cold-start wake).
- **Classic RO Windowed UI Skin (`RoTheme.css`, `HudController.ts`)**: Early-2000s RO pearl-white (`#F4F6FA`) floating windows with steel-blue glossy gradient titlebars (`#7B96C4 → #4A669C`), crisp `1px #2B3A55` borders, and `11px` Tahoma/Verdana typography:
  1. **Basic Info Window** (top-left): Name, `Lv.1 Novice`, HP/SP bars + exact numbers, coords `(tx, ty)` + Safe/Field badge, and live session pill (`ACTIVE`, `GHOST IDLE · 0 COST`, `CHANNELING...`).
  2. **F1–F3 Skill Shortcut Bar**: Classic RO slot frame showing `F1` Soul Bolt, `F2` First Aid, `F3` Magnum Break icons, SP cost, and clockwise dark cooldown sweep synced to integer `readyAtTick`.
  3. **Corner Mini-Map** (`128x128` 2D canvas showing safe-zone square, white player dot, red monster dots in AOI), **Inventory Mini-Window** (`Alt+E` toggle), and **Bottom-Left Translucent Combat/System Chat Box**.

---

## 2. Ordered Task DAG with File Ownership per Worker

### 2.1 Execution Wave Topology

```text
                  ┌──────────────────────────┐
                  │   Wave 0: T0 (Shared)    │
                  │      worker-shared       │
                  └────────────┬─────────────┘
                               │ (freezes @rpg/shared ABI)
       ┌───────────────────────┼───────────────────────┬───────────────────────┐
       ▼                       ▼                       ▼                       ▼
┌──────────────┐       ┌──────────────┐        ┌──────────────┐        ┌──────────────┐
│ Wave 1: T1   │       │ Wave 1: T2   │        │ Wave 1: T3   │        │ Wave 1: T4   │
│ worker-ghost │       │worker-server │        │worker-client │        │ worker-infra │
└──────┬───────┘       └──────┬───────┘        └──────┬───────┘        └──────┬───────┘
       └───────────────────────┴───────────┬───────────┴───────────────────────┘
                                           ▼
                               ┌──────────────────────┐
                               │ Wave 2: T5 (Verify)  │
                               │  worker-integrator   │
                               └──────────────────────┘
```

### 2.2 Strict Per-Worker Ownership & Task Table (Zero Overlapping Files)

| Task ID | Wave | Worker Role | `depends_on` | Exclusive Owned File Paths (Read/Write) | Deliverables & Exit Gate |
| :---: | :---: | :--- | :---: | :--- | :--- |
| **T0** | 0 | `worker-shared` | *None* | `package.json`<br>`tsconfig.base.json`<br>`.gitignore`<br>`shared/**` | Implement numeric `as const` enums (`0..3` states, `4000..4005` close codes), `128x128` grid/safe-zone bitmask & Chebyshev math, `uint32` tick cooldown math, `SKILL_SLOTS`, slice-safe `BinaryView`, all `0x01..0x07` & `0x81..0x8A` binary codecs, and `GhostContracts.ts`.<br>**Gate:** `npm install && npm --workspace @rpg/shared run build` exits `0`. |
| **T1** | 1 | `worker-ghost` | `T0` | `ghost/**` | Implement `GhostIdleController` (180s inactivity timer, `S2C_GHOST_PARK_DEFERRED` countdown auto-retry, freeze trigger, `>250ms` cold-start channeling trigger, `QueuedActionBuffer` single-action latch & stale-entity validation on wake) and `GhostParkCoordinator` (`100`-tick combat-tag check, Firestore flush-before-ACK guarantee, `4000` close, `30`-tick wake grace). Imports `@rpg/shared` only.<br>**Gate:** `npm --workspace @rpg/ghost run build` exits `0`. |
| **T2** | 1 | `worker-server` | `T0` | `server/package.json`<br>`server/tsconfig.json`<br>`server/src/config/**`<br>`server/src/auth/**`<br>`server/src/world/**`<br>`server/src/net/**`<br>`server/src/persistence/**` | Implement drift-compensated `100ms` (10 Hz) `TickLoop`, SoA `PlayerPool` (`200` cap), `MonsterPool` (`128` field monsters), `DropPool` (`100`-tick killer lock / `300`-tick despawn), `16x16` `SpatialHashGrid` AOI delta broadcaster, `CombatSystem` (safe-zone offensive skill/aggro block, range/cooldown/SP checks, `0 HP` -> Town `(64,64)` at `50% HP`, `graceUntilTick` untargetability), `WsGateway` (`perMessageDeflate: false`, `maxPayload: 4096`, `4002` cap, `4004` old-tab kick, `45m` `C2S_RENEW_AUTH` atomic socket swap + `4001` old-socket retirement), `StaticFileHandler`, and `FirestoreWriteCoalescer` (idle/disconnect/rare-drop/`SIGTERM` `WriteBatch`). Imports `@rpg/shared` (`IGhostServerParkCoordinator`), `ws`, `firebase-admin`.<br>**Gate:** `npm --workspace @rpg/server run typecheck` exits `0`. |
| **T3** | 1 | `worker-client` | `T0` | `client/package.json`<br>`client/tsconfig.json`<br>`client/vite.config.ts`<br>`client/public/**`<br>`client/src/auth/**`<br>`client/src/net/**`<br>`client/src/render/**`<br>`client/src/input/**`<br>`client/src/ui/**` | Implement `FirebaseClientAuth` (RO login box: Google + Anonymous Guest), `WsTransport` (binary `arraybuffer`, `45m` dual-socket swap, `1000..5000ms` jittered reconnect, terminal close suppression), `WorldStateStore` (freeze latch), `AssetManifest` + `ProceduralRoAtlas` (swappable pixel-art RO Novice, Poring, drops, tiles), Three.js `IsometricScene` (right-drag yaw orbit, Prontera plaza + emerald field), `BillboardSprites` (under-feet HP bars, 60fps ambient breathing), `CombatVfxLayer` (cyan tile cursor, arc damage digits, `"Skill !!"` callouts), `WakeChannelingOverlay` (RO magic circle + cast bar), `GridPicker`, `SkillHotkeyBar` (`F1`–`F3`), and `RoTheme.css` + `HudController` (Basic Info, Shortcut Bar, Mini-Map, Inventory, Combat Log).<br>**Gate:** `npm --workspace @rpg/client run typecheck` exits `0`. |
| **T4** | 1 | `worker-infra` | `T0` | `infra/**` | Implement multi-stage `infra/Dockerfile` (`node:22-alpine`, non-root user, `$PORT=8080`), `infra/cloudrun.service.yaml` (`minScale: "0"`, `maxScale: "1"`, `containerConcurrency: 1000`, `timeoutSeconds: 3600`, `cpu-throttling: "true"`), `infra/deploy-cloudrun.sh` (`--session-affinity`), and strict `infra/firestore.rules` denying all client writes to `characters`, `inventory`, and `drops`.<br>**Gate:** YAML/Dockerfile lint & Firestore rule syntax check pass. |
| **T5** | 2 | `worker-integrator` | `T1, T2, T3, T4` | `server/src/index.ts`<br>`client/src/main.ts`<br>`client/index.html`<br>`tests/**` | Wire `GhostParkCoordinator` into `server/src/index.ts` and `GhostIdleController` into `client/src/main.ts`; build full workspace + Vite static bundle; execute all automated binary, Ghost-Idle, WebSocket loop, and static AST/grep acceptance suites.<br>**Gate:** `npm run build && npm test && node tests/static-hotloop-audit.mjs` exits `0`. |

---

## 3. Acceptance Checks (Anti-Hallucination, Stale State & Reconnect Loop Gates)

Every acceptance check below must be automated in `tests/` (`T5`) and pass before completion.

### 3.1 Anti-Hallucination & Zero-Hot-Loop-Lookup Checks
1. **Hot-Loop String & Allocation Ban (`tests/static-hotloop-audit.mjs`)**:
   - Fail if any file in `server/src/world/**` or `shared/src/math/**` or `shared/src/protocol/Codecs.ts` contains `JSON.parse`, `JSON.stringify`, `Object.keys`, `Object.values`, `Object.entries`, `for...in`, `.find(`, `Map<string`, or `Record<string` inside tick/codec functions.
   - Fail if `enum ` appears anywhere in `shared/src/**` (enforces `erasableSyntaxOnly` numeric `as const` tables with zero reverse-lookup object bloat).
2. **Node.js `ws` Slab `byteOffset` Bug Check**:
   - Fail if `new DataView(` appears anywhere outside `shared/src/protocol/BinaryView.ts`.
   - Unit test allocates a `1024`-byte `ArrayBuffer`, writes a `C2S_USE_SKILL` packet into a subarray starting at non-zero `byteOffset = 317`, decodes it, and asserts exact field equality (`slotId`, `skillId`, `targetEntityId`, `tx`, `ty`).
3. **Firestore Direct-Write Hallucination Check**:
   - Fail if `client/src/**` imports `firebase/firestore` or calls `setDoc`, `updateDoc`, `addDoc`, or `writeBatch`.
   - Test `infra/firestore.rules` against direct authenticated client writes to `characters/{uid}` (`hp`, `level`, `tx`, `invSlots`) and `drops/{dropId}` — all must return `PERMISSION_DENIED`.
4. **Cloud Run Single-Channel Config Invariant Check**:
   - Parse `infra/cloudrun.service.yaml` and assert: `autoscaling.knative.dev/maxScale === "1"`, `autoscaling.knative.dev/minScale === "0"`, `containerConcurrency === 1000`, and `timeoutSeconds === 3600`.

### 3.2 Stale State & Authoritative Gameplay Integrity Checks
1. **Combat-Tagged Field Ghost-Idle Deferral (No "Wake Up Dead")**:
   - Simulate player attacking a field monster at `tick = 500`, then hitting `180s` client inactivity at `tick = 540` (`40` ticks elapsed < `100` `COMBAT_TAG_TICKS`).
   - Assert server rejects immediate despawn with `0x88 S2C_GHOST_PARK_DEFERRED (retryAfterTicks = 60)` and keeps player authoritative in combat; assert at `tick = 600` (if still unhurt/idle) retry succeeds, `FirestoreWriteCoalescer` commits exact `(tx, ty, hp)` **before** `0x89 S2C_GHOST_PARK_ACK` is emitted, entity is removed from `SpatialHashGrid` (`activeCount` drops to `0`), and socket closes with `4000`.
2. **Stale Neighbor & Despawned Target Replay on Ghost-Idle Wake**:
   - While client is in `2 (GHOST_IDLE)` with frozen snapshot showing Monster `#42` at `(90, 90)`, despawn/move Monster `#42` on the server.
   - Player presses `F1` (`slotId=0, skillId=1`) targeting frozen Monster `#42`:
     - Assert client transitions `2 (GHOST_IDLE) -> 3 (RESYNCING)`, queues the `F1` action without sending on closed socket, displays `WakeChannelingOverlay` when simulated cold-start handshake exceeds `250ms`, receives `0x81 S2C_WELCOME (graceTicks = 30)` + `0x83 S2C_SNAPSHOT_FULL`, overwrites frozen neighbor table completely (zero ghost remnants of old neighbors), transitions `3 -> 1 (ACTIVE)`, detects `#42` is invalid/out-of-range in fresh snapshot (or server rejects cleanly with `status = 5 INVALID_TARGET`), and monsters cannot aggro/damage the waking player until `serverTick >= wakeTick + 30`.
3. **Safe-Zone & Tick-Cooldown Authority Check**:
   - Send forged binary `0x04 C2S_USE_SKILL` for offensive `skillId = 1` (`F1`) or `skillId = 3` (`F3`) while caster or target stands inside `[48..79, 48..79]`; assert `0x85 S2C_SKILL_RESULT` returns `status = 3 (SAFE_ZONE_BLOCKED)` and `0` HP delta, while `skillId = 2` (`F2` self-heal) succeeds.
   - Send two `C2S_USE_SKILL` frames `3` ticks apart for `skillId = 1` (`cooldownTicks = 15`); assert second frame returns `status = 1 (COOLDOWN)` with unchanged `readyAtTick`.
4. **Channel Cap Headroom for 45m Renewal**:
   - Fill `PlayerPool` to `200/200` `ACTIVE` players.
   - Assert a 201st distinct `C2S_AUTH` login closes immediately with `4002 CHANNEL_FULL`.
   - Assert an existing player (`slot #17`) opening a temporary 201st socket with `0x02 C2S_RENEW_AUTH` + valid `handoverNonce` **succeeds**, receives `0x82 S2C_RENEW_ACK` with rotated nonce, retains in-memory position/cooldowns/HP with `0` Firestore reads/writes, and retires the old socket with `4001`.

### 3.3 Unintended WebSocket Reconnect Loop Checks
1. **Terminal Close Code Matrix Test (`tests/ws-resilience.loop.test.ts`)**:
   - Drive `WsTransport` with each close code and advance fake timers by `60_000 ms`:
     - `4000 (GHOST_IDLE_PARKED)` → **0** reconnect attempts while idle; exactly **1** connect attempt upon next user input.
     - `4001 (RENEWAL_SUPERSEDED)` on retired 45m socket → **0** reconnect attempts; `wsNext` stays `ACTIVE` uninterrupted.
     - `4002 (CHANNEL_FULL)` → **0** automatic reconnect attempts.
     - `4004 (DUPLICATE_SESSION)` → **0** automatic reconnect attempts (prevents Tab A ↔ Tab B infinite ping-pong kick war when same Google UID opens two tabs).
     - `4005 (AUTH_INVALID)` → **0** reconnect attempts until fresh auth sign-in completes.
     - `4003 (SERVER_DRAINING)` or `1006` abnormal drop while `SESSION_STATE === ACTIVE` → reconnects after jitter `d` where `1000 <= d <= 5000`, using exponential backoff + cap on repeated failures and **at most 1** in-flight `WebSocket` constructor at any instant (`connectingLock` guard).
2. **45-Minute Renewal Timer Leak Prevention**:
   - Run 3 consecutive simulated 45-minute renewals (`t = 45m, 90m, 135m`); assert active renewal timer count stays strictly `1` (old socket's timer and `onclose` listener detached before retirement) and active server socket count for that UID returns to `1` within `100ms` of `S2C_RENEW_ACK`.
