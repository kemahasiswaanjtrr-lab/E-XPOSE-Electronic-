import {
  D3CampusLocation,
  D3_LOCATION_MODULES,
  D3UserRole,
} from './programIsolation';

export interface D3BaseUserRecord {
  id: string;
  name: string;
  location: D3CampusLocation;
  password?: string;
  createdAt: string;
}

export interface D3AdminUser extends D3BaseUserRecord {
  role: 'admin';
  username: string;
}

export interface D3PengujiUser extends D3BaseUserRecord {
  role: 'penguji';
  nip: string;
  expertise: string;
}

export interface D3PembimbingUser extends D3BaseUserRecord {
  role: 'pembimbing';
  nip: string;
  expertise: string;
}

export interface D3MahasiswaUser extends D3BaseUserRecord {
  role: 'mahasiswa';
  nim: string;
  kelas: string;
  semester: string;
  academicYear: string;
  thesisTitle: string;
}

export interface D3LocationUserRegistry {
  admin: D3AdminUser[];
  penguji: D3PengujiUser[];
  pembimbing: D3PembimbingUser[];
  mahasiswa: D3MahasiswaUser[];
}

export interface D3LocationDataset {
  version: 1;
  programLevel: 'D3';
  location: D3CampusLocation;
  users: D3LocationUserRegistry;
  updatedAt: string;
}

export interface D3AuthSession {
  programLevel: 'D3';
  location: D3CampusLocation;
  role: D3UserRole;
  username: string;
  displayName: string;
  identifier: string;
}

export function createEmptyD3LocationDataset(
  location: D3CampusLocation
): D3LocationDataset {
  return {
    version: 1,
    programLevel: 'D3',
    location,
    users: {
      admin: [],
      penguji: [],
      pembimbing: [],
      mahasiswa: [],
    },
    updatedAt: new Date().toISOString(),
  };
}

export function loadD3LocationDataset(
  location: D3CampusLocation
): D3LocationDataset {
  const storageKey = D3_LOCATION_MODULES[location].storage.state;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return createEmptyD3LocationDataset(location);
    const parsed = JSON.parse(raw) as Partial<D3LocationDataset>;
    if (
      parsed.programLevel !== 'D3' ||
      parsed.location !== location ||
      !parsed.users
    ) {
      return createEmptyD3LocationDataset(location);
    }
    return {
      version: 1,
      programLevel: 'D3',
      location,
      users: {
        admin: Array.isArray(parsed.users.admin) ? parsed.users.admin : [],
        penguji: Array.isArray(parsed.users.penguji) ? parsed.users.penguji : [],
        pembimbing: Array.isArray(parsed.users.pembimbing)
          ? parsed.users.pembimbing
          : [],
        mahasiswa: Array.isArray(parsed.users.mahasiswa)
          ? parsed.users.mahasiswa
          : [],
      },
      updatedAt:
        typeof parsed.updatedAt === 'string'
          ? parsed.updatedAt
          : new Date().toISOString(),
    };
  } catch {
    return createEmptyD3LocationDataset(location);
  }
}

export function saveD3LocationDataset(
  location: D3CampusLocation,
  dataset: D3LocationDataset
): void {
  const storageKey = D3_LOCATION_MODULES[location].storage.state;
  const scopedPayload: D3LocationDataset = {
    version: 1,
    programLevel: 'D3',
    location,
    users: {
      admin: dataset.users.admin.map((u) => ({ ...u, location, role: 'admin' })),
      penguji: dataset.users.penguji.map((u) => ({
        ...u,
        location,
        role: 'penguji',
      })),
      pembimbing: dataset.users.pembimbing.map((u) => ({
        ...u,
        location,
        role: 'pembimbing',
      })),
      mahasiswa: dataset.users.mahasiswa.map((u) => ({
        ...u,
        location,
        role: 'mahasiswa',
      })),
    },
    updatedAt: new Date().toISOString(),
  };

  try {
    window.localStorage.setItem(storageKey, JSON.stringify(scopedPayload));
  } catch {
    // Abaikan jika penyimpanan peramban tidak tersedia
  }
}

export function clearD3LocationDataset(location: D3CampusLocation): void {
  const { storage } = D3_LOCATION_MODULES[location];
  try {
    window.localStorage.removeItem(storage.state);
    window.localStorage.removeItem(storage.auth);
    window.localStorage.removeItem(storage.signatures);
    window.localStorage.removeItem(storage.timers);
    window.localStorage.removeItem(storage.queue);
  } catch {
    // Abaikan jika penyimpanan peramban tidak tersedia
  }
}
