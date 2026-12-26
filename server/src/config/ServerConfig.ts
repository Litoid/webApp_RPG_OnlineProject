// made by alienGraphs | server/src/config/ServerConfig.ts
import { MAX_ACTIVE_PLAYERS } from '@rpg/shared';
import path from 'node:path';

export interface ServerConfig {
  readonly port: number;
  readonly host: string;
  readonly maxActivePlayers: number;
  readonly wsMaxPayload: number;
  readonly sigtermTimeoutMs: number;
  readonly allowMockAuth: boolean;
  readonly clientDistDir: string;
  readonly wsPath: string;
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.length === 0) {
    return fallback;
  }
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }
  return parsed;
}

function parseBool(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined || raw.length === 0) {
    return fallback;
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1' || normalized === 'yes') {
    return true;
  }
  if (normalized === 'false' || normalized === '0' || normalized === 'no') {
    return false;
  }
  return fallback;
}

export function loadServerConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const defaultClientDist = path.resolve(process.cwd(), 'client', 'dist');
  return {
    port: parsePositiveInt(env.PORT, 8080),
    host: env.HOST ?? '0.0.0.0',
    maxActivePlayers: parsePositiveInt(env.MAX_ACTIVE_PLAYERS, MAX_ACTIVE_PLAYERS),
    wsMaxPayload: parsePositiveInt(env.WS_MAX_PAYLOAD, 4096),
    sigtermTimeoutMs: parsePositiveInt(env.SIGTERM_TIMEOUT_MS, 8000),
    allowMockAuth: parseBool(env.ALLOW_MOCK_AUTH, true),
    clientDistDir: env.CLIENT_DIST_DIR ?? defaultClientDist,
    wsPath: env.WS_PATH ?? '/ws',
  };
}
