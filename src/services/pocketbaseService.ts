import {
  EXPOSE_NAMESPACE_PATHS,
  ExposeNamespaceKey,
  resolveScopedStoragePath,
} from '../data/programIsolation';

/**
 * Layanan penyimpanan, isolasi namespace, monitoring koneksi, dan antrean lokal
 * offline-first E-XPOSE untuk 1 instance PocketBase bersama (/pb atau port 8090).
 *
 * Penjaminan keamanan & isolasi:
 * - Seluruh request koleksi wajib lolos allowlist `expose_d4_*` / `expose_d3_*`
 *   sehingga koleksi milik OSCE tidak pernah tersentuh.
 * - Setiap jenjang & lokasi memiliki folder logis (`/home/expose/storage/<ns>`)
 *   dan antrean lokal terpisah.
 * - Timeout, network error, 401, 403, 404, dan 5xx ditangani terukur tanpa crash UI.
 * - Mutasi saat offline disimpan ke antrean dengan idempotencyKey (deduplikasi) dan
 *   di-replay otomatis ketika health check pulih.
 */

export const DEFAULT_POCKETBASE_URL =
  (typeof import.meta !== 'undefined' &&
    (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_POCKETBASE_URL) ||
  '/pb';

const PB_CONFIG_STORAGE_KEY = 'expose_pb_config_v1';
const PB_METRICS_STORAGE_KEY = 'expose_pb_metrics_v1';
const PB_REQUEST_TIMEOUT_MS = 2800;
const PB_MAX_QUEUE_ITEMS = 500;

export const EXPOSE_PB_COLLECTIONS = {
  D4: {
    prefix: 'expose_d4_',
    users: 'expose_d4_users',
    schedules: 'expose_d4_schedules',
    scores: 'expose_d4_scores',
    minutes: 'expose_d4_minutes',
    revisions: 'expose_d4_revisions',
  },
  D3: {
    prefix: 'expose_d3_',
    locationField: 'location' as const,
    supportedLocations: ['Semarang', 'Purwokerto'] as const,
    users: 'expose_d3_users',
    schedules: 'expose_d3_schedules',
    scores: 'expose_d3_scores',
    minutes: 'expose_d3_minutes',
    revisions: 'expose_d3_revisions',
  },
} as const;

export type ExposeD4CollectionName =
  | typeof EXPOSE_PB_COLLECTIONS.D4.users
  | typeof EXPOSE_PB_COLLECTIONS.D4.schedules
  | typeof EXPOSE_PB_COLLECTIONS.D4.scores
  | typeof EXPOSE_PB_COLLECTIONS.D4.minutes
  | typeof EXPOSE_PB_COLLECTIONS.D4.revisions;

export type ExposeD3CollectionName =
  | typeof EXPOSE_PB_COLLECTIONS.D3.users
  | typeof EXPOSE_PB_COLLECTIONS.D3.schedules
  | typeof EXPOSE_PB_COLLECTIONS.D3.scores
  | typeof EXPOSE_PB_COLLECTIONS.D3.minutes
  | typeof EXPOSE_PB_COLLECTIONS.D3.revisions;

export type ExposeAllowedCollectionName = ExposeD4CollectionName | ExposeD3CollectionName;

const ALLOWED_COLLECTIONS_BY_NAMESPACE: Record<ExposeNamespaceKey, readonly string[]> = {
  d4: [
    EXPOSE_PB_COLLECTIONS.D4.users,
    EXPOSE_PB_COLLECTIONS.D4.schedules,
    EXPOSE_PB_COLLECTIONS.D4.scores,
    EXPOSE_PB_COLLECTIONS.D4.minutes,
    EXPOSE_PB_COLLECTIONS.D4.revisions,
  ],
  d3_semarang: [
    EXPOSE_PB_COLLECTIONS.D3.users,
    EXPOSE_PB_COLLECTIONS.D3.schedules,
    EXPOSE_PB_COLLECTIONS.D3.scores,
    EXPOSE_PB_COLLECTIONS.D3.minutes,
    EXPOSE_PB_COLLECTIONS.D3.revisions,
  ],
  d3_purwokerto: [
    EXPOSE_PB_COLLECTIONS.D3.users,
    EXPOSE_PB_COLLECTIONS.D3.schedules,
    EXPOSE_PB_COLLECTIONS.D3.scores,
    EXPOSE_PB_COLLECTIONS.D3.minutes,
    EXPOSE_PB_COLLECTIONS.D3.revisions,
  ],
};

export type PocketBaseConnectionState = 'connected' | 'disconnected' | 'checking' | 'unchecked';

export type PocketBaseErrorCategory =
  | 'none'
  | 'timeout'
  | 'network'
  | 'auth'
  | 'forbidden'
  | 'not_found'
  | 'server'
  | 'http'
  | 'invalid_url';

export type ExposeMutationEntityType =
  | 'plotting'
  | 'bulk_plotting'
  | 'score'
  | 'revision'
  | 'signature'
  | 'berita_acara'
  | 'snapshot';

export interface ExposeQueuedMutation {
  id: string;
  idempotencyKey: string;
  namespace: ExposeNamespaceKey;
  collection: ExposeAllowedCollectionName;
  storagePath: string;
  entityType: ExposeMutationEntityType;
  entityId: string;
  action: 'upsert' | 'delete';
  payload: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  attempts: number;
  lastError: string | null;
}

export interface PocketBaseD4CollectionCounts {
  users: number;
  schedules: number;
  scores: number;
  minutes: number;
  revisions: number;
  totalRecords: number;
}

export interface PocketBaseDailyMetrics {
  dateKey: string;
  readsToday: number;
  writesToday: number;
  backupQueue: number;
  lastSyncedAt: string | null;
  collectionCounts: PocketBaseD4CollectionCounts;
}

export interface PocketBaseConfig {
  baseUrl: string;
  autoConnect: boolean;
  lastCheckedAt: string | null;
  lastStatus: 'connected' | 'local_fallback' | 'unchecked';
  lastErrorCategory: PocketBaseErrorCategory;
  lastHttpStatus: number | null;
  lastLatencyMs: number | null;
  lastMessage: string;
}

export interface PocketBaseReplaySummary {
  attempted: number;
  replayed: number;
  remaining: number;
  errorCategory: PocketBaseErrorCategory;
  message: string;
}

export interface PocketBaseHealthResult {
  connected: boolean;
  mode: 'pocketbase' | 'local_fallback';
  url: string;
  latencyMs: number;
  errorCategory: PocketBaseErrorCategory;
  httpStatus: number | null;
  message: string;
  checkedAt: string;
  collectionCounts: PocketBaseD4CollectionCounts;
  replaySummary: PocketBaseReplaySummary | null;
}

export const EMPTY_D4_COLLECTION_COUNTS: PocketBaseD4CollectionCounts = {
  users: 0,
  schedules: 0,
  scores: 0,
  minutes: 0,
  revisions: 0,
  totalRecords: 0,
};

/**
 * Validasi URL endpoint PocketBase: hanya izinkan path relatif aman (contoh `/pb`)
 * atau URL `http:` / `https:` tanpa kredensial tertanam.
 */
export function normalizeAndValidateBaseUrl(raw: string): {
  ok: boolean;
  url: string;
  error?: string;
} {
  const trimmed = String(raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) {
    return { ok: true, url: DEFAULT_POCKETBASE_URL };
  }
  // Tolak karakter kontrol atau skema berbahaya
  if (/[\s\\<>]/.test(trimmed)) {
    return {
      ok: false,
      url: DEFAULT_POCKETBASE_URL,
      error: 'URL PocketBase tidak valid. Gunakan /pb atau http://localhost:8090.',
    };
  }
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || trimmed.includes('..')) {
      return {
        ok: false,
        url: DEFAULT_POCKETBASE_URL,
        error: 'Path proxy tidak valid. Gunakan path relatif aman seperti /pb.',
      };
    }
    return { ok: true, url: trimmed };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        ok: false,
        url: DEFAULT_POCKETBASE_URL,
        error: 'Protokol harus http:// atau https:// (atau path /pb).',
      };
    }
    if (parsed.username || parsed.password) {
      return {
        ok: false,
        url: DEFAULT_POCKETBASE_URL,
        error: 'Jangan menyertakan kredensial di dalam URL PocketBase.',
      };
    }
    return { ok: true, url: parsed.toString().replace(/\/+$/, '') };
  } catch {
    return {
      ok: false,
      url: DEFAULT_POCKETBASE_URL,
      error: 'Format URL PocketBase tidak dikenali. Gunakan /pb atau http://localhost:8090.',
    };
  }
}

