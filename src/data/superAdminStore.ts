export const SUPER_ADMIN_CONFIG_KEY = 'expose_super_admin_config_v1';
export const SUPER_ADMIN_AUTH_KEY = 'expose_super_admin_auth_v1';
export const SUPER_ADMIN_AUTOSYNC_KEY = 'expose_super_admin_autosync_v1';

export interface ManagedAdminAccount {
  id: string;
  username: string;
  email: string;
  name: string;
  nip: string;
  scope: 'all' | 'D4' | 'D3-semarang' | 'D3-purwokerto';
  password?: string;
  pin?: string;
  isPrimary?: boolean;
  isActive: boolean;
  createdAt: string;
}

export interface SuperAdminConfig {
  pinActivated: boolean;
  admins: ManagedAdminAccount[];
  updatedAt: string;
}

export interface SuperAdminSession {
  adminId: string;
  username: string;
  displayName: string;
  email: string;
  authenticatedAt: string;
}

const ADMIN_NORMALIZED_FLAG_KEY = 'expose_d4_admin_normalized_v2';

export function createDefaultSuperAdminConfig(): SuperAdminConfig {
  return {
    pinActivated: false,
    admins: [
      {
        id: 'sys-admin-1',
        username: 'admin',
        email: 'admin.jtrr@poltekkes-smg.ac.id',
        name: 'Administrator E-XPOSE',
        nip: '197001011995031001',
        scope: 'all',
        password: '1234',
        pin: '',
        isPrimary: true,
        isActive: true,
        createdAt: new Date().toISOString(),
      },
    ],
    updatedAt: new Date().toISOString(),
  };
}

export function loadSuperAdminConfig(): SuperAdminConfig {
  try {
    const normalized = window.localStorage.getItem(ADMIN_NORMALIZED_FLAG_KEY) === '1';
    if (!normalized) {
      const fresh = createDefaultSuperAdminConfig();
      window.localStorage.setItem(SUPER_ADMIN_CONFIG_KEY, JSON.stringify(fresh));
      window.localStorage.removeItem(SUPER_ADMIN_AUTH_KEY);
      window.localStorage.setItem(ADMIN_NORMALIZED_FLAG_KEY, '1');
      return fresh;
    }
    const raw = window.localStorage.getItem(SUPER_ADMIN_CONFIG_KEY);
    if (!raw) return createDefaultSuperAdminConfig();
    const parsed = JSON.parse(raw) as Partial<SuperAdminConfig>;
    if (!parsed || !Array.isArray(parsed.admins) || parsed.admins.length === 0) {
      return createDefaultSuperAdminConfig();
    }
    const hasPrimary = parsed.admins.some(
      (a) => a.isPrimary || a.username.toLowerCase() === 'admin'
    );
    const admins = hasPrimary
      ? parsed.admins
      : [...createDefaultSuperAdminConfig().admins, ...parsed.admins];
    return {
      pinActivated: Boolean(parsed.pinActivated),
      admins,
      updatedAt:
        typeof parsed.updatedAt === 'string'
          ? parsed.updatedAt
          : new Date().toISOString(),
    };
  } catch {
    return createDefaultSuperAdminConfig();
  }
}

export function saveSuperAdminConfig(config: SuperAdminConfig): void {
  try {
    window.localStorage.setItem(
      SUPER_ADMIN_CONFIG_KEY,
      JSON.stringify({ ...config, updatedAt: new Date().toISOString() })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSuperAdminSession(): SuperAdminSession | null {
  try {
    const raw = window.localStorage.getItem(SUPER_ADMIN_AUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SuperAdminSession>;
    if (!parsed.adminId || !parsed.username) return null;
    return {
      adminId: parsed.adminId,
      username: parsed.username,
      displayName: parsed.displayName || parsed.username,
      email: parsed.email || '',
      authenticatedAt: parsed.authenticatedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveSuperAdminSession(session: SuperAdminSession | null): void {
  try {
    if (session) {
      window.localStorage.setItem(SUPER_ADMIN_AUTH_KEY, JSON.stringify(session));
    } else {
      window.localStorage.removeItem(SUPER_ADMIN_AUTH_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function loadAutoSyncPreference(): boolean {
  try {
    const raw = window.localStorage.getItem(SUPER_ADMIN_AUTOSYNC_KEY);
    if (raw === null) return true;
    return raw === '1';
  } catch {
    return true;
  }
}

export function saveAutoSyncPreference(enabled: boolean): void {
  try {
    window.localStorage.setItem(SUPER_ADMIN_AUTOSYNC_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage quota errors
  }
}

export function matchManagedAdminCredential(
  usernameOrEmail: string,
  secret: string
): { ok: true; admin: ManagedAdminAccount } | { ok: false; error: string } {
  const q = usernameOrEmail.trim().toLowerCase();
  const pass = secret.trim();
  if (!q || !pass) {
    return { ok: false, error: 'Username/Email dan Password/PIN wajib diisi.' };
  }
  const config = loadSuperAdminConfig();
  const matched = config.admins.find(
    (a) =>
      a.username.toLowerCase() === q ||
      a.email.toLowerCase() === q ||
      a.nip.toLowerCase() === q
  );
  if (!matched) {
    return { ok: false, error: 'Akun Admin tidak ditemukan di sistem E-XPOSE.' };
  }
  if (!matched.isActive) {
    return { ok: false, error: 'Akun Admin ini sedang dinonaktifkan.' };
  }
  const expectedPass = matched.password || '1234';
  const expectedPin = matched.pin?.trim();
  const valid =
    pass === expectedPass || (Boolean(expectedPin) && pass === expectedPin);
  if (!valid) {
    return { ok: false, error: 'Password atau PIN Admin tidak sesuai.' };
  }
  return { ok: true, admin: matched };
}
