// made by alienGraphs | client/src/auth/FirebaseClientAuth.ts
export interface AuthSession {
  uid: string;
  displayName: string;
  idToken: string;
  isGuest: boolean;
  refreshToken: () => Promise<string>;
}

interface FirebaseConfig {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  appId?: string;
  [key: string]: unknown;
}

interface FirebaseUserLike {
  uid: string;
  displayName?: string | null;
  isAnonymous?: boolean;
  getIdToken: (forceRefresh?: boolean) => Promise<string>;
}

interface FirebaseAuthLike {
  signInWithPopup?: (provider: unknown) => Promise<{ user: FirebaseUserLike }>;
  signInAnonymously?: () => Promise<{ user: FirebaseUserLike }>;
}

interface FirebaseAppModule {
  initializeApp: (config: FirebaseConfig) => unknown;
  getApps?: () => unknown[];
}

interface FirebaseAuthModule {
  getAuth: (app?: unknown) => unknown;
  GoogleAuthProvider: new () => unknown;
  signInWithPopup: (auth: unknown, provider: unknown) => Promise<{ user: FirebaseUserLike }>;
  signInAnonymously: (auth: unknown) => Promise<{ user: FirebaseUserLike }>;
}

interface FirebaseWindow extends Window {
  __FIREBASE_CONFIG__?: FirebaseConfig;
  __FIREBASE_AUTH__?: FirebaseAuthLike;
  __FIREBASE_GOOGLE_PROVIDER__?: unknown;
}

const FIREBASE_APP_ESM = 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
const FIREBASE_AUTH_ESM = 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';

function randomHex(byteCount: number): string {
  const bytes = new Uint8Array(byteCount);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteCount; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = '';
  for (let i = 0; i < byteCount; i++) {
    out += (bytes[i] ?? 0).toString(16).padStart(2, '0');
  }
  return out;
}

export function createGuestSession(preferredName?: string): AuthSession {
  const hex = randomHex(6);
  const uid = `guest_${hex}`;
  const cleanName = (preferredName ?? '').trim().slice(0, 18);
  const displayName = cleanName.length > 0 ? cleanName : `Drifter_${hex.slice(0, 4).toUpperCase()}`;
  const idToken = `guest:${hex}`;
  return {
    uid,
    displayName,
    idToken,
    isGuest: true,
    refreshToken: async () => idToken,
  };
}

function hasAutoGuestParam(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const params = new URLSearchParams(window.location.search);
  return params.get('guest') === '1';
}

function toAuthSession(user: FirebaseUserLike, token: string, fallbackName: string, isGuest: boolean): AuthSession {
  const cleanFallback = fallbackName.trim().slice(0, 18);
  const defaultName = cleanFallback.length > 0 ? cleanFallback : `Drifter_${user.uid.slice(0, 4).toUpperCase()}`;
  return {
    uid: user.uid,
    displayName: user.displayName && user.displayName.trim().length > 0 ? user.displayName : defaultName,
    idToken: token,
    isGuest,
    refreshToken: async () => user.getIdToken(true),
  };
}

async function dynamicImportEsm(url: string): Promise<unknown> {
  const importer = new Function('u', 'return import(u)') as (target: string) => Promise<unknown>;
  return importer(url);
}

async function fetchFirebaseConfig(): Promise<FirebaseConfig | null> {
  if (typeof window === 'undefined') {
    return null;
  }
  const fw = window as FirebaseWindow;
  if (fw.__FIREBASE_CONFIG__ && fw.__FIREBASE_CONFIG__.apiKey) {
    return fw.__FIREBASE_CONFIG__;
  }
  if (typeof fetch !== 'function') {
    return null;
  }
  try {
    const res = await fetch('/firebase-applet-config.json', { cache: 'no-store' });
    if (!res.ok) {
      return null;
    }
    const cfg = (await res.json()) as FirebaseConfig;
    if (cfg && typeof cfg.apiKey === 'string' && cfg.apiKey.length > 0) {
      fw.__FIREBASE_CONFIG__ = cfg;
      return cfg;
    }
  } catch {
    return null;
  }
  return null;
}

async function ensureFirebaseAuth(): Promise<FirebaseAuthLike | null> {
  if (typeof window === 'undefined') {
    return null;
  }
  const fw = window as FirebaseWindow;
  if (fw.__FIREBASE_AUTH__) {
    return fw.__FIREBASE_AUTH__;
  }
  const config = await fetchFirebaseConfig();
  if (!config) {
    return null;
  }
  try {
    const appMod = (await dynamicImportEsm(FIREBASE_APP_ESM)) as FirebaseAppModule;
    const authMod = (await dynamicImportEsm(FIREBASE_AUTH_ESM)) as FirebaseAuthModule;
    const existing = typeof appMod.getApps === 'function' ? appMod.getApps() : [];
    const app = existing.length > 0 ? existing[0] : appMod.initializeApp(config);
    const authInstance = authMod.getAuth(app);
    const provider = new authMod.GoogleAuthProvider();
    const wrapped: FirebaseAuthLike = {
      signInWithPopup: (p: unknown) => authMod.signInWithPopup(authInstance, p),
      signInAnonymously: () => authMod.signInAnonymously(authInstance),
    };
    fw.__FIREBASE_AUTH__ = wrapped;
    fw.__FIREBASE_GOOGLE_PROVIDER__ = provider;
    return wrapped;
  } catch {
    return null;
  }
}