/**
 * Penjaga ketat allowlist koleksi agar request E-XPOSE tidak pernah menyentuh
 * koleksi OSCE atau mencampur D IV dengan D III.
 */
export function assertExposeCollectionAllowed(
  namespace: ExposeNamespaceKey,
  collection: string
): asserts collection is ExposeAllowedCollectionName {
  const allowed = ALLOWED_COLLECTIONS_BY_NAMESPACE[namespace];
  const expectedPrefix = EXPOSE_NAMESPACE_PATHS[namespace].pbPrefix;
  if (!collection.startsWith(expectedPrefix) || !allowed.includes(collection)) {
    throw new Error(
      `Operasi ditolak: koleksi "${collection}" berada di luar namespace "${namespace}".`
    );
  }
}

function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatNowClock(): string {
  try {
    return new Date().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return new Date().toISOString().slice(11, 19);
  }
}

function classifyHttpStatus(status: number): PocketBaseErrorCategory {
  if (status === 401) return 'auth';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'not_found';
  if (status >= 500) return 'server';
  if (status >= 400) return 'http';
  return 'none';
}

function buildErrorMessage(
  category: PocketBaseErrorCategory,
  url: string,
  httpStatus: number | null
): string {
  switch (category) {
    case 'timeout':
      return `Koneksi ke ${url} melewati batas waktu (${PB_REQUEST_TIMEOUT_MS} ms). Mutasi disimpan aman ke antrean lokal.`;
    case 'network':
      return `PocketBase di ${url} tidak terjangkau (server mati / proxy belum aktif). Aplikasi berjalan aman di mode lokal & antrean cadangan aktif.`;
    case 'auth':
      return `Server ${url} menolak akses (HTTP 401 — autentikasi diperlukan). Mutasi tetap diamankan di antrean lokal.`;
    case 'forbidden':
      return `Server ${url} membatasi izin koleksi (HTTP 403 — periksa API rules expose_d4_*). Mutasi tetap diamankan di antrean lokal.`;
    case 'not_found':
      return `Endpoint/koleksi di ${url} tidak ditemukan (HTTP 404). Pastikan reverse proxy /pb dan koleksi expose_d4_* sudah tersedia.`;
    case 'server':
      return `Server PocketBase di ${url} mengalami gangguan (HTTP ${httpStatus ?? '5xx'}). Mutasi ditampung di antrean lokal hingga pulih.`;
    case 'invalid_url':
      return `Format endpoint PocketBase tidak valid. Gunakan /pb atau http://localhost:8090.`;
    default:
      return `Server ${url} merespons HTTP ${httpStatus ?? '-'}. Aplikasi berjalan aman di mode lokal.`;
  }
}

