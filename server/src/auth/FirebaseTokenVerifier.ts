// made by alienGraphs | server/src/auth/FirebaseTokenVerifier.ts
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface VerifiedTokenIdentity {
  readonly uid: string;
  readonly isGuest: boolean;
}

export interface ITokenVerifier {
  verifyIdToken(idToken: string): Promise<VerifiedTokenIdentity | null>;
}

interface JwtHeader {
  alg?: string;
  kid?: string;
}

interface JwtPayload {
  aud?: string;
  iss?: string;
  sub?: string;
  exp?: number;
  firebase?: { sign_in_provider?: string };
}

interface CertCache {
  certs: Record<string, string>;
  expiresAtMs: number;
}

const VALID_UID_PATTERN = /^[a-zA-Z0-9._:-]{1,96}$/;
const MOCK_PREFIXES = ['guest:', 'mock:', 'dev:'] as const;
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const DEFAULT_CERT_TTL_MS = 3_600_000;

function decodeBase64Url(segment: string): Buffer {
  return Buffer.from(segment, 'base64url');
}

function parseMaxAgeMs(cacheControl: string | null): number {
  if (cacheControl === null) {
    return DEFAULT_CERT_TTL_MS;
  }
  const match = /max-age=(\d+)/i.exec(cacheControl);
  if (match === null || match[1] === undefined) {
    return DEFAULT_CERT_TTL_MS;
  }
  const secs = Number.parseInt(match[1], 10);
  if (!Number.isFinite(secs) || secs <= 0) {
    return DEFAULT_CERT_TTL_MS;
  }
  return secs * 1000;
}

function resolveProjectId(): string {
  const fromEnv = (
    process.env.FIREBASE_PROJECT_ID ??
    process.env.GOOGLE_CLOUD_PROJECT ??
    process.env.GCLOUD_PROJECT ??
    ''
  ).trim();
  if (fromEnv.length > 0) {
    return fromEnv;
  }
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId?: string };
      if (typeof parsed.projectId === 'string') {
        return parsed.projectId.trim();
      }
    }
  } catch {
    return '';
  }
  return '';
}

export class FirebaseTokenVerifier implements ITokenVerifier {
  private readonly allowMockAuth: boolean;
  private readonly projectId: string;
  private certCache: CertCache | null;

  constructor(allowMockAuth: boolean = true, projectId?: string) {
    this.allowMockAuth = allowMockAuth;
    this.projectId = projectId !== undefined ? projectId.trim() : resolveProjectId();
    this.certCache = null;
  }

  async verifyIdToken(idToken: string): Promise<VerifiedTokenIdentity | null> {
    if (typeof idToken !== 'string') {
      return null;
    }
    const trimmed = idToken.trim();
    if (trimmed.length === 0 || trimmed.length > 4096) {
      return null;
    }
    const lower = trimmed.toLowerCase();
    if (lower === 'invalid' || lower.startsWith('invalid:')) {
      return null;
    }

    const mockIdentity = this.tryVerifyMockToken(trimmed);
    if (mockIdentity !== null) {
      return mockIdentity;
    }

    return this.tryVerifyFirebaseJwt(trimmed);
  }

  private tryVerifyMockToken(token: string): VerifiedTokenIdentity | null {
    if (!this.allowMockAuth) {
      return null;
    }
    for (let i = 0; i < MOCK_PREFIXES.length; i++) {
      const prefix = MOCK_PREFIXES[i];
      if (token.startsWith(prefix)) {
        const rawUid = token.slice(prefix.length).trim();
        if (rawUid.length === 0 || !VALID_UID_PATTERN.test(rawUid)) {
          return null;
        }
        const isGuest = prefix === 'guest:';
        return { uid: rawUid, isGuest };
      }
    }
    return null;
  }

  private async getCerts(): Promise<Record<string, string> | null> {
    const now = Date.now();
    if (this.certCache !== null && now < this.certCache.expiresAtMs) {
      return this.certCache.certs;
    }
    try {
      const res = await fetch(GOOGLE_CERTS_URL);
      if (!res.ok) {
        return null;
      }
      const certs = (await res.json()) as Record<string, string>;
      const ttlMs = parseMaxAgeMs(res.headers.get('cache-control'));
      this.certCache = { certs, expiresAtMs: now + ttlMs };
      return certs;
    } catch {
      return null;
    }
  }

  private async tryVerifyFirebaseJwt(token: string): Promise<VerifiedTokenIdentity | null> {
    const parts = token.split('.');
    if (parts.length !== 3) {
      return null;
    }
    const headerSeg = parts[0];
    const payloadSeg = parts[1];
    const sigSeg = parts[2];
    if (
      headerSeg === undefined ||
      payloadSeg === undefined ||
      sigSeg === undefined ||
      headerSeg.length === 0 ||
      payloadSeg.length === 0 ||
      sigSeg.length === 0
    ) {
      return null;
    }

    let header: JwtHeader;
    let payload: JwtPayload;
    try {
      header = JSON.parse(decodeBase64Url(headerSeg).toString('utf8')) as JwtHeader;
      payload = JSON.parse(decodeBase64Url(payloadSeg).toString('utf8')) as JwtPayload;
    } catch {
      return null;
    }

    if (header.alg !== 'RS256' || typeof header.kid !== 'string' || header.kid.length === 0) {
      return null;
    }
    if (this.projectId.length === 0) {
      return null;
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
      return null;
    }
    if (payload.aud !== this.projectId) {
      return null;
    }
    if (payload.iss !== `https://securetoken.google.com/${this.projectId}`) {
      return null;
    }
    if (typeof payload.sub !== 'string' || payload.sub.length === 0 || !VALID_UID_PATTERN.test(payload.sub)) {
      return null;
    }

    const certs = await this.getCerts();
    const pem = certs?.[header.kid];
    if (typeof pem !== 'string' || pem.length === 0) {
      return null;
    }

    try {
      const verifier = crypto.createVerify('RSA-SHA256');
      verifier.update(`${headerSeg}.${payloadSeg}`);
      verifier.end();
      const valid = verifier.verify(pem, decodeBase64Url(sigSeg));
      if (!valid) {
        return null;
      }
      const isGuest = payload.firebase?.sign_in_provider === 'anonymous';
      return { uid: payload.sub, isGuest };
    } catch {
      return null;
    }
  }
}