export async function signInWithGoogleOrFallback(preferredName?: string): Promise<AuthSession> {
  const fw = window as FirebaseWindow;
  const auth = await ensureFirebaseAuth();
  if (auth && typeof auth.signInWithPopup === 'function') {
    const result = await auth.signInWithPopup(fw.__FIREBASE_GOOGLE_PROVIDER__);
    const token = await result.user.getIdToken(false);
    return toAuthSession(result.user, token, preferredName ?? '', false);
  }
  return createGuestSession(preferredName);
}

export async function signInAsGuestOrFallback(preferredName?: string): Promise<AuthSession> {
  const auth = await ensureFirebaseAuth();
  if (auth && typeof auth.signInAnonymously === 'function') {
    try {
      const result = await auth.signInAnonymously();
      const token = await result.user.getIdToken(false);
      return toAuthSession(result.user, token, preferredName ?? '', true);
    } catch {
      return createGuestSession(preferredName);
    }
  }
  return createGuestSession(preferredName);
}

export function promptLogin(mountEl?: HTMLElement | null): Promise<AuthSession> {
  if (hasAutoGuestParam()) {
    return Promise.resolve(createGuestSession());
  }

  return new Promise<AuthSession>((resolve) => {
    const host = mountEl ?? document.body;
    const overlay = document.createElement('div');
    overlay.id = 'ro-login-overlay';
    overlay.className = 'ro-login-overlay';

    const win = document.createElement('div');
    win.className = 'ro-window ro-login-window';

    const title = document.createElement('div');
    title.className = 'ro-titlebar';
    const titleText = document.createElement('span');
    titleText.textContent = 'Login · StarBeings Online Channel';
    title.appendChild(titleText);

    const body = document.createElement('div');
    body.className = 'ro-window-body ro-login-body';

    const logo = document.createElement('div');
    logo.className = 'ro-login-logo';
    logo.textContent = 'STARBEINGS ONLINE';

    const subtitle = document.createElement('div');
    subtitle.className = 'ro-login-subtitle';
    subtitle.textContent = 'Isometric 2.5D Action RPG';

    const nameLabel = document.createElement('label');
    nameLabel.className = 'ro-login-label';
    nameLabel.textContent = 'Character Name';

    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.maxLength = 18;
    nameInput.placeholder = 'Star Drifter';
    nameInput.className = 'ro-input';

    const btnRow = document.createElement('div');
    btnRow.className = 'ro-login-actions';

    const guestBtn = document.createElement('button');
    guestBtn.type = 'button';
    guestBtn.className = 'ro-btn ro-btn-primary';
    guestBtn.textContent = 'Play as Guest';

    const googleBtn = document.createElement('button');
    googleBtn.type = 'button';
    googleBtn.className = 'ro-btn';
    googleBtn.textContent = 'Google (Guest Fallback)';

    const note = document.createElement('div');
    note.className = 'ro-login-note';
    note.textContent = 'Checking Firebase Auth configuration...';

    const setButtonsDisabled = (disabled: boolean): void => {
      guestBtn.disabled = disabled;
      googleBtn.disabled = disabled;
    };

    const finish = (session: AuthSession): void => {
      overlay.remove();
      resolve(session);
    };

    void fetchFirebaseConfig().then((cfg) => {
      if (!overlay.isConnected) {
        return;
      }
      if (cfg) {
        googleBtn.textContent = 'Sign in with Google';
        note.textContent = 'Google Sign-In & Anonymous Guest enabled via Firebase Auth.';
      } else {
        googleBtn.textContent = 'Google (Guest Fallback)';
        note.textContent = 'Firebase config not detected — Guest mode plays immediately.';
      }
    });

    const handleGuest = (): void => {
      setButtonsDisabled(true);
      note.textContent = 'Entering as Guest...';
      void signInAsGuestOrFallback(nameInput.value)
        .then((session) => finish(session))
        .catch(() => finish(createGuestSession(nameInput.value)));
    };

    guestBtn.addEventListener('click', handleGuest);

    nameInput.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        handleGuest();
      }
    });

    googleBtn.addEventListener('click', () => {
      setButtonsDisabled(true);
      note.textContent = 'Connecting to Google Sign-In...';
      void signInWithGoogleOrFallback(nameInput.value)
        .then((session) => finish(session))
        .catch(() => {
          note.textContent = 'Google sign-in unavailable; entering as Guest.';
          finish(createGuestSession(nameInput.value));
        });
    });

    btnRow.appendChild(guestBtn);
    btnRow.appendChild(googleBtn);
    body.appendChild(logo);
    body.appendChild(subtitle);
    body.appendChild(nameLabel);
    body.appendChild(nameInput);
    body.appendChild(btnRow);
    body.appendChild(note);
    win.appendChild(title);
    win.appendChild(body);
    overlay.appendChild(win);
    host.appendChild(overlay);
    nameInput.focus();
  });
}
