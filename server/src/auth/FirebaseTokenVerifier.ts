export interface VerifiedTokenIdentity {
  readonly uid: string;
  readonly isGuest: boolean;
}

export interface ITokenVerifier {
  verifyIdToken(idToken: string): Promise<VerifiedTokenIdentity | null>;
}

interface FirebaseAuthLike {
  verifyIdToken(token: string): Promise<{ uid?: string; firebase?: { sign_in_provider?: string } }>;
}

const VALID_UID_PATTERN = /^[a-zA-Z0-9._:-]{1,96}$/;
const MOCK_PREFIXES = ['guest:', 'mock:', 'dev:'] as const;

export class FirebaseTokenVerifier implements ITokenVerifier {
  private readonly allowMockAuth: boolean;
  private firebaseAuth: FirebaseAuthLike | null;
  private firebaseInitAttempted: boolean;

  constructor(allowMockAuth: boolean = true) {
    this.allowMockAuth = allowMockAuth;
    this.firebaseAuth = null;
    this.firebaseInitAttempted = false;
  }

  async verifyIdToken(idToken: string): Promise<VerifiedTokenIdentity | null> {
    if (typeof idToken !== 'string') {
      return null;
    }
    const trimmed = idToken.trim();
    if (trimmed.length === 0 || trimmed.length > 2048) {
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

    const adminAuth = await this.loadFirebaseAuth();
    if (adminAuth !== null) {
      try {
        const decoded = await adminAuth.verifyIdToken(trimmed);
        if (decoded && typeof decoded.uid === 'string' && decoded.uid.length > 0) {
          const isGuest = decoded.firebase?.sign_in_provider === 'anonymous';
          return { uid: decoded.uid, isGuest };
        }
        return null;
      } catch {
        return null;
      }
    }

    return null;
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

  private async loadFirebaseAuth(): Promise<FirebaseAuthLike | null> {
    if (this.firebaseInitAttempted) {
      return this.firebaseAuth;
    }
    this.firebaseInitAttempted = true;
    const hasCredentials =
      Boolean(process.env.GOOGLE_APPLICATION_CREDENTIALS) ||
      Boolean(process.env.FIREBASE_AUTH_EMULATOR_HOST) ||
      Boolean(process.env.GCLOUD_PROJECT) ||
      Boolean(process.env.GOOGLE_CLOUD_PROJECT);
    if (!hasCredentials) {
      return null;
    }
    try {
      const moduleName = 'firebase-admin/auth';
      const mod = (await import(moduleName)) as { getAuth?: () => FirebaseAuthLike };
      if (typeof mod.getAuth === 'function') {
        this.firebaseAuth = mod.getAuth();
        return this.firebaseAuth;
      }
    } catch {
      this.firebaseAuth = null;
    }
    return null;
  }
}