// --- ANTREAN LOKAL TERISOLASI PER JENJANG ---

export function loadExposeQueue(namespace: ExposeNamespaceKey): ExposeQueuedMutation[] {
  if (typeof window === 'undefined') return [];
  const queueKey = EXPOSE_NAMESPACE_PATHS[namespace].queueKey;
  try {
    const raw = window.localStorage.getItem(queueKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ExposeQueuedMutation =>
        Boolean(item) &&
        typeof item === 'object' &&
        item.namespace === namespace &&
        typeof item.idempotencyKey === 'string' &&
        typeof item.collection === 'string' &&
        item.collection.startsWith(EXPOSE_NAMESPACE_PATHS[namespace].pbPrefix)
    );
  } catch {
    return [];
  }
}

function saveExposeQueue(namespace: ExposeNamespaceKey, items: ExposeQueuedMutation[]): void {
  if (typeof window === 'undefined') return;
  const queueKey = EXPOSE_NAMESPACE_PATHS[namespace].queueKey;
  const bounded = items.slice(-PB_MAX_QUEUE_ITEMS);
  try {
    window.localStorage.setItem(queueKey, JSON.stringify(bounded));
  } catch {
    // Jika quota penuh, pangkas entri paling lama agar antrean terbaru tetap tersimpan
    try {
      window.localStorage.setItem(queueKey, JSON.stringify(bounded.slice(-100)));
    } catch {
      // Abaikan bila penyimpanan browser diblokir penuh
    }
  }
  if (namespace === 'd4') {
    savePocketBaseMetrics({ backupQueue: bounded.length });
  }
}

export function clearExposeNamespaceQueue(namespace: ExposeNamespaceKey): void {
  if (typeof window === 'undefined') return;
  const queueKey = EXPOSE_NAMESPACE_PATHS[namespace].queueKey;
  try {
    window.localStorage.removeItem(queueKey);
  } catch {
    // Abaikan jika browser membatasi akses penyimpanan
  }
  if (namespace === 'd4') {
    savePocketBaseMetrics({ backupQueue: 0 });
  }
}

/**
 * Menambahkan mutasi ke antrean lokal terisolasi dengan deduplikasi/idempotency:
 * mutasi berulang pada entitas & koleksi yang sama memperbarui entri yang ada.
 */
