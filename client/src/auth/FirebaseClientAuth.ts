export interface AuthSession {
  uid: string;
  displayName: string;
  idToken: string;
  isGuest: boolean;
  refreshToken: () => Promise<string>;
}

interface FirebaseGlobalAuthUser {
  uid: string;
  displayName?: string | null;
  getIdToken: (forceRefresh?: boolean) => Promise<string>;
}

interface FirebaseGlobalAuth {
  signInWithPopup?: (provider: unknown) => Promise<{ user: FirebaseGlobalAuthUser }>;
  signInAnonymously?: () => Promise<{ user: FirebaseGlobalAuthUser }>;
}

interface FirebaseWindow extends Window {
  __FIREBASE_CONFIG__?: Record<string, unknown>;
  __FIREBASE_AUTH__?: FirebaseGlobalAuth;
  __FIREBASE_GOOGLE_PROVIDER__?: unknown;
}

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
  const displayName = cleanName.length > 0 ? cleanName : `Novice_${hex.slice(0, 4).toUpperCase()}`;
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

function hasFirebaseConfig(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const fw = window as FirebaseWindow;
  return Boolean(fw.__FIREBASE_CONFIG__);
}

export async function signInWithGoogleOrFallback(): Promise<AuthSession> {
  const fw = window as FirebaseWindow;
  const auth = fw.__FIREBASE_AUTH__;
  if (fw.__FIREBASE_CONFIG__ && auth && typeof auth.signInWithPopup === 'function') {
    const result = await auth.signInWithPopup(fw.__FIREBASE_GOOGLE_PROVIDER__);
    const user = result.user;
    const token = await user.getIdToken(false);
    return {
      uid: user.uid,
      displayName: user.displayName ?? `Adventurer_${user.uid.slice(0, 4)}`,
      idToken: token,
      isGuest: false,
      refreshToken: async () => user.getIdToken(true),
    };
  }
  return createGuestSession();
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
    titleText.textContent = 'Login · Prontera Channel';
    title.appendChild(titleText);

    const body = document.createElement('div');
    body.className = 'ro-window-body ro-login-body';

    const logo = document.createElement('div');
    logo.className = 'ro-login-logo';
    logo.textContent = 'PRONTERA ONLINE';

    const subtitle = document.createElement('div');
    subtitle.className = 'ro-login-subtitle';
    subtitle.textContent = 'Isometric 10 Hz Classic Sandbox';

    const nameLabel = document.createElement('label');
    nameLabel.className = 'ro-login-label';
    nameLabel.textContent = 'Character Name';

    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.maxLength = 18;
    nameInput.placeholder = 'Novice';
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
    googleBtn.textContent = hasFirebaseConfig() ? 'Sign in with Google' : 'Google (Guest Fallback)';

    const note = document.createElement('div');
    note.className = 'ro-login-note';
    note.textContent = hasFirebaseConfig()
      ? 'Google Sign-In enabled via Firebase Auth.'
      : 'Firebase config not detected — Guest mode plays immediately.';

    const finish = (session: AuthSession): void => {
      overlay.remove();
      resolve(session);
    };

    guestBtn.addEventListener('click', () => {
      finish(createGuestSession(nameInput.value));
    });

    nameInput.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        finish(createGuestSession(nameInput.value));
      }
    });

    googleBtn.addEventListener('click', () => {
      googleBtn.disabled = true;
      guestBtn.disabled = true;
      note.textContent = 'Connecting...';
      void signInWithGoogleOrFallback()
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
