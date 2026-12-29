export type ProgramLevel = 'D3' | 'D4';

export type D3CampusLocation = 'semarang' | 'purwokerto';

export type D3UserRole = 'admin' | 'penguji' | 'pembimbing' | 'mahasiswa';

export type ExposeNamespaceKey = 'd4' | 'd3_semarang' | 'd3_purwokerto';

export const D4_CAMPUS_BACKGROUND_PATH = '/assets/aistudio/image_3baf3dbc.png';

/**
 * Root path logis penyimpanan berkas E-XPOSE di server on-premise.
 * Seluruh subdirektori wajib berada di dalam root ini dan dipisahkan per jenjang/lokasi.
 */
export const EXPOSE_STORAGE_BASE_ROOT = '/home/expose/storage';

export interface ProgramStorageKeys {
  state: string;
  auth: string;
  signatures: string;
  timers: string;
  syncChannel: string;
  queue: string;
  logicalRoot: string;
  pbPrefix: 'expose_d4_' | 'expose_d3_';
  namespace: ExposeNamespaceKey | 'd3_shared';
}

export interface ProgramModuleMeta {
  level: ProgramLevel;
  label: string;
  shortLabel: string;
  isImplemented: boolean;
  storage: ProgramStorageKeys;
}

export interface D3LocationModuleMeta {
  location: D3CampusLocation;
  label: string;
  fullLabel: string;
  campusTitle: string;
  isImplemented: boolean;
  supportedRoles: readonly D3UserRole[];
  storage: ProgramStorageKeys;
}

/**
 * Isolasi konfigurasi, namespace penyimpanan, dan status modul per jenjang (D3 vs D4)
 * agar pengembangan modul Amd. Kes (D III) terpisah tegas dari data dan alur S.Tr.Rad (D IV).
 */
export const PROGRAM_MODULES: Record<ProgramLevel, ProgramModuleMeta> = {
  D4: {
    level: 'D4',
    label: 'S.Tr.Rad (D IV)',
    shortLabel: 'D IV',
    isImplemented: true,
    storage: {
      state: 'ekspose_ta_jtrr_state_v8',
      auth: 'ekspose_ta_jtrr_auth_v2',
      signatures: 'ekspose_ta_user_signatures_v2',
      timers: 'ekspose_ta_timers_v3',
      syncChannel: 'ekspose_ta_sync_v2',
      queue: 'expose_pb_queue_d4_v1',
      logicalRoot: `${EXPOSE_STORAGE_BASE_ROOT}/d4`,
      pbPrefix: 'expose_d4_',
      namespace: 'd4',
    },
  },
  D3: {
    level: 'D3',
    label: 'Amd. Kes(Rad) (D III)',
    shortLabel: 'D III',
    isImplemented: false,
    storage: {
      state: 'ekspose_ta_d3_state_v1',
      auth: 'ekspose_ta_d3_auth_v1',
      signatures: 'ekspose_ta_d3_signatures_v1',
      timers: 'ekspose_ta_d3_timers_v1',
      syncChannel: 'ekspose_ta_d3_sync_v1',
      queue: 'expose_pb_queue_d3_v1',
      logicalRoot: `${EXPOSE_STORAGE_BASE_ROOT}/d3`,
      pbPrefix: 'expose_d3_',
      namespace: 'd3_shared',
    },
  },
};

/**
 * Isolasi modul dan namespace penyimpanan khusus D III berdasarkan lokasi kampus
 * (Semarang vs Purwokerto) agar data antar lokasi maupun dengan D IV tidak saling tercampur.
 */