export function enqueueExposeMutation(input: {
  namespace: ExposeNamespaceKey;
  collection: ExposeAllowedCollectionName;
  storageCategory: 'signatures' | 'photos' | 'documents' | 'backups' | 'schedules';
  entityType: ExposeMutationEntityType;
  entityId: string;
  action?: 'upsert' | 'delete';
  payload: Record<string, unknown>;
  lastError?: string | null;
}): ExposeQueuedMutation {
  assertExposeCollectionAllowed(input.namespace, input.collection);
  const safeEntityId = String(input.entityId || 'record')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 96);
  const action = input.action ?? 'upsert';
  const idempotencyKey = `${input.namespace}:${input.collection}:${input.entityType}:${safeEntityId}:${action}`;
  const storagePath = resolveScopedStoragePath(
    input.namespace,
    input.storageCategory,
    safeEntityId
  );
  const nowIso = new Date().toISOString();
  const locationAttr = EXPOSE_NAMESPACE_PATHS[input.namespace].location;

  const existing = loadExposeQueue(input.namespace);
  const idx = existing.findIndex((item) => item.idempotencyKey === idempotencyKey);

  const enrichedPayload: Record<string, unknown> = {
    ...input.payload,
    namespace: input.namespace,
    storage_path: storagePath,
    idempotency_key: idempotencyKey,
    ...(locationAttr ? { location: locationAttr } : {}),
  };

  let entry: ExposeQueuedMutation;
  if (idx >= 0) {
    entry = {
      ...existing[idx],
      payload: enrichedPayload,
      storagePath,
      updatedAt: nowIso,
      lastError: input.lastError ?? existing[idx].lastError,
    };
    const next = [...existing];
    next[idx] = entry;
    saveExposeQueue(input.namespace, next);
  } else {
    entry = {
      id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      idempotencyKey,
      namespace: input.namespace,
      collection: input.collection,
      storagePath,
      entityType: input.entityType,
      entityId: safeEntityId,
      action,
      payload: enrichedPayload,
      createdAt: nowIso,
      updatedAt: nowIso,
      attempts: 0,
      lastError: input.lastError ?? null,
    };
    saveExposeQueue(input.namespace, [...existing, entry]);
  }

  if (input.namespace === 'd4') {
    const m = loadPocketBaseMetrics();
    savePocketBaseMetrics({ writesToday: m.writesToday + 1 });
  }

  return entry;
}

/**
 * Mengirim satu entri mutasi ke PocketBase dengan timeout aman dan header idempotency.
 */
async function sendMutationToPocketBase(
  baseUrl: string,
  item: ExposeQueuedMutation
): Promise<{ ok: boolean; errorCategory: PocketBaseErrorCategory; httpStatus: number | null; message: string }> {
  try {
    assertExposeCollectionAllowed(item.namespace, item.collection);
  } catch (err) {
    return {
      ok: false,
      errorCategory: 'forbidden',
      httpStatus: null,
      message: err instanceof Error ? err.message : 'Koleksi tidak diizinkan.',
    };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), PB_REQUEST_TIMEOUT_MS);
  try {
    const endpoint = `${baseUrl}/api/collections/${item.collection}/records`;
    const res = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'Idempotency-Key': item.idempotencyKey,
      },
      body: JSON.stringify(item.payload),
    });
    window.clearTimeout(timer);

    if (res.ok || res.status === 409) {
      return { ok: true, errorCategory: 'none', httpStatus: res.status, message: 'OK' };
    }
    const category = classifyHttpStatus(res.status);
    return {
      ok: false,
      errorCategory: category,
      httpStatus: res.status,
      message: buildErrorMessage(category, baseUrl, res.status),
    };
  } catch (err) {
    window.clearTimeout(timer);
    const isAbort =
      (err instanceof DOMException && err.name === 'AbortError') ||
      (err instanceof Error && err.name === 'AbortError');
    const category: PocketBaseErrorCategory = isAbort ? 'timeout' : 'network';
    return {
      ok: false,
      errorCategory: category,
      httpStatus: null,
      message: buildErrorMessage(category, baseUrl, null),
    };
  }
}

/**
 * Mengirim ulang seluruh antrean lokal untuk namespace tertentu (default: 'd4').
 * Item hanya dihapus bila server mengonfirmasi sukses (2xx / 409 duplicate idempotency).
 * Jika gagal (401/403/404/5xx/timeout/network), item tetap aman di antrean lokal.
 */
