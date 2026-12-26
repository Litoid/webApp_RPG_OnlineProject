// made by alienGraphs | server/src/persistence/FirestoreRestStore.ts
import {
  InMemoryPersistenceStore,
  type ICharacterPersistenceStore,
  type PersistedCharacterRecord,
} from './FirestoreWriteCoalescer.js';
import {
  fromFirestoreDocument,
  toFirestoreFields,
  type FirestoreDocument,
  type FirestoreValue,
} from './FirestoreValueCodec.js';

const METADATA_TOKEN_URL =
  'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token';
const TOKEN_REFRESH_BUFFER_MS = 60_000;
const METADATA_TIMEOUT_MS = 1_500;
const DEFAULT_DATABASE_ID = 'aliengraphs-db';
const DEFAULT_COLLECTION = 'characters';

interface CachedToken {
  accessToken: string;
  expiresAtMs: number;
}

export class FirestoreRestStore implements ICharacterPersistenceStore {
  private readonly projectId: string;
  private readonly databaseId: string;
  private readonly fallback: InMemoryPersistenceStore;
  private cachedToken: CachedToken | null;
  private metadataUnavailable: boolean;

  constructor(
    projectId: string = process.env.FIREBASE_PROJECT_ID ?? process.env.GOOGLE_CLOUD_PROJECT ?? '',
    databaseId: string = process.env.FIRESTORE_DATABASE_ID ?? DEFAULT_DATABASE_ID,
  ) {
    this.projectId = projectId.trim();
    this.databaseId = databaseId.trim() || DEFAULT_DATABASE_ID;
    this.fallback = new InMemoryPersistenceStore();
    this.cachedToken = null;
    this.metadataUnavailable = this.projectId.length === 0;
  }

  private getDocBasePath(): string {
    return `projects/${this.projectId}/databases/${this.databaseId}/documents`;
  }

  private getDocUrl(uid: string): string {
    return `https://firestore.googleapis.com/v1/${this.getDocBasePath()}/${DEFAULT_COLLECTION}/${encodeURIComponent(uid)}`;
  }

  private getCommitUrl(): string {
    return `https://firestore.googleapis.com/v1/${this.getDocBasePath()}:commit`;
  }

  private async getAccessToken(): Promise<string | null> {
    if (this.metadataUnavailable) {
      return null;
    }
    const now = Date.now();
    if (this.cachedToken !== null && now < this.cachedToken.expiresAtMs) {
      return this.cachedToken.accessToken;
    }
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), METADATA_TIMEOUT_MS);
      const res = await fetch(METADATA_TOKEN_URL, {
        headers: { 'Metadata-Flavor': 'Google' },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) {
        this.metadataUnavailable = true;
        return null;
      }
      const data = (await res.json()) as { access_token?: string; expires_in?: number };
      if (typeof data.access_token !== 'string' || data.access_token.length === 0) {
        this.metadataUnavailable = true;
        return null;
      }
      const expiresInMs = (typeof data.expires_in === 'number' ? data.expires_in : 300) * 1000;
      this.cachedToken = {
        accessToken: data.access_token,
        expiresAtMs: now + Math.max(10_000, expiresInMs - TOKEN_REFRESH_BUFFER_MS),
      };
      return this.cachedToken.accessToken;
    } catch {
      this.metadataUnavailable = true;
      return null;
    }
  }

  async load(uid: string): Promise<PersistedCharacterRecord | null> {
    const token = await this.getAccessToken();
    if (token === null) {
      return this.fallback.load(uid);
    }
    try {
      const res = await fetch(this.getDocUrl(uid), {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 404) {
        return null;
      }
      if (!res.ok) {
        return this.fallback.load(uid);
      }
      const doc = (await res.json()) as FirestoreDocument;
      return fromFirestoreDocument(uid, doc);
    } catch {
      return this.fallback.load(uid);
    }
  }

  async saveOne(record: Readonly<PersistedCharacterRecord>): Promise<void> {
    await this.fallback.saveOne(record);
    const token = await this.getAccessToken();
    if (token === null) {
      return;
    }
    try {
      await fetch(this.getDocUrl(record.uid), {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ fields: toFirestoreFields(record) }),
      });
    } catch {
      return;
    }
  }

  async saveBatch(records: readonly Readonly<PersistedCharacterRecord>[]): Promise<void> {
    if (records.length === 0) {
      return;
    }
    await this.fallback.saveBatch(records);
    const token = await this.getAccessToken();
    if (token === null) {
      return;
    }
    const basePath = this.getDocBasePath();
    const writes: Array<{ update: { name: string; fields: Record<string, FirestoreValue> } }> = [];
    for (let i = 0; i < records.length; i++) {
      const record = records[i];
      if (record !== undefined) {
        writes.push({
          update: {
            name: `${basePath}/${DEFAULT_COLLECTION}/${encodeURIComponent(record.uid)}`,
            fields: toFirestoreFields(record),
          },
        });
      }
    }
    try {
      await fetch(this.getCommitUrl(), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ writes }),
      });
    } catch {
      return;
    }
  }
}

export function createDefaultPersistenceStore(): ICharacterPersistenceStore {
  const projectId = (process.env.FIREBASE_PROJECT_ID ?? process.env.GOOGLE_CLOUD_PROJECT ?? '').trim();
  if (projectId.length === 0) {
    return new InMemoryPersistenceStore();
  }
  return new FirestoreRestStore(projectId, process.env.FIRESTORE_DATABASE_ID ?? DEFAULT_DATABASE_ID);
}