export const D3_LOCATION_MODULES: Record<D3CampusLocation, D3LocationModuleMeta> = {
  semarang: {
    location: 'semarang',
    label: 'Semarang',
    fullLabel: 'Amd. Kes(Rad) (D III) — Semarang',
    campusTitle: 'Kampus Semarang · Jurusan Teknik Radiodiagnostik dan Radioterapi',
    isImplemented: false,
    supportedRoles: ['admin', 'penguji', 'pembimbing', 'mahasiswa'],
    storage: {
      state: 'ekspose_ta_d3_semarang_state_v1',
      auth: 'ekspose_ta_d3_semarang_auth_v1',
      signatures: 'ekspose_ta_d3_semarang_signatures_v1',
      timers: 'ekspose_ta_d3_semarang_timers_v1',
      syncChannel: 'ekspose_ta_d3_semarang_sync_v1',
      queue: 'expose_pb_queue_d3_semarang_v1',
      logicalRoot: `${EXPOSE_STORAGE_BASE_ROOT}/d3_semarang`,
      pbPrefix: 'expose_d3_',
      namespace: 'd3_semarang',
    },
  },
  purwokerto: {
    location: 'purwokerto',
    label: 'Purwokerto',
    fullLabel: 'Amd. Kes(Rad) (D III) — Purwokerto',
    campusTitle: 'Kampus Purwokerto · Jurusan Teknik Radiodiagnostik dan Radioterapi',
    isImplemented: false,
    supportedRoles: ['admin', 'penguji', 'pembimbing', 'mahasiswa'],
    storage: {
      state: 'ekspose_ta_d3_purwokerto_state_v1',
      auth: 'ekspose_ta_d3_purwokerto_auth_v1',
      signatures: 'ekspose_ta_d3_purwokerto_signatures_v1',
      timers: 'ekspose_ta_d3_purwokerto_timers_v1',
      syncChannel: 'ekspose_ta_d3_purwokerto_sync_v1',
      queue: 'expose_pb_queue_d3_purwokerto_v1',
      logicalRoot: `${EXPOSE_STORAGE_BASE_ROOT}/d3_purwokerto`,
      pbPrefix: 'expose_d3_',
      namespace: 'd3_purwokerto',
    },
  },
};

export const EXPOSE_NAMESPACE_PATHS: Record<
  ExposeNamespaceKey,
  {
    namespace: ExposeNamespaceKey;
    label: string;
    logicalRoot: string;
    pbPrefix: 'expose_d4_' | 'expose_d3_';
    queueKey: string;
    location?: 'Semarang' | 'Purwokerto';
  }
> = {
  d4: {
    namespace: 'd4',
    label: 'S.Tr.Rad (D IV)',
    logicalRoot: PROGRAM_MODULES.D4.storage.logicalRoot,
    pbPrefix: 'expose_d4_',
    queueKey: PROGRAM_MODULES.D4.storage.queue,
  },
  d3_semarang: {
    namespace: 'd3_semarang',
    label: 'Amd. Kes(Rad) (D III) — Semarang',
    logicalRoot: D3_LOCATION_MODULES.semarang.storage.logicalRoot,
    pbPrefix: 'expose_d3_',
    queueKey: D3_LOCATION_MODULES.semarang.storage.queue,
    location: 'Semarang',
  },
  d3_purwokerto: {
    namespace: 'd3_purwokerto',
    label: 'Amd. Kes(Rad) (D III) — Purwokerto',
    logicalRoot: D3_LOCATION_MODULES.purwokerto.storage.logicalRoot,
    pbPrefix: 'expose_d3_',
    queueKey: D3_LOCATION_MODULES.purwokerto.storage.queue,
    location: 'Purwokerto',
  },
};

/**
 * Mengonstruksi path logis penyimpanan yang terkunci di dalam folder namespace masing-masing
 * dan menolak karakter traversal (`..`) agar file tidak pernah keluar dari /home/expose/storage/<ns>.
 */
export function resolveScopedStoragePath(
  namespace: ExposeNamespaceKey,
  category: 'signatures' | 'photos' | 'documents' | 'backups' | 'schedules',
  fileOrEntityId: string
): string {
  const baseRoot = EXPOSE_NAMESPACE_PATHS[namespace].logicalRoot;
  const safeId = String(fileOrEntityId || 'record')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 96);
  const candidate = `${baseRoot}/${category}/${safeId || 'record'}`;
  if (!candidate.startsWith(`${baseRoot}/`)) {
    throw new Error('Path penyimpanan ditolak karena keluar dari batas namespace.');
  }
  return candidate;
}