export async function replayExposeQueue(
  namespace: ExposeNamespaceKey = 'd4',
  overrideUrl?: string
): Promise<PocketBaseReplaySummary> {
  const queue = loadExposeQueue(namespace);
  if (queue.length === 0) {
    return {
      attempted: 0,
      replayed: 0,
      remaining: 0,
      errorCategory: 'none',
      message: 'Tidak ada antrean lokal tertunda.',
    };
  }

  const check = normalizeAndValidateBaseUrl(overrideUrl ?? loadPocketBaseConfig().baseUrl);
  if (!check.ok) {
    return {
      attempted: 0,
      replayed: 0,
      remaining: queue.length,
      errorCategory: 'invalid_url',
      message: check.error || buildErrorMessage('invalid_url', check.url, null),
    };
  }

  const remaining: ExposeQueuedMutation[] = [];
  let replayed = 0;
  let lastCategory: PocketBaseErrorCategory = 'none';
  let lastMessage = '';
  let abortRest = false;

  for (const item of queue) {
    if (abortRest) {
      remaining.push(item);
      continue;
    }
    const res = await sendMutationToPocketBase(check.url, item);
    if (res.ok) {
      replayed += 1;
    } else {
      lastCategory = res.errorCategory;
      lastMessage = res.message;
      remaining.push({
        ...item,
        attempts: item.attempts + 1,
        lastError: res.message,
        updatedAt: new Date().toISOString(),
      });
      // Jika jaringan mati, timeout, auth, atau server down, hentikan replay sisa item
      if (
        res.errorCategory === 'network' ||
        res.errorCategory === 'timeout' ||
        res.errorCategory === 'auth' ||
        res.errorCategory === 'forbidden' ||
        res.errorCategory === 'server'
      ) {
        abortRest = true;
      }
    }
  }

  saveExposeQueue(namespace, remaining);
  if (namespace === 'd4' && replayed > 0) {
    savePocketBaseMetrics({ lastSyncedAt: formatNowClock() });
  }

  const message =
    remaining.length === 0
      ? `${replayed} mutasi antrean lokal berhasil disinkronkan ke PocketBase.`
      : replayed > 0
        ? `${replayed} mutasi tersinkronkan, ${remaining.length} tertahan di antrean lokal (${lastMessage}).`
        : `${remaining.length} mutasi tetap aman di antrean lokal (${lastMessage}).`;

  return {
    attempted: replayed + (abortRest ? 1 : remaining.length),
    replayed,
    remaining: remaining.length,
    errorCategory: lastCategory,
    message,
  };
}

/**
 * Mencoba mengirim mutasi D IV secara langsung jika autoConnect aktif; bila gagal atau offline,
 * mutasi otomatis disimpan ke antrean lokal `expose_pb_queue_d4_v1` (idempotent).
 */
export function enqueueD4Mutation(input: {
  collection: ExposeD4CollectionName;
  storageCategory: 'signatures' | 'photos' | 'documents' | 'backups' | 'schedules';
  entityType: ExposeMutationEntityType;
  entityId: string;
  action?: 'upsert' | 'delete';
  payload: Record<string, unknown>;
}): ExposeQueuedMutation {
  const entry = enqueueExposeMutation({
    namespace: 'd4',
    ...input,
  });

  const cfg = loadPocketBaseConfig();
  if (cfg.autoConnect && cfg.lastStatus === 'connected') {
    void replayExposeQueue('d4', cfg.baseUrl).catch(() => {
      // Tetap aman di antrean lokal tanpa melempar error ke UI
    });
  }

  return entry;
}

// --- METRIK HARIAN & KONFIGURASI ---

