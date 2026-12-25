// made by alienGraphs | shared/src/constants/SessionState.ts
export const SESSION_STATE = {
  OFFLINE: 0,
  ACTIVE: 1,
  GHOST_IDLE: 2,
  RESYNCING: 3,
} as const;

export type SessionStateCode = (typeof SESSION_STATE)[keyof typeof SESSION_STATE];

export const WS_CLOSE_CODE = {
  GHOST_IDLE_PARKED: 4000,
  RENEWAL_SUPERSEDED: 4001,
  CHANNEL_FULL: 4002,
  SERVER_DRAINING: 4003,
  DUPLICATE_SESSION: 4004,
  AUTH_INVALID: 4005,
} as const;

export type WsCloseCode = (typeof WS_CLOSE_CODE)[keyof typeof WS_CLOSE_CODE];