export function loadPocketBaseMetrics(): PocketBaseDailyMetrics {
  const today = getTodayKey();
  const realQueueLength = loadExposeQueue('d4').length;
  const fallback: PocketBaseDailyMetrics = {
    dateKey: today,
    readsToday: 0,
    writesToday: 0,
    backupQueue: realQueueLength,
    lastSyncedAt: null,
    collectionCounts: { ...EMPTY_D4_COLLECTION_COUNTS },
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(PB_METRICS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PocketBaseDailyMetrics>;
    const isSameDay = parsed.dateKey === today;
    const counts = parsed.collectionCounts;
    const normalizedCounts: PocketBaseD4CollectionCounts = counts
      ? {
          users: Math.max(0, Number(counts.users) || 0),
          schedules: Math.max(0, Number(counts.schedules) || 0),
          scores: Math.max(0, Number(counts.scores) || 0),
          minutes: Math.max(0, Number(counts.minutes) || 0),
          revisions: Math.max(0, Number(counts.revisions) || 0),
          totalRecords: Math.max(0, Number(counts.totalRecords) || 0),
        }
      : { ...EMPTY_D4_COLLECTION_COUNTS };
    return {
      dateKey: today,
      readsToday: isSameDay ? Math.max(0, Number(parsed.readsToday) || 0) : 0,
      writesToday: isSameDay ? Math.max(0, Number(parsed.writesToday) || 0) : 0,
      backupQueue: realQueueLength,
      lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null,
      collectionCounts: normalizedCounts,
    };
  } catch {
    return fallback;
  }
}

export function savePocketBaseMetrics(
  patch: Partial<PocketBaseDailyMetrics>
): PocketBaseDailyMetrics {
  const current = loadPocketBaseMetrics();
  const next: PocketBaseDailyMetrics = {
    ...current,
    ...patch,
    dateKey: getTodayKey(),
    collectionCounts: patch.collectionCounts
      ? { ...patch.collectionCounts }
      : { ...current.collectionCounts },
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(PB_METRICS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Abaikan bila quota penyimpanan browser penuh
    }
  }
  return next;
}

export function recordPocketBaseRead(delta = 1): PocketBaseDailyMetrics {
  const m = loadPocketBaseMetrics();
  return savePocketBaseMetrics({ readsToday: m.readsToday + Math.max(1, delta) });
}

export function recordPocketBaseWrite(delta = 1, _queued = false): PocketBaseDailyMetrics {
  const m = loadPocketBaseMetrics();
  return savePocketBaseMetrics({
    writesToday: m.writesToday + Math.max(1, delta),
    backupQueue: loadExposeQueue('d4').length,
    lastSyncedAt: formatNowClock(),
  });
}

export function resetD4PocketBaseMetrics(): void {
  clearExposeNamespaceQueue('d4');
  savePocketBaseMetrics({
    backupQueue: 0,
    lastSyncedAt: formatNowClock(),
    collectionCounts: { ...EMPTY_D4_COLLECTION_COUNTS },
  });
}

export function loadPocketBaseConfig(): PocketBaseConfig {
  const fallback: PocketBaseConfig = {
    baseUrl: normalizeAndValidateBaseUrl(DEFAULT_POCKETBASE_URL).url,
    autoConnect: true,
    lastCheckedAt: null,
    lastStatus: 'unchecked',
    lastErrorCategory: 'none',
    lastHttpStatus: null,
    lastLatencyMs: null,
    lastMessage:
      'Siap dihubungkan ke PocketBase (/pb atau port 8090). Saat server belum merespons, aplikasi berjalan aman di mode lokal dengan antrean terisolasi.',
  };

  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(PB_CONFIG_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PocketBaseConfig>;
    const validatedUrl = normalizeAndValidateBaseUrl(parsed.baseUrl ?? fallback.baseUrl);
    return {
      baseUrl: validatedUrl.ok ? validatedUrl.url : fallback.baseUrl,
      autoConnect:
        typeof parsed.autoConnect === 'boolean' ? parsed.autoConnect : fallback.autoConnect,
      lastCheckedAt: parsed.lastCheckedAt ?? null,
      lastStatus:
        parsed.lastStatus === 'connected' || parsed.lastStatus === 'local_fallback'
          ? parsed.lastStatus
          : 'unchecked',
      lastErrorCategory:
        parsed.lastErrorCategory === 'timeout' ||
        parsed.lastErrorCategory === 'network' ||
        parsed.lastErrorCategory === 'auth' ||
        parsed.lastErrorCategory === 'forbidden' ||
        parsed.lastErrorCategory === 'not_found' ||
        parsed.lastErrorCategory === 'server' ||
        parsed.lastErrorCategory === 'http' ||
        parsed.lastErrorCategory === 'invalid_url'
          ? parsed.lastErrorCategory
          : 'none',
      lastHttpStatus: typeof parsed.lastHttpStatus === 'number' ? parsed.lastHttpStatus : null,
      lastLatencyMs: typeof parsed.lastLatencyMs === 'number' ? parsed.lastLatencyMs : null,
      lastMessage: typeof parsed.lastMessage === 'string' ? parsed.lastMessage : fallback.lastMessage,
    };
  } catch {
    return fallback;
  }
}

export function savePocketBaseConfig(patch: Partial<PocketBaseConfig>): PocketBaseConfig {
  const current = loadPocketBaseConfig();
  const validated = normalizeAndValidateBaseUrl(patch.baseUrl ?? current.baseUrl);
  const next: PocketBaseConfig = {
    ...current,
    ...patch,
    baseUrl: validated.ok ? validated.url : current.baseUrl,
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(PB_CONFIG_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Abaikan bila quota penyimpanan browser penuh
    }
  }
  return next;
}

async function fetchCollectionCountSafe(
  baseUrl: string,
  colName: ExposeD4CollectionName
): Promise<{ count: number; errorCategory: PocketBaseErrorCategory; httpStatus: number | null }> {
  try {
    assertExposeCollectionAllowed('d4', colName);
  } catch {
    return { count: 0, errorCategory: 'forbidden', httpStatus: null };
  }
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 2000);
  try {
    const res = await fetch(`${baseUrl}/api/collections/${colName}/records?page=1&perPage=1`, {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    window.clearTimeout(timer);
    if (!res.ok) {
      return {
        count: 0,
        errorCategory: classifyHttpStatus(res.status),
        httpStatus: res.status,
      };
    }
    const data = (await res.json()) as { totalItems?: unknown };
    const count =
      typeof data.totalItems === 'number' && Number.isFinite(data.totalItems)
        ? Math.max(0, data.totalItems)
        : 0;
    return { count, errorCategory: 'none', httpStatus: res.status };
  } catch (err) {
    window.clearTimeout(timer);
    const isAbort =
      (err instanceof DOMException && err.name === 'AbortError') ||
      (err instanceof Error && err.name === 'AbortError');
    return {
      count: 0,
      errorCategory: isAbort ? 'timeout' : 'network',
      httpStatus: null,
    };
  }
}

/**
 * Mengambil jumlah rekaman permanen khusus namespace D IV (expose_d4_*).
 * Tidak menyentuh koleksi milik OSCE maupun D III.
 */
export async function fetchExposeD4CollectionCounts(
  overrideUrl?: string
): Promise<PocketBaseD4CollectionCounts> {
  const checked = normalizeAndValidateBaseUrl(overrideUrl ?? loadPocketBaseConfig().baseUrl);
  if (!checked.ok) return { ...EMPTY_D4_COLLECTION_COUNTS };
  const [users, schedules, scores, minutes, revisions] = await Promise.all([
    fetchCollectionCountSafe(checked.url, EXPOSE_PB_COLLECTIONS.D4.users),
    fetchCollectionCountSafe(checked.url, EXPOSE_PB_COLLECTIONS.D4.schedules),
    fetchCollectionCountSafe(checked.url, EXPOSE_PB_COLLECTIONS.D4.scores),
    fetchCollectionCountSafe(checked.url, EXPOSE_PB_COLLECTIONS.D4.minutes),
    fetchCollectionCountSafe(checked.url, EXPOSE_PB_COLLECTIONS.D4.revisions),
  ]);
  const counts: PocketBaseD4CollectionCounts = {
    users: users.count,
    schedules: schedules.count,
    scores: scores.count,
    minutes: minutes.count,
    revisions: revisions.count,
    totalRecords: users.count + schedules.count + scores.count + minutes.count + revisions.count,
  };
  savePocketBaseMetrics({ collectionCounts: counts });
  return counts;
}

export async function checkPocketBaseHealth(overrideUrl?: string): Promise<PocketBaseHealthResult> {
  const validated = normalizeAndValidateBaseUrl(overrideUrl ?? loadPocketBaseConfig().baseUrl);
  const checkedAt = formatNowClock();

  if (!validated.ok) {
    const message = validated.error || buildErrorMessage('invalid_url', validated.url, null);
    savePocketBaseConfig({
      lastCheckedAt: checkedAt,
      lastStatus: 'local_fallback',
      lastErrorCategory: 'invalid_url',
      lastHttpStatus: null,
      lastLatencyMs: null,
      lastMessage: message,
    });
    return {
      connected: false,
      mode: 'local_fallback',
      url: validated.url,
      latencyMs: 0,
      errorCategory: 'invalid_url',
      httpStatus: null,
      message,
      checkedAt,
      collectionCounts: { ...EMPTY_D4_COLLECTION_COUNTS },
      replaySummary: null,
    };
  }

  const url = validated.url;
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), PB_REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(`${url}/api/health`, {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    window.clearTimeout(timer);
    const endedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const latencyMs = Math.max(1, Math.round(endedAt - startedAt));

    if (res.ok) {
      const counts = await fetchExposeD4CollectionCounts(url);
      recordPocketBaseRead(1);
      // Replay otomatis antrean lokal D IV saat koneksi pulih
      const cfg = loadPocketBaseConfig();
      const pendingCount = loadExposeQueue('d4').length;
      const replaySummary =
        cfg.autoConnect && pendingCount > 0 ? await replayExposeQueue('d4', url) : null;
      savePocketBaseMetrics({
        lastSyncedAt: checkedAt,
        backupQueue: loadExposeQueue('d4').length,
      });
      const baseMsg = `Terhubung ke PocketBase (${url}) · Latensi ${latencyMs} ms. Namespace expose_d4_* & expose_d3_* terisolasi (koleksi OSCE tidak tersentuh).`;
      const message = replaySummary ? `${baseMsg} ${replaySummary.message}` : baseMsg;
      savePocketBaseConfig({
        baseUrl: url,
        lastCheckedAt: checkedAt,
        lastStatus: 'connected',
        lastErrorCategory: 'none',
        lastHttpStatus: res.status,
        lastLatencyMs: latencyMs,
        lastMessage: message,
      });
      return {
        connected: true,
        mode: 'pocketbase',
        url,
        latencyMs,
        errorCategory: 'none',
        httpStatus: res.status,
        message,
        checkedAt,
        collectionCounts: counts,
        replaySummary,
      };
    }

    const category = classifyHttpStatus(res.status);
    const message = buildErrorMessage(category, url, res.status);
    savePocketBaseMetrics({
      collectionCounts: { ...EMPTY_D4_COLLECTION_COUNTS },
      backupQueue: loadExposeQueue('d4').length,
    });
    savePocketBaseConfig({
      baseUrl: url,
      lastCheckedAt: checkedAt,
      lastStatus: 'local_fallback',
      lastErrorCategory: category,
      lastHttpStatus: res.status,
      lastLatencyMs: latencyMs,
      lastMessage: message,
    });
    return {
      connected: false,
      mode: 'local_fallback',
      url,
      latencyMs,
      errorCategory: category,
      httpStatus: res.status,
      message,
      checkedAt,
      collectionCounts: { ...EMPTY_D4_COLLECTION_COUNTS },
      replaySummary: null,
    };
  } catch (err) {
    window.clearTimeout(timer);
    const endedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const latencyMs = Math.max(1, Math.round(endedAt - startedAt));
    const isAbort =
      (err instanceof DOMException && err.name === 'AbortError') ||
      (err instanceof Error && err.name === 'AbortError');
    const category: PocketBaseErrorCategory = isAbort ? 'timeout' : 'network';
    const message = buildErrorMessage(category, url, null);
    savePocketBaseMetrics({
      collectionCounts: { ...EMPTY_D4_COLLECTION_COUNTS },
      backupQueue: loadExposeQueue('d4').length,
    });
    savePocketBaseConfig({
      baseUrl: url,
      lastCheckedAt: checkedAt,
      lastStatus: 'local_fallback',
      lastErrorCategory: category,
      lastHttpStatus: null,
      lastLatencyMs: latencyMs,
      lastMessage: message,
    });
    return {
      connected: false,
      mode: 'local_fallback',
      url,
      latencyMs,
      errorCategory: category,
      httpStatus: null,
      message,
      checkedAt,
      collectionCounts: { ...EMPTY_D4_COLLECTION_COUNTS },
      replaySummary: null,
    };
  }
}

export async function pingExposeD4Collection(
  collection: keyof Omit<typeof EXPOSE_PB_COLLECTIONS.D4, 'prefix'>
): Promise<{
  ok: boolean;
  status?: number;
  errorCategory: PocketBaseErrorCategory;
  mode: 'pocketbase' | 'local_fallback';
}> {
  const cfg = loadPocketBaseConfig();
  const colName = EXPOSE_PB_COLLECTIONS.D4[collection];
  try {
    assertExposeCollectionAllowed('d4', colName);
  } catch {
    return { ok: false, errorCategory: 'forbidden', mode: 'local_fallback' };
  }
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), PB_REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(`${cfg.baseUrl}/api/collections/${colName}/records?perPage=1`, {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    window.clearTimeout(timer);
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        errorCategory: classifyHttpStatus(res.status),
        mode: 'local_fallback',
      };
    }
    recordPocketBaseRead(1);
    return { ok: true, status: res.status, errorCategory: 'none', mode: 'pocketbase' };
  } catch (err) {
    window.clearTimeout(timer);
    const isAbort =
      (err instanceof DOMException && err.name === 'AbortError') ||
      (err instanceof Error && err.name === 'AbortError');
    return {
      ok: false,
      errorCategory: isAbort ? 'timeout' : 'network',
      mode: 'local_fallback',
    };
  }
}
