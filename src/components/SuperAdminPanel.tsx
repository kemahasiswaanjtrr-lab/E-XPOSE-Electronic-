import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CalendarCheck2,
  CheckCircle2,
  Eye,
  EyeOff,
  FileCheck2,
  HardDrive,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Server,
  ShieldCheck,
  ToggleLeft,
  ToggleRight,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useExam } from '../context/ExamContext';
import {
  DEFAULT_ACADEMIC_YEAR,
  SPECIAL_PRODI,
} from '../data/initialData';
import {
  D3CampusLocation,
  EXPOSE_NAMESPACE_PATHS,
} from '../data/programIsolation';
import {
  D3LocationDataset,
  loadD3LocationDataset,
  saveD3LocationDataset,
} from '../data/d3LocationStore';
import {
  ManagedAdminAccount,
  SuperAdminConfig,
  SuperAdminSession,
  loadSuperAdminConfig,
  loadSuperAdminSession,
  matchManagedAdminCredential,
  saveSuperAdminConfig,
  saveSuperAdminSession,
} from '../data/superAdminStore';
import { isBeritaAcaraReady } from '../utils/pdfUtils';
import { getExamRealtimePhase } from '../utils/scheduleUtils';
import {
  EXPOSE_PB_COLLECTIONS,
  PocketBaseConfig,
  PocketBaseConnectionState,
  PocketBaseDailyMetrics,
  checkPocketBaseHealth,
  loadExposeQueue,
  loadPocketBaseConfig,
  loadPocketBaseMetrics,
  normalizeAndValidateBaseUrl,
  recordPocketBaseRead,
  replayExposeQueue,
  savePocketBaseConfig,
} from '../services/pocketbaseService';

type AccountRoleTab = 'admin' | 'panitera' | 'penguji' | 'pembimbing' | 'mahasiswa';
type ScopeFilter = 'all' | 'D4' | 'D3-semarang' | 'D3-purwokerto';

interface SuperAdminPanelProps {
  onBack: () => void;
}

interface UnifiedAccountRow {
  uid: string;
  source: 'super-admin' | 'D4' | 'D3-semarang' | 'D3-purwokerto';
  roleTab: AccountRoleTab;
  rawId: string;
  name: string;
  identifier: string;
  subLabel: string;
  scopeLabel: string;
  isActive: boolean;
  isProtected?: boolean;
  hasCustomSecret: boolean;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function SuperAdminPanel({ onBack }: SuperAdminPanelProps) {
  const {
    exams,
    lecturers,
    paniteras,
    examTimers,
    autoSyncEnabled,
    setAutoSyncEnabled,
    lastSyncedAt,
    lastSyncLatencyMs,
    storageBytesUsed,
    syncD4Now,
    reloadD4FromStorage,
    resetD4ToEmpty,
    addStudentAccount,
    deleteStudentAccount,
    addLecturerAccount,
    deleteLecturerAccount,
    addPaniteraAccount,
    deletePaniteraAccount,
    updateAccountPassword,
    toggleAccountActive,
    enterAdminWorkspace,
    showToast,
  } = useExam();

  const [config, setConfig] = useState<SuperAdminConfig>(() => loadSuperAdminConfig());
  const [session, setSession] = useState<SuperAdminSession | null>(() => loadSuperAdminSession());
  const [d3Semarang, setD3Semarang] = useState<D3LocationDataset>(() =>
    loadD3LocationDataset('semarang')
  );
  const [d3Purwokerto, setD3Purwokerto] = useState<D3LocationDataset>(() =>
    loadD3LocationDataset('purwokerto')
  );

  // PocketBase shared-server config (/pb or port 8090 alongside OSCE)
  const [pbConfig, setPbConfig] = useState<PocketBaseConfig>(() => loadPocketBaseConfig());
  const [pbMetrics, setPbMetrics] = useState<PocketBaseDailyMetrics>(() => loadPocketBaseMetrics());
  const [pbUrlInput, setPbUrlInput] = useState<string>(() => loadPocketBaseConfig().baseUrl);
  const [pbChecking, setPbChecking] = useState(false);
  const [pbConnState, setPbConnState] = useState<PocketBaseConnectionState>(() => {
    const initial = loadPocketBaseConfig();
    if (initial.lastStatus === 'connected') return 'connected';
    if (initial.lastStatus === 'local_fallback') return 'disconnected';
    return 'unchecked';
  });

  const handleTestPocketBase = useCallback(
    async (overrideUrl?: string, silent = false) => {
      if (pbChecking) return;
      const targetUrl = (overrideUrl ?? pbUrlInput).trim() || pbConfig.baseUrl;
      setPbChecking(true);
      setPbConnState('checking');
      try {
        const result = await checkPocketBaseHealth(targetUrl);
        setPbConfig(loadPocketBaseConfig());
        setPbMetrics(loadPocketBaseMetrics());
        setPbConnState(result.connected ? 'connected' : 'disconnected');
        if (!silent) {
          showToast(
            result.connected
              ? `PocketBase Terhubung (${result.latencyMs} ms)`
              : 'Koneksi Terputus · Mode Lokal Aktif',
            result.message,
            result.connected ? 'success' : 'warning'
          );
        }
      } catch {
        setPbConnState('disconnected');
      } finally {
        setPbChecking(false);
      }
    },
    [pbChecking, pbUrlInput, pbConfig.baseUrl, showToast]
  );

  // Jalankan pengecekan awal secara aman saat Super Admin aktif
  useEffect(() => {
    if (!session) return;
    if (pbConfig.autoConnect && pbConnState === 'unchecked') {
      void handleTestPocketBase(pbConfig.baseUrl, true);
    }
  }, [session, pbConfig.autoConnect, pbConfig.baseUrl, pbConnState, handleTestPocketBase]);

  const handleSavePocketBaseUrl = (presetUrl?: string) => {
    const nextUrl = presetUrl ?? pbUrlInput;
    const validated = normalizeAndValidateBaseUrl(nextUrl);
    if (!validated.ok) {
      showToast(
        'URL PocketBase Ditolak',
        validated.error || 'Gunakan path /pb atau URL http://localhost:8090 yang valid.',
        'warning'
      );
      return;
    }
    const saved = savePocketBaseConfig({ baseUrl: validated.url });
    setPbConfig(saved);
    setPbUrlInput(saved.baseUrl);
    showToast(
      'Endpoint PocketBase Disimpan',
      `Konfigurasi mengarah ke ${saved.baseUrl} (namespace expose_d4_* & expose_d3_* terkunci).`
    );
    if (presetUrl) {
      void handleTestPocketBase(saved.baseUrl, false);
    }
  };

  const pendingD4QueueCount = loadExposeQueue('d4').length;
  const statusErrorLabel =
    pbConnState === 'connected'
      ? 'Terhubung'
      : pbConnState === 'checking'
        ? 'Mencoba Konek'
        : pbConfig.lastErrorCategory === 'timeout'
          ? 'Terputus · Timeout'
          : pbConfig.lastErrorCategory === 'auth'
            ? 'Terputus · HTTP 401'
            : pbConfig.lastErrorCategory === 'forbidden'
              ? 'Terputus · HTTP 403'
              : pbConfig.lastErrorCategory === 'not_found'
                ? 'Terputus · HTTP 404'
                : pbConfig.lastErrorCategory === 'server'
                  ? `Terputus · HTTP ${pbConfig.lastHttpStatus ?? '5xx'}`
                  : pbConfig.lastErrorCategory === 'invalid_url'
                    ? 'URL Tidak Valid'
                    : 'Terputus';

  // Login gate states
  const [loginUser, setLoginUser] = useState('');
  const [loginSecret, setLoginSecret] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [showPinActivation, setShowPinActivation] = useState(false);
  const [pinUser, setPinUser] = useState('admin');
  const [pinCurrentPass, setPinCurrentPass] = useState('');
  const [pinNewValue, setPinNewValue] = useState('');
  const [pinConfirmValue, setPinConfirmValue] = useState('');
  const [pinMessage, setPinMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Dashboard states
  const [activeRoleTab, setActiveRoleTab] = useState<AccountRoleTab>('mahasiswa');
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [confirmResetStep, setConfirmResetStep] = useState<0 | 1 | 2>(0);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [secretEditRow, setSecretEditRow] = useState<UnifiedAccountRow | null>(null);
  const [newSecretValue, setNewSecretValue] = useState('');
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);

  // Add account form states
  const [formScope, setFormScope] = useState<Exclude<ScopeFilter, 'all'>>('D4');
  const [formName, setFormName] = useState('');
  const [formIdentifier, setFormIdentifier] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formExtra, setFormExtra] = useState(''); // Kelas / Keahlian / Unit
  const [formSecret, setFormSecret] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const refreshD3Datasets = () => {
    setD3Semarang(loadD3LocationDataset('semarang'));
    setD3Purwokerto(loadD3LocationDataset('purwokerto'));
  };

  const handleSuperAdminLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    const res = matchManagedAdminCredential(loginUser, loginSecret);
    if (!res.ok) {
      setLoginError(res.error);
      return;
    }
    const newSession: SuperAdminSession = {
      adminId: res.admin.id,
      username: res.admin.username,
      displayName: res.admin.name,
      email: res.admin.email,
      authenticatedAt: new Date().toISOString(),
    };
    saveSuperAdminSession(newSession);
    setSession(newSession);
    setConfig(loadSuperAdminConfig());
    refreshD3Datasets();
    showToast('Login Super Admin Berhasil', `Selamat datang di panel kendali, ${res.admin.name}.`);
  };

  const handleActivatePin = (e: React.FormEvent) => {
    e.preventDefault();
    setPinMessage(null);
    const check = matchManagedAdminCredential(pinUser, pinCurrentPass);
    if (!check.ok) {
      setPinMessage({ type: 'err', text: check.error });
      return;
    }
    const cleanedPin = pinNewValue.trim();
    if (!/^\d{4,8}$/.test(cleanedPin)) {
      setPinMessage({ type: 'err', text: 'PIN wajib berupa 4 hingga 8 digit angka.' });
      return;
    }
    if (cleanedPin !== pinConfirmValue.trim()) {
      setPinMessage({ type: 'err', text: 'Konfirmasi PIN tidak sama.' });
      return;
    }
    const latest = loadSuperAdminConfig();
    const updated: SuperAdminConfig = {
      ...latest,
      pinActivated: true,
      admins: latest.admins.map((a) =>
        a.id === check.admin.id ? { ...a, pin: cleanedPin } : a
      ),
      updatedAt: new Date().toISOString(),
    };
    saveSuperAdminConfig(updated);
    setConfig(updated);
    setPinMessage({
      type: 'ok',
      text: `PIN awal untuk akun ${check.admin.username} berhasil diaktifkan. Anda kini dapat masuk menggunakan Password atau PIN tersebut.`,
    });
    setLoginUser(check.admin.username);
    setLoginSecret('');
    setPinCurrentPass('');
    setPinNewValue('');
    setPinConfirmValue('');
  };

  const handleSuperAdminLogout = () => {
    saveSuperAdminSession(null);
    setSession(null);
    setLoginSecret('');
    setConfirmResetStep(0);
  };

  const stats = useMemo(() => {
    const nowMs = Date.now();
    const d4Students = exams.length;
    const d4Reg = exams.filter((e) => e.student.kelas === 'REG').length;
    const d4RplJt = exams.filter((e) => e.student.kelas === 'RPL JT').length;
    const d4RplStikes = exams.filter((e) => e.student.kelas === 'RPL Stikes 17').length;
    const d4Lecturers = lecturers.length;
    const d4Paniteras = paniteras.length;
    const d4Scheduled = exams.filter((e) => e.schedule.isScheduled).length;
    const d4Ongoing = exams.filter(
      (e) => getExamRealtimePhase(e, examTimers[e.id], nowMs) === 'ongoing'
    ).length;
    const d4ProposalCount = exams.filter((e) => e.examType === 'Proposal').length;
    const d4SkripsiCount = exams.filter((e) => e.examType === 'Skripsi').length;
    const d4BeritaAcaraReady = exams.filter(
      (e) => isBeritaAcaraReady(e) || Boolean(e.schedule.beritaAcaraNumber)
    ).length;
    const d4ActiveAccounts =
      exams.filter((e) => e.student.isActive !== false).length +
      lecturers.filter((l) => l.isActive !== false).length +
      paniteras.filter((p) => p.isActive !== false).length;

    const d3SmgCount = {
      admin: d3Semarang.users.admin.length,
      penguji: d3Semarang.users.penguji.length,
      pembimbing: d3Semarang.users.pembimbing.length,
      mahasiswa: d3Semarang.users.mahasiswa.length,
    };
    const d3PwtCount = {
      admin: d3Purwokerto.users.admin.length,
      penguji: d3Purwokerto.users.penguji.length,
      pembimbing: d3Purwokerto.users.pembimbing.length,
      mahasiswa: d3Purwokerto.users.mahasiswa.length,
    };
    const d3TotalStudents = d3SmgCount.mahasiswa + d3PwtCount.mahasiswa;
    const d3TotalDosen =
      d3SmgCount.penguji +
      d3SmgCount.pembimbing +
      d3PwtCount.penguji +
      d3PwtCount.pembimbing;
    const d3TotalAdmins = d3SmgCount.admin + d3PwtCount.admin;
    const superActiveAdmins = config.admins.filter((a) => a.isActive).length;

    return {
      totalActiveAccounts: d4ActiveAccounts + d3TotalStudents + d3TotalDosen + d3TotalAdmins + superActiveAdmins,
      superActiveAdmins,
      d4Students,
      d4Reg,
      d4RplJt,
      d4RplStikes,
      d4Lecturers,
      d4Paniteras,
      d4Scheduled,
      d4Ongoing,
      d4ProposalCount,
      d4SkripsiCount,
      d4BeritaAcaraReady,
      d3TotalStudents,
      d3TotalDosen,
      d3TotalAdmins,
      d3SmgTotal: d3SmgCount.admin + d3SmgCount.penguji + d3SmgCount.pembimbing + d3SmgCount.mahasiswa,
      d3PwtTotal: d3PwtCount.admin + d3PwtCount.penguji + d3PwtCount.pembimbing + d3PwtCount.mahasiswa,
    };
  }, [exams, lecturers, paniteras, examTimers, d3Semarang, d3Purwokerto, config.admins]);

  const unifiedRows = useMemo<UnifiedAccountRow[]>(() => {
    const rows: UnifiedAccountRow[] = [];

    if (activeRoleTab === 'admin') {
      config.admins.forEach((a) => {
        rows.push({
          uid: `sa-${a.id}`,
          source: 'super-admin',
          roleTab: 'admin',
          rawId: a.id,
          name: a.name,
          identifier: `${a.username} · ${a.email}`,
          subLabel: `NIP. ${a.nip}`,
          scopeLabel:
            a.scope === 'all'
              ? 'Semua Jenjang'
              : a.scope === 'D4'
                ? 'D IV'
                : a.scope === 'D3-semarang'
                  ? 'D III Semarang'
                  : 'D III Purwokerto',
          isActive: a.isActive,
          isProtected: Boolean(a.isPrimary),
          hasCustomSecret: Boolean(a.pin || (a.password && a.password !== '1234')),
        });
      });
      d3Semarang.users.admin.forEach((u) => {
        rows.push({
          uid: `d3s-adm-${u.id}`,
          source: 'D3-semarang',
          roleTab: 'admin',
          rawId: u.id,
          name: u.name,
          identifier: u.username,
          subLabel: 'Admin Kampus Semarang',
          scopeLabel: 'D III Semarang',
          isActive: true,
          hasCustomSecret: Boolean(u.password),
        });
      });
      d3Purwokerto.users.admin.forEach((u) => {
        rows.push({
          uid: `d3p-adm-${u.id}`,
          source: 'D3-purwokerto',
          roleTab: 'admin',
          rawId: u.id,
          name: u.name,
          identifier: u.username,
          subLabel: 'Admin Kampus Purwokerto',
          scopeLabel: 'D III Purwokerto',
          isActive: true,
          hasCustomSecret: Boolean(u.password),
        });
      });
    } else if (activeRoleTab === 'panitera') {
      paniteras.forEach((p) => {
        rows.push({
          uid: `d4-pan-${p.id}`,
          source: 'D4',
          roleTab: 'panitera',
          rawId: p.id,
          name: p.name,
          identifier: p.nip,
          subLabel: p.unit,
          scopeLabel: 'D IV (S.Tr.Rad)',
          isActive: p.isActive !== false,
          hasCustomSecret: Boolean(p.password),
        });
      });
    } else if (activeRoleTab === 'penguji') {
      lecturers
        .filter((l) => l.roleCapability.includes('penguji'))
        .forEach((l) => {
          rows.push({
            uid: `d4-peng-${l.id}`,
            source: 'D4',
            roleTab: 'penguji',
            rawId: l.id,
            name: l.name,
            identifier: l.nip,
            subLabel: l.expertise,
            scopeLabel: 'D IV (S.Tr.Rad)',
            isActive: l.isActive !== false,
            hasCustomSecret: Boolean(l.password),
          });
        });
      d3Semarang.users.penguji.forEach((u) => {
        rows.push({
          uid: `d3s-peng-${u.id}`,
          source: 'D3-semarang',
          roleTab: 'penguji',
          rawId: u.id,
          name: u.name,
          identifier: u.nip,
          subLabel: u.expertise || 'Penguji D III',
          scopeLabel: 'D III Semarang',
          isActive: true,
          hasCustomSecret: Boolean(u.password),
        });
      });
      d3Purwokerto.users.penguji.forEach((u) => {
        rows.push({
          uid: `d3p-peng-${u.id}`,
          source: 'D3-purwokerto',
          roleTab: 'penguji',
          rawId: u.id,
          name: u.name,
          identifier: u.nip,
          subLabel: u.expertise || 'Penguji D III',
          scopeLabel: 'D III Purwokerto',
          isActive: true,
          hasCustomSecret: Boolean(u.password),
        });
      });
    } else if (activeRoleTab === 'pembimbing') {
      lecturers
        .filter((l) => l.roleCapability.includes('pembimbing'))
        .forEach((l) => {
          rows.push({
            uid: `d4-pem-${l.id}`,
            source: 'D4',
            roleTab: 'pembimbing',
            rawId: l.id,
            name: l.name,
            identifier: l.nip,
            subLabel: l.expertise,
            scopeLabel: 'D IV (S.Tr.Rad)',
            isActive: l.isActive !== false,
            hasCustomSecret: Boolean(l.password),
          });
        });
      d3Semarang.users.pembimbing.forEach((u) => {
        rows.push({
          uid: `d3s-pem-${u.id}`,
          source: 'D3-semarang',
          roleTab: 'pembimbing',
          rawId: u.id,
          name: u.name,
          identifier: u.nip,
          subLabel: u.expertise || 'Pembimbing D III',
          scopeLabel: 'D III Semarang',
          isActive: true,
          hasCustomSecret: Boolean(u.password),
        });
      });
      d3Purwokerto.users.pembimbing.forEach((u) => {
        rows.push({
          uid: `d3p-pem-${u.id}`,
          source: 'D3-purwokerto',
          roleTab: 'pembimbing',
          rawId: u.id,
          name: u.name,
          identifier: u.nip,
          subLabel: u.expertise || 'Pembimbing D III',
          scopeLabel: 'D III Purwokerto',
          isActive: true,
          hasCustomSecret: Boolean(u.password),
        });
      });
    } else {
      exams.forEach((e) => {
        rows.push({
          uid: `d4-mhs-${e.id}`,
          source: 'D4',
          roleTab: 'mahasiswa',
          rawId: e.id,
          name: e.student.name,
          identifier: e.student.nim,
          subLabel: `${e.student.kelas} · ${e.examType}`,
          scopeLabel: 'D IV (S.Tr.Rad)',
          isActive: e.student.isActive !== false,
          hasCustomSecret: Boolean(e.student.password),
        });
      });
      d3Semarang.users.mahasiswa.forEach((u) => {
        rows.push({
          uid: `d3s-mhs-${u.id}`,
          source: 'D3-semarang',
          roleTab: 'mahasiswa',
          rawId: u.id,
          name: u.name,
          identifier: u.nim,
          subLabel: u.kelas || 'D III Reguler',
          scopeLabel: 'D III Semarang',
          isActive: true,
          hasCustomSecret: Boolean(u.password),
        });
      });
      d3Purwokerto.users.mahasiswa.forEach((u) => {
        rows.push({
          uid: `d3p-mhs-${u.id}`,
          source: 'D3-purwokerto',
          roleTab: 'mahasiswa',
          rawId: u.id,
          name: u.name,
          identifier: u.nim,
          subLabel: u.kelas || 'D III Reguler',
          scopeLabel: 'D III Purwokerto',
          isActive: true,
          hasCustomSecret: Boolean(u.password),
        });
      });
    }

    const q = searchQuery.trim().toLowerCase();
    return rows.filter((r) => {
      if (scopeFilter !== 'all') {
        if (r.source === 'super-admin') {
          if (scopeFilter === 'D4' && r.scopeLabel !== 'Semua Jenjang' && r.scopeLabel !== 'D IV') {
            return false;
          }
          if (scopeFilter === 'D3-semarang' && r.scopeLabel !== 'Semua Jenjang' && r.scopeLabel !== 'D III Semarang') {
            return false;
          }
          if (scopeFilter === 'D3-purwokerto' && r.scopeLabel !== 'Semua Jenjang' && r.scopeLabel !== 'D III Purwokerto') {
            return false;
          }
        } else if (r.source !== scopeFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.identifier.toLowerCase().includes(q) ||
        r.subLabel.toLowerCase().includes(q) ||
        r.scopeLabel.toLowerCase().includes(q)
      );
    });
  }, [activeRoleTab, scopeFilter, searchQuery, config.admins, exams, lecturers, paniteras, d3Semarang, d3Purwokerto]);

  const handleAddAccount = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const name = formName.trim();
    const identifier = formIdentifier.trim();
    const secret = formSecret.trim() || '1234';
    if (!name || !identifier) {
      setFormError('Nama lengkap dan Username/NIM/NIP wajib diisi.');
      return;
    }

    if (activeRoleTab === 'admin') {
      if (formScope === 'D3-semarang' || formScope === 'D3-purwokerto') {
        const loc: D3CampusLocation = formScope === 'D3-semarang' ? 'semarang' : 'purwokerto';
        const ds = loadD3LocationDataset(loc);
        ds.users.admin.push({
          id: `adm-${Date.now()}`,
          role: 'admin',
          location: loc,
          username: identifier,
          name,
          password: secret,
          createdAt: new Date().toISOString(),
        });
        saveD3LocationDataset(loc, ds);
        refreshD3Datasets();
        showToast('Admin D III Ditambahkan', `${name} terdaftar pada Kampus ${loc}.`);
      } else {
        const nextAdmin: ManagedAdminAccount = {
          id: `adm-${Date.now()}`,
          username: identifier,
          email: formEmail.trim() || `${identifier.toLowerCase()}@poltekkes-smg.ac.id`,
          name,
          nip: formExtra.trim() || identifier,
          scope: formScope === 'D4' ? 'D4' : 'all',
          password: secret,
          isActive: true,
          createdAt: new Date().toISOString(),
        };
        const updated: SuperAdminConfig = {
          ...config,
          admins: [...config.admins, nextAdmin],
          updatedAt: new Date().toISOString(),
        };
        saveSuperAdminConfig(updated);
        setConfig(updated);
        showToast('Akun Admin Ditambahkan', `${name} (${identifier}) dapat masuk ke panel Admin.`);
      }
    } else if (activeRoleTab === 'panitera') {
      addPaniteraAccount({
        name,
        nip: identifier,
        unit: formExtra.trim() || 'Panitera Akademik JTRR · Teknologi Radiologi Pencitraan',
        password: secret,
        isActive: true,
      });
    } else if (activeRoleTab === 'penguji' || activeRoleTab === 'pembimbing') {
      if (formScope === 'D4') {
        addLecturerAccount({
          name,
          nip: identifier,
          expertise: formExtra.trim() || 'Radiodiagnostik & Pencitraan Medis',
          roleCapability: ['penguji', 'pembimbing'],
          password: secret,
          isActive: true,
        });
      } else {
        const loc: D3CampusLocation = formScope === 'D3-semarang' ? 'semarang' : 'purwokerto';
        const ds = loadD3LocationDataset(loc);
        if (activeRoleTab === 'penguji') {
          ds.users.penguji.push({
            id: `peng-${Date.now()}`,
            role: 'penguji',
            location: loc,
            name,
            nip: identifier,
            expertise: formExtra.trim() || 'Radiologi D III',
            password: secret,
            createdAt: new Date().toISOString(),
          });
        } else {
          ds.users.pembimbing.push({
            id: `pem-${Date.now()}`,
            role: 'pembimbing',
            location: loc,
            name,
            nip: identifier,
            expertise: formExtra.trim() || 'Radiologi D III',
            password: secret,
            createdAt: new Date().toISOString(),
          });
        }
        saveD3LocationDataset(loc, ds);
        refreshD3Datasets();
        showToast('Dosen D III Ditambahkan', `${name} terdaftar terpisah pada D III ${loc}.`);
      }
    } else {
      if (formScope === 'D4') {
        addStudentAccount({
          name,
          nim: identifier,
          prodi: SPECIAL_PRODI,
          kelas: formExtra.trim() || 'REG',
          semester: 'Semester VII',
          academicYear: DEFAULT_ACADEMIC_YEAR,
          password: secret,
        });
      } else {
        const loc: D3CampusLocation = formScope === 'D3-semarang' ? 'semarang' : 'purwokerto';
        const ds = loadD3LocationDataset(loc);
        ds.users.mahasiswa.push({
          id: `mhs-${Date.now()}`,
          role: 'mahasiswa',
          location: loc,
          name,
          nim: identifier,
          kelas: formExtra.trim() || 'REG',
          semester: 'Semester VI',
          academicYear: DEFAULT_ACADEMIC_YEAR,
          thesisTitle: 'Belum mengisi judul KTI',
          password: secret,
          createdAt: new Date().toISOString(),
        });
        saveD3LocationDataset(loc, ds);
        refreshD3Datasets();
        showToast('Mahasiswa D III Ditambahkan', `${name} terdaftar terpisah pada D III ${loc}.`);
      }
    }

    setFormName('');
    setFormIdentifier('');
    setFormEmail('');
    setFormExtra('');
    setFormSecret('');
    setShowAddForm(false);
  };

  const handleToggleActive = (row: UnifiedAccountRow) => {
    if (row.source === 'super-admin') {
      if (row.isProtected) {
        showToast('Dilindungi', 'Akun Admin utama tidak dapat dinonaktifkan.', 'warning');
        return;
      }
      const updated: SuperAdminConfig = {
        ...config,
        admins: config.admins.map((a) =>
          a.id === row.rawId ? { ...a, isActive: !a.isActive } : a
        ),
        updatedAt: new Date().toISOString(),
      };
      saveSuperAdminConfig(updated);
      setConfig(updated);
      showToast('Status Admin Diperbarui', `Akun ${row.name} kini ${!row.isActive ? 'aktif' : 'nonaktif'}.`, 'info');
      return;
    }
    if (row.source === 'D4') {
      const targetType =
        row.roleTab === 'mahasiswa'
          ? 'mahasiswa'
          : row.roleTab === 'panitera'
            ? 'panitera'
            : 'dosen';
      toggleAccountActive(targetType, row.rawId);
    }
  };

  const handleSaveSecret = (resetToDefault = false) => {
    if (!secretEditRow) return;
    const secret = resetToDefault ? '1234' : newSecretValue.trim();
    if (!secret) return;

    if (secretEditRow.source === 'super-admin') {
      const updated: SuperAdminConfig = {
        ...config,
        admins: config.admins.map((a) =>
          a.id === secretEditRow.rawId
            ? {
                ...a,
                password: secret,
                ...(resetToDefault ? { pin: '' } : /^\d{4,8}$/.test(secret) ? { pin: secret } : {}),
              }
            : a
        ),
        updatedAt: new Date().toISOString(),
      };
      saveSuperAdminConfig(updated);
      setConfig(updated);
      showToast(
        resetToDefault ? 'Akses Admin Direset' : 'Sandi/PIN Admin Diperbarui',
        `Kredensial ${secretEditRow.name} telah diperbarui.`
      );
    } else if (secretEditRow.source === 'D4') {
      const targetType =
        secretEditRow.roleTab === 'mahasiswa'
          ? 'mahasiswa'
          : secretEditRow.roleTab === 'panitera'
            ? 'panitera'
            : 'dosen';
      updateAccountPassword(targetType, secretEditRow.rawId, secret);
    } else {
      const loc: D3CampusLocation =
        secretEditRow.source === 'D3-semarang' ? 'semarang' : 'purwokerto';
      const ds = loadD3LocationDataset(loc);
      if (secretEditRow.roleTab === 'admin') {
        ds.users.admin = ds.users.admin.map((u) =>
          u.id === secretEditRow.rawId ? { ...u, password: secret } : u
        );
      } else if (secretEditRow.roleTab === 'penguji') {
        ds.users.penguji = ds.users.penguji.map((u) =>
          u.id === secretEditRow.rawId ? { ...u, password: secret } : u
        );
      } else if (secretEditRow.roleTab === 'pembimbing') {
        ds.users.pembimbing = ds.users.pembimbing.map((u) =>
          u.id === secretEditRow.rawId ? { ...u, password: secret } : u
        );
      } else if (secretEditRow.roleTab === 'mahasiswa') {
        ds.users.mahasiswa = ds.users.mahasiswa.map((u) =>
          u.id === secretEditRow.rawId ? { ...u, password: secret } : u
        );
      }
      saveD3LocationDataset(loc, ds);
      refreshD3Datasets();
      showToast('Akses D III Diperbarui', `Kata sandi ${secretEditRow.name} telah diperbarui.`);
    }
    setSecretEditRow(null);
    setNewSecretValue('');
  };

  const handleDeleteRow = (row: UnifiedAccountRow) => {
    if (row.isProtected) return;
    if (row.source === 'super-admin') {
      const updated: SuperAdminConfig = {
        ...config,
        admins: config.admins.filter((a) => a.id !== row.rawId),
        updatedAt: new Date().toISOString(),
      };
      saveSuperAdminConfig(updated);
      setConfig(updated);
      showToast('Akun Admin Dihapus', `${row.name} telah dihapus.`, 'info');
    } else if (row.source === 'D4') {
      if (row.roleTab === 'mahasiswa') {
        deleteStudentAccount(row.rawId);
      } else if (row.roleTab === 'panitera') {
        deletePaniteraAccount(row.rawId);
      } else {
        deleteLecturerAccount(row.rawId);
      }
    } else {
      const loc: D3CampusLocation = row.source === 'D3-semarang' ? 'semarang' : 'purwokerto';
      const ds = loadD3LocationDataset(loc);
      if (row.roleTab === 'admin') {
        ds.users.admin = ds.users.admin.filter((u) => u.id !== row.rawId);
      } else if (row.roleTab === 'penguji') {
        ds.users.penguji = ds.users.penguji.filter((u) => u.id !== row.rawId);
      } else if (row.roleTab === 'pembimbing') {
        ds.users.pembimbing = ds.users.pembimbing.filter((u) => u.id !== row.rawId);
      } else if (row.roleTab === 'mahasiswa') {
        ds.users.mahasiswa = ds.users.mahasiswa.filter((u) => u.id !== row.rawId);
      }
      saveD3LocationDataset(loc, ds);
      refreshD3Datasets();
      showToast('Akun D III Dihapus', `${row.name} dihapus dari D III ${loc}.`, 'info');
    }
    setConfirmDeleteUid(null);
  };

  // --- GATE LOGIN SUPER ADMIN ---
  if (!session) {
    return (
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
        <div className="max-w-lg w-full bg-white/95 backdrop-blur-[2px] border border-sky-200/80 rounded-2xl overflow-hidden shadow-sm">
          <div className="nusantara-border-ribbon w-full" aria-hidden="true" />
          <div className="p-6 sm:p-8 space-y-6">
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-[#0C354D] text-white flex items-center justify-center shrink-0">
                <ShieldCheck className="w-6 h-6 text-emerald-300" />
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-[#0F172A]">
                  Login Super Admin
                </h2>
                <p className="text-sm text-slate-600 mt-0.5">
                  Gerbang pemantauan penyimpanan, statistik real-time, dan manajemen akun E-XPOSE.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kembali</span>
            </button>
          </div>

          <div className="flex gap-1.5 bg-slate-100 p-1 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setShowPinActivation(false);
                setPinMessage(null);
              }}
              className={`flex-1 py-2 rounded-md text-sm font-bold cursor-pointer transition-colors ${
                !showPinActivation
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-slate-600 hover:text-[#0F172A]'
              }`}
            >
              Masuk Super Admin
            </button>
            <button
              type="button"
              onClick={() => {
                setShowPinActivation(true);
                setLoginError(null);
              }}
              className={`flex-1 py-2 rounded-md text-sm font-bold cursor-pointer transition-colors ${
                showPinActivation
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-slate-600 hover:text-[#0F172A]'
              }`}
            >
              Aktivasi PIN Awal
            </button>
          </div>

          {!showPinActivation ? (
            <form onSubmit={handleSuperAdminLogin} className="space-y-4">
              {loginError && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 text-sm font-semibold">
                  {loginError}
                </div>
              )}

              <div>
                <label
                  htmlFor="sa-username"
                  className="block text-sm font-bold text-[#0F172A] mb-1.5"
                >
                  Username / Email Admin
                </label>
                <input
                  id="sa-username"
                  type="text"
                  required
                  value={loginUser}
                  onChange={(e) => setLoginUser(e.target.value)}
                  placeholder="Contoh: admin atau admin.jtrr@poltekkes-smg.ac.id"
                  className="w-full min-h-[46px] px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                />
              </div>

              <div>
                <label
                  htmlFor="sa-secret"
                  className="block text-sm font-bold text-[#0F172A] mb-1.5"
                >
                  Password / PIN Admin
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="sa-secret"
                    type={showSecret ? 'text' : 'password'}
                    required
                    value={loginSecret}
                    onChange={(e) => setLoginSecret(e.target.value)}
                    placeholder="Masukkan Password atau PIN Admin..."
                    className="w-full min-h-[46px] pl-10 pr-11 py-2.5 bg-white border border-slate-300 rounded-lg text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecret((p) => !p)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-slate-600 hover:bg-slate-100 cursor-pointer"
                    aria-label={showSecret ? 'Sembunyikan sandi' : 'Tampilkan sandi'}
                  >
                    {showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-sm font-bold cursor-pointer transition-colors"
              >
                <ShieldCheck className="w-4 h-4 text-sky-400" />
                <span>Masuk ke Panel Super Admin</span>
              </button>

              {!config.pinActivated && (
                <p className="text-xs text-slate-600 text-center">
                  PIN Admin awal belum diaktifkan. Anda tetap dapat masuk memakai password Admin atau membuka tab{' '}
                  <button
                    type="button"
                    onClick={() => setShowPinActivation(true)}
                    className="font-bold text-[#0284C7] hover:underline cursor-pointer"
                  >
                    Aktivasi PIN Awal
                  </button>
                  .
                </p>
              )}
            </form>
          ) : (
            <form onSubmit={handleActivatePin} className="space-y-4">
              {pinMessage && (
                <div
                  className={`p-3.5 rounded-xl border text-sm font-semibold ${
                    pinMessage.type === 'ok'
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                      : 'bg-rose-50 border-rose-300 text-rose-900'
                  }`}
                >
                  {pinMessage.text}
                </div>
              )}

              <div>
                <label className="block text-sm font-bold text-[#0F172A] mb-1">
                  Username / Email Admin
                </label>
                <input
                  type="text"
                  required
                  value={pinUser}
                  onChange={(e) => setPinUser(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 bg-white border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-[#0F172A] mb-1">
                  Password Admin Saat Ini
                </label>
                <input
                  type="password"
                  required
                  value={pinCurrentPass}
                  onChange={(e) => setPinCurrentPass(e.target.value)}
                  placeholder="Verifikasi password Admin..."
                  className="w-full min-h-[44px] px-3.5 bg-white border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-bold text-[#0F172A] mb-1">
                    PIN Baru (4–8 Angka)
                  </label>
                  <input
                    type="password"
                    required
                    value={pinNewValue}
                    onChange={(e) => setPinNewValue(e.target.value)}
                    placeholder="Contoh: 246810"
                    className="w-full min-h-[44px] px-3.5 bg-white border border-slate-300 rounded-lg text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-[#0F172A] mb-1">
                    Konfirmasi PIN
                  </label>
                  <input
                    type="password"
                    required
                    value={pinConfirmValue}
                    onChange={(e) => setPinConfirmValue(e.target.value)}
                    placeholder="Ulangi PIN baru"
                    className="w-full min-h-[44px] px-3.5 bg-white border border-slate-300 rounded-lg text-sm font-mono-tabular"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-bold cursor-pointer transition-colors"
              >
                <KeyRound className="w-4 h-4" />
                <span>Simpan &amp; Aktifkan PIN Admin</span>
              </button>
            </form>
          )}
          </div>
        </div>
      </main>
    );
  }

  // --- PANEL PEMANTAUAN & MANAJEMEN SUPER ADMIN ---
  return (
    <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header Panel Super Admin */}
      <section className="bg-white/95 backdrop-blur-[2px] border border-sky-200/80 rounded-2xl overflow-hidden shadow-xs">
        <div className="nusantara-border-ribbon w-full" aria-hidden="true" />
        <div className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-[#0C354D] text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6 text-emerald-300" />
            </div>
            <div>
              <div className="text-xs font-bold text-[#0284C7] uppercase tracking-wide">
                Panel Pemantauan &amp; Manajemen E-XPOSE
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-[#0F172A]">
                Kendali Super Admin — {session.displayName}
              </h2>
              <p className="text-sm text-slate-600 mt-0.5">
                Pantau koneksi PocketBase on-premise (terpisah dari OSCE), statistik namespace D IV, serta manajemen akun lintas jenjang (D IV &amp; D III terisolasi).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => enterAdminWorkspace(session.displayName, undefined, session.username)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-bold cursor-pointer"
            >
              <Activity className="w-4 h-4" />
              <span>Buka Workspace D IV</span>
            </button>
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[42px] rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-sm font-bold text-slate-700 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Kembali</span>
            </button>
            <button
              type="button"
              onClick={handleSuperAdminLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[42px] rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-sm font-bold text-rose-800 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </section>

      {/* Blok Utama: Penyimpanan Lokal On-Premise (PocketBase) */}
      <section className="bg-white/95 backdrop-blur-[2px] border border-sky-200/80 rounded-2xl overflow-hidden shadow-xs">
        <div className="px-5 py-4 bg-gradient-to-r from-[#0C354D] via-[#0369A1] to-[#047857] text-white flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <Server className="w-5 h-5 text-emerald-200" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold leading-tight">
                Penyimpanan Lokal On-Premise (PocketBase)
              </h3>
              <p className="text-xs text-sky-100 mt-0.5">
                Instance bersama <span className="font-mono-tabular font-semibold">{pbConfig.baseUrl}</span> (berdampingan dengan OSCE) · Koleksi terisolasi <span className="font-mono-tabular">expose_d4_*</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border ${
                pbConnState === 'connected'
                  ? 'bg-emerald-500/20 border-emerald-200 text-emerald-50'
                  : pbConnState === 'checking'
                    ? 'bg-sky-400/25 border-sky-200 text-white'
                    : 'bg-rose-500/25 border-rose-200 text-rose-50'
              }`}
            >
              {pbConnState === 'connected' ? (
                <Wifi className="w-3.5 h-3.5" />
              ) : pbConnState === 'checking' ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <WifiOff className="w-3.5 h-3.5" />
              )}
              <span>{statusErrorLabel}</span>
            </span>

            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 border border-white/25 text-xs font-bold text-white">
              <span className="w-2 h-2 rounded-full bg-emerald-300" />
              <span>Admin Aktif</span>
            </span>
          </div>
        </div>

        <div className="p-5 space-y-5">
          {/* Bar Info Superuser Terverifikasi + Ganti Sesi */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-5 h-5 text-[#059669] shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm text-[#0F172A]">
                <div className="font-bold">
                  Superuser Terverifikasi: {session.displayName}
                  <span className="ml-2 px-2 py-0.5 rounded bg-white border border-emerald-300 text-[11px] font-mono-tabular text-emerald-800">
                    {session.username}
                  </span>
                </div>
                <div className="text-xs text-slate-600 mt-0.5">
                  {session.email} · Sesi aktif sejak{' '}
                  {new Date(session.authenticatedAt).toLocaleTimeString('id-ID', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}{' '}
                  · Akses manajemen penuh namespace E-XPOSE
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSuperAdminLogout}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-xs font-bold text-rose-800 cursor-pointer shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar / Ganti Sesi</span>
            </button>
          </div>

          {/* Konfigurasi Endpoint + Uji & Perbaiki Koneksi */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="pb-endpoint-url"
                className="text-xs font-bold text-[#0F172A] uppercase tracking-wide"
              >
                Endpoint PocketBase (Satu Instance Bersama OSCE)
              </label>
              <div className="flex items-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => handleSavePocketBaseUrl('/pb')}
                  className={`px-2.5 py-1 rounded border font-mono-tabular font-bold cursor-pointer transition-colors ${
                    pbConfig.baseUrl === '/pb'
                      ? 'bg-[#0284C7] border-[#0284C7] text-white'
                      : 'bg-[#F8FAFC] border-slate-300 text-slate-700 hover:bg-sky-50'
                  }`}
                >
                  /pb
                </button>
                <button
                  type="button"
                  onClick={() => handleSavePocketBaseUrl('http://localhost:8090')}
                  className={`px-2.5 py-1 rounded border font-mono-tabular font-bold cursor-pointer transition-colors ${
                    pbConfig.baseUrl === 'http://localhost:8090'
                      ? 'bg-[#0284C7] border-[#0284C7] text-white'
                      : 'bg-[#F8FAFC] border-slate-300 text-slate-700 hover:bg-sky-50'
                  }`}
                >
                  :8090
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="pb-endpoint-url"
                type="text"
                value={pbUrlInput}
                onChange={(e) => setPbUrlInput(e.target.value)}
                placeholder="/pb atau http://localhost:8090"
                className="flex-1 min-h-[42px] px-3.5 py-2 bg-[#F8FAFC] border border-slate-300 rounded-lg text-sm font-mono-tabular text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
              />
              <button
                type="button"
                onClick={() => handleSavePocketBaseUrl()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[42px] rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-bold text-[#0F172A] cursor-pointer whitespace-nowrap"
              >
                <Save className="w-4 h-4 text-[#0284C7]" />
                <span>Simpan URL</span>
              </button>
              <button
                type="button"
                disabled={pbChecking}
                onClick={() => void handleTestPocketBase()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[42px] rounded-lg bg-[#059669] hover:bg-[#047857] disabled:opacity-60 text-white text-sm font-bold cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`w-4 h-4 ${pbChecking ? 'animate-spin' : ''}`} />
                <span>{pbChecking ? 'Menguji Koneksi...' : 'Uji & Perbaiki Koneksi'}</span>
              </button>
            </div>

            <div
              className={`p-3 rounded-lg border text-xs leading-relaxed ${
                pbConnState === 'connected'
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                  : pbConnState === 'checking'
                    ? 'bg-sky-50 border-sky-200 text-[#0369A1]'
                    : 'bg-amber-50/80 border-amber-200 text-amber-950'
              }`}
            >
              {pbConfig.lastMessage}
              {pbConfig.lastCheckedAt && (
                <span className="ml-2 font-mono-tabular opacity-80">
                  (Cek: {pbConfig.lastCheckedAt}
                  {pbConfig.lastLatencyMs !== null ? ` · ${pbConfig.lastLatencyMs} ms` : ''})
                </span>
              )}
            </div>
          </div>

          {/* Kartu Statistik Database On-Premise PocketBase */}
          <div className="border border-slate-200 rounded-xl overflow-hidden bg-[#F8FAFC]">
            <div className="px-4 py-3 bg-white border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-[#0284C7]" />
                <h4 className="text-sm font-bold text-[#0F172A]">
                  Statistik Database On-Premise PocketBase
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setAutoSyncEnabled(!autoSyncEnabled)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer transition-colors self-start sm:self-auto ${
                  autoSyncEnabled
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                    : 'bg-slate-100 border-slate-300 text-slate-700'
                }`}
              >
                {autoSyncEnabled ? (
                  <ToggleRight className="w-4 h-4 text-emerald-600" />
                ) : (
                  <ToggleLeft className="w-4 h-4 text-slate-500" />
                )}
                <span>Auto-Sync: {autoSyncEnabled ? 'Aktif' : 'Nonaktif'}</span>
              </button>
            </div>

            <div className="p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="bg-white border border-slate-200 rounded-lg p-3">
                <div className="text-[11px] font-semibold text-slate-500">Latensi Server</div>
                <div className="font-mono-tabular text-lg font-extrabold text-[#0F172A] mt-0.5">
                  {pbConnState === 'connected' && pbConfig.lastLatencyMs !== null
                    ? `${pbConfig.lastLatencyMs} ms`
                    : `${lastSyncLatencyMs} ms`}
                </div>
                <div className="text-[10.5px] text-slate-500 mt-0.5">
                  {pbConnState === 'connected' ? 'Respon PocketBase' : 'Belum Terhubung (Lokal)'}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-3">
                <div className="text-[11px] font-semibold text-slate-500">Pembacaan Hari Ini</div>
                <div className="font-mono-tabular text-lg font-extrabold text-[#0284C7] mt-0.5">
                  {pbMetrics.readsToday}
                </div>
                <div className="text-[10.5px] text-slate-500 mt-0.5">Operasi baca D IV</div>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-3">
                <div className="text-[11px] font-semibold text-slate-500">Penulisan Hari Ini</div>
                <div className="font-mono-tabular text-lg font-extrabold text-[#059669] mt-0.5">
                  {pbMetrics.writesToday}
                </div>
                <div className="text-[10.5px] text-slate-500 mt-0.5">Operasi simpan D IV</div>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-3">
                <div className="text-[11px] font-semibold text-slate-500">Estimasi Ukuran DB</div>
                <div className="font-mono-tabular text-lg font-extrabold text-[#0F172A] mt-0.5">
                  {formatBytes(storageBytesUsed)}
                </div>
                <div className="text-[10.5px] text-slate-500 mt-0.5">Snapshot D IV aktif</div>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-3">
                <div className="text-[11px] font-semibold text-slate-500">Total Rekaman Permanen</div>
                <div className="font-mono-tabular text-lg font-extrabold text-[#0F172A] mt-0.5">
                  {pbConnState === 'connected' ? pbMetrics.collectionCounts.totalRecords : 0}
                </div>
                <div className="text-[10.5px] text-slate-500 mt-0.5">
                  {pbConnState === 'connected' ? 'Koleksi expose_d4_*' : 'Belum Terhubung'}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-3">
                <div className="text-[11px] font-semibold text-slate-500">Antrean Cadangan Lokal</div>
                <div className="font-mono-tabular text-lg font-extrabold text-amber-700 mt-0.5">
                  {pendingD4QueueCount}
                </div>
                <div className="text-[10.5px] text-slate-500 mt-0.5">
                  {pendingD4QueueCount === 0
                    ? 'Antrean D IV bersih'
                    : 'Idempotent · siap replay'}
                </div>
              </div>
            </div>

            {/* Kontrol Sinkronisasi & Pemeliharaan Data D IV */}
            <div className="px-4 py-3 border-t border-slate-200 bg-white flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  syncD4Now();
                  const health = await checkPocketBaseHealth(pbConfig.baseUrl);
                  setPbConfig(loadPocketBaseConfig());
                  setPbMetrics(loadPocketBaseMetrics());
                  setPbConnState(health.connected ? 'connected' : 'disconnected');
                  if (health.connected && loadExposeQueue('d4').length > 0) {
                    const replay = await replayExposeQueue('d4', pbConfig.baseUrl);
                    setPbMetrics(loadPocketBaseMetrics());
                    showToast(
                      replay.remaining === 0 ? 'Antrean D IV Tersinkron' : 'Sebagian Tertahan',
                      replay.message,
                      replay.remaining === 0 ? 'success' : 'warning'
                    );
                  } else {
                    showToast(
                      health.connected ? 'Tersimpan ke PocketBase' : 'Disimpan ke Antrean Lokal',
                      health.message,
                      health.connected ? 'success' : 'warning'
                    );
                  }
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs sm:text-sm font-bold cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Simpan ke PocketBase</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  reloadD4FromStorage();
                  refreshD3Datasets();
                  setConfig(loadSuperAdminConfig());
                  setPbMetrics(recordPocketBaseRead(1));
                  if (pbConfig.autoConnect) {
                    void handleTestPocketBase(pbConfig.baseUrl, true);
                  }
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-[#F8FAFC] hover:bg-slate-100 text-xs sm:text-sm font-bold text-[#0F172A] cursor-pointer"
              >
                <RefreshCw className="w-4 h-4 text-[#0284C7]" />
                <span>Muat Ulang</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setConfirmResetStep(1);
                  setResetConfirmText('');
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-xs sm:text-sm font-bold text-rose-800 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Reset Data ke Kondisi Awal</span>
              </button>
            </div>

            {/* Footer Waktu Sinkronisasi & Alamat Server */}
            <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span>
                Sinkronisasi terakhir:{' '}
                <strong className="font-mono-tabular text-[#0F172A]">
                  {pbMetrics.lastSyncedAt ?? lastSyncedAt ?? 'Belum Sinkron'}
                </strong>
              </span>
              <span className="font-mono-tabular font-semibold text-[#0369A1]">
                Server: {pbConfig.baseUrl}
              </span>
            </div>
          </div>

          {/* Isolasi Koleksi & Path Logis Storage E-XPOSE (Tanpa Mengganggu OSCE) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="bg-[#F8FAFC] border border-sky-200 rounded-lg p-3 space-y-1">
              <div className="font-bold text-[#0369A1]">
                Namespace Aktif D IV (S.Tr.Rad)
              </div>
              <div className="font-mono-tabular text-[11px] text-slate-600">
                Path: <strong>{EXPOSE_NAMESPACE_PATHS.d4.logicalRoot}/</strong>
              </div>
              <div className="font-mono-tabular text-[11px] text-slate-700 leading-relaxed">
                {EXPOSE_PB_COLLECTIONS.D4.prefix}* · Antrean: {pendingD4QueueCount} item
              </div>
            </div>
            <div className="bg-[#F8FAFC] border border-emerald-200 rounded-lg p-3 space-y-1">
              <div className="font-bold text-emerald-800">
                D III — Semarang (Terisolasi)
              </div>
              <div className="font-mono-tabular text-[11px] text-slate-600">
                Path: <strong>{EXPOSE_NAMESPACE_PATHS.d3_semarang.logicalRoot}/</strong>
              </div>
              <div className="font-mono-tabular text-[11px] text-slate-700 leading-relaxed">
                {EXPOSE_PB_COLLECTIONS.D3.prefix}* (location: Semarang)
              </div>
            </div>
            <div className="bg-[#F8FAFC] border border-emerald-200 rounded-lg p-3 space-y-1">
              <div className="font-bold text-emerald-800">
                D III — Purwokerto (Terisolasi)
              </div>
              <div className="font-mono-tabular text-[11px] text-slate-600">
                Path: <strong>{EXPOSE_NAMESPACE_PATHS.d3_purwokerto.logicalRoot}/</strong>
              </div>
              <div className="font-mono-tabular text-[11px] text-slate-700 leading-relaxed">
                {EXPOSE_PB_COLLECTIONS.D3.prefix}* (location: Purwokerto)
              </div>
            </div>
          </div>

          {/* Konfirmasi Ganda Reset Data ke Kondisi Awal (Terkunci D IV Saja) */}
          {confirmResetStep > 0 && (
            <div className="p-4 rounded-xl bg-rose-50 border-2 border-rose-300 space-y-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
                <div className="text-sm text-rose-950 flex-1">
                  <strong>
                    Konfirmasi Tahap {confirmResetStep} dari 2 — Reset Namespace D IV ({EXPOSE_NAMESPACE_PATHS.d4.logicalRoot})
                  </strong>
                  {confirmResetStep === 1 ? (
                    <p className="text-xs text-rose-900 mt-1">
                      Tindakan ini <strong>terkunci khusus pada namespace S.Tr.Rad (D IV)</strong>: seluruh data mahasiswa, dosen, panitera, jadwal, nilai, tanda tangan, timer, dan antrean lokal D IV akan dikosongkan. Akun Super Admin, koleksi OSCE, serta data <strong>D III (Semarang &amp; Purwokerto)</strong> dilindungi dan tidak akan tersentuh.
                    </p>
                  ) : (
                    <div className="mt-2 space-y-2">
                      <p className="text-xs text-rose-900">
                        Ketik <strong>RESET</strong> di bawah ini untuk mengonfirmasi pengosongan data <strong>D IV saja</strong>:
                      </p>
                      <input
                        type="text"
                        value={resetConfirmText}
                        onChange={(e) => setResetConfirmText(e.target.value)}
                        placeholder="Ketik RESET"
                        className="w-full max-w-xs px-3 py-2 bg-white border border-rose-300 rounded-lg text-sm font-mono-tabular uppercase"
                      />
                    </div>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {confirmResetStep === 1 ? (
                  <button
                    type="button"
                    onClick={() => setConfirmResetStep(2)}
                    className="px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold cursor-pointer"
                  >
                    Lanjut ke Konfirmasi Akhir
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={resetConfirmText.trim().toUpperCase() !== 'RESET'}
                    onClick={() => {
                      resetD4ToEmpty();
                      setPbMetrics(loadPocketBaseMetrics());
                      setConfirmResetStep(0);
                      setResetConfirmText('');
                    }}
                    className="px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 disabled:bg-rose-300 text-white text-xs font-bold cursor-pointer disabled:cursor-not-allowed"
                  >
                    Ya, Kosongkan Data D IV Sekarang
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setConfirmResetStep(0);
                    setResetConfirmText('');
                  }}
                  className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Batal
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Baris Hitungan Konteks E-XPOSE (D IV) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white/95 border border-sky-200 rounded-xl p-5 shadow-xs space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#0369A1] uppercase">Mahasiswa</span>
            <UserCheck className="w-4 h-4 text-[#0284C7]" />
          </div>
          <div className="font-mono-tabular text-3xl font-extrabold text-[#0F172A]">
            {stats.d4Students}
          </div>
          <p className="text-xs text-slate-600">
            REG {stats.d4Reg} · RPL JT {stats.d4RplJt} · Stikes 17 {stats.d4RplStikes}
          </p>
          <p className="text-[11px] font-mono-tabular text-slate-500 pt-1 border-t border-slate-100">
            PocketBase: {pbConnState === 'connected' ? pbMetrics.collectionCounts.users : '0 · Belum Terhubung'}
          </p>
        </div>

        <div className="bg-white/95 border border-sky-200 rounded-xl p-5 shadow-xs space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#0369A1] uppercase">Dosen/Penguji</span>
            <ShieldCheck className="w-4 h-4 text-[#0284C7]" />
          </div>
          <div className="font-mono-tabular text-3xl font-extrabold text-[#0F172A]">
            {stats.d4Lecturers}
          </div>
          <p className="text-xs text-slate-600">
            Aktif sebagai Penguji &amp; Pembimbing D IV
          </p>
          <p className="text-[11px] font-mono-tabular text-slate-500 pt-1 border-t border-slate-100">
            Admin aktif: {stats.superActiveAdmins} · D III terpisah: {stats.d3TotalDosen}
          </p>
        </div>

        <div className="bg-white/95 border border-emerald-200 rounded-xl p-5 shadow-xs space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-800 uppercase">Panitera</span>
            <Users className="w-4 h-4 text-[#059669]" />
          </div>
          <div className="font-mono-tabular text-3xl font-extrabold text-[#0F172A]">
            {stats.d4Paniteras}
          </div>
          <p className="text-xs text-slate-600">
            Pengelolaan sesi &amp; Berita Acara D IV
          </p>
          <p className="text-[11px] font-mono-tabular text-slate-500 pt-1 border-t border-slate-100">
            BA siap/terbit: {stats.d4BeritaAcaraReady} · Berjalan: {stats.d4Ongoing}
          </p>
        </div>

        <div className="bg-white/95 border border-emerald-200 rounded-xl p-5 shadow-xs space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-800 uppercase">Jadwal &amp; Nilai</span>
            <CalendarCheck2 className="w-4 h-4 text-[#059669]" />
          </div>
          <div className="flex items-baseline gap-2">
            <div className="font-mono-tabular text-3xl font-extrabold text-[#0F172A]">
              {stats.d4Scheduled}
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-800">
              <FileCheck2 className="w-3.5 h-3.5" />
              {stats.d4BeritaAcaraReady} Nilai/BA
            </span>
          </div>
          <p className="text-xs text-slate-600">
            Proposal: {stats.d4ProposalCount} · Sidang Hasil: {stats.d4SkripsiCount}
          </p>
          <p className="text-[11px] font-mono-tabular text-slate-500 pt-1 border-t border-slate-100">
            PocketBase:{' '}
            {pbConnState === 'connected'
              ? pbMetrics.collectionCounts.schedules + pbMetrics.collectionCounts.scores
              : '0 · Belum Terhubung'}
          </p>
        </div>
      </section>

      {/* Manajemen Akun & Hak Akses E-XPOSE */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-[#0F172A]">
              Manajemen Akun &amp; Hak Akses E-XPOSE
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Kelola akun Admin, Panitera, Penguji, Pembimbing, dan Mahasiswa lintas D IV &amp; D III (Semarang/Purwokerto) tanpa mencampur data antar jenjang.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setShowAddForm((p) => !p);
              setFormError(null);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-bold cursor-pointer shrink-0"
          >
            {showAddForm ? <X className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
            <span>{showAddForm ? 'Tutup Form' : `Tambah ${activeRoleTab}`}</span>
          </button>
        </div>

        {/* Role Tabs */}
        <div className="flex flex-wrap gap-1.5 bg-slate-100 p-1 rounded-xl">
          {(
            [
              { key: 'admin', label: 'Admin' },
              { key: 'panitera', label: 'Panitera' },
              { key: 'penguji', label: 'Penguji' },
              { key: 'pembimbing', label: 'Pembimbing' },
              { key: 'mahasiswa', label: 'Mahasiswa' },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setActiveRoleTab(t.key);
                setShowAddForm(false);
                setSecretEditRow(null);
                setConfirmDeleteUid(null);
              }}
              className={`px-4 py-2 rounded-lg text-sm font-bold cursor-pointer transition-colors ${
                activeRoleTab === t.key
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-slate-600 hover:text-[#0F172A]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Inline Add Account Form */}
        {showAddForm && (
          <form
            onSubmit={handleAddAccount}
            className="p-4 sm:p-5 rounded-xl bg-sky-50/70 border border-sky-200 space-y-4"
          >
            <div className="text-sm font-bold text-[#0F172A] capitalize">
              Tambah Akun {activeRoleTab} Baru
            </div>
            {formError && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-300 text-rose-900 text-xs font-semibold">
                {formError}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Jenjang / Lokasi Kampus
                </label>
                <select
                  value={activeRoleTab === 'panitera' ? 'D4' : formScope}
                  disabled={activeRoleTab === 'panitera'}
                  onChange={(e) => setFormScope(e.target.value as Exclude<ScopeFilter, 'all'>)}
                  className="w-full min-h-[40px] px-3 bg-white border border-slate-300 rounded-lg text-sm"
                >
                  <option value="D4">S.Tr.Rad (D IV)</option>
                  {activeRoleTab !== 'panitera' && (
                    <>
                      <option value="D3-semarang">Amd. Kes(Rad) (D III) — Semarang</option>
                      <option value="D3-purwokerto">Amd. Kes(Rad) (D III) — Purwokerto</option>
                    </>
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Nama lengkap..."
                  className="w-full min-h-[40px] px-3 bg-white border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {activeRoleTab === 'admin'
                    ? 'Username'
                    : activeRoleTab === 'mahasiswa'
                      ? 'NIM'
                      : 'NIP'}
                </label>
                <input
                  type="text"
                  required
                  value={formIdentifier}
                  onChange={(e) => setFormIdentifier(e.target.value)}
                  placeholder={activeRoleTab === 'mahasiswa' ? 'P1337430...' : 'NIP / Username...'}
                  className="w-full min-h-[40px] px-3 bg-white border border-slate-300 rounded-lg text-sm font-mono-tabular"
                />
              </div>
              {activeRoleTab === 'admin' && formScope === 'D4' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Email Admin
                  </label>
                  <input
                    type="email"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="admin@poltekkes-smg.ac.id"
                    className="w-full min-h-[40px] px-3 bg-white border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {activeRoleTab === 'mahasiswa'
                    ? 'Kelas (REG / RPL JT / RPL Stikes 17)'
                    : activeRoleTab === 'panitera'
                      ? 'Unit Tugas'
                      : activeRoleTab === 'admin'
                        ? 'NIP (Opsional)'
                        : 'Bidang Keahlian'}
                </label>
                <input
                  type="text"
                  value={formExtra}
                  onChange={(e) => setFormExtra(e.target.value)}
                  placeholder={activeRoleTab === 'mahasiswa' ? 'REG' : 'Keterangan...'}
                  className="w-full min-h-[40px] px-3 bg-white border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Password / PIN Awal (default: 1234)
                </label>
                <input
                  type="text"
                  value={formSecret}
                  onChange={(e) => setFormSecret(e.target.value)}
                  placeholder="1234"
                  className="w-full min-h-[40px] px-3 bg-white border border-slate-300 rounded-lg text-sm font-mono-tabular"
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Simpan Akun</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-bold text-slate-700 cursor-pointer"
              >
                Batal
              </button>
            </div>
          </form>
        )}

        {/* Filter & Search Bar */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama, username, NIM, NIP, atau kelas..."
              className="w-full min-h-[42px] pl-9 pr-3 bg-white border border-slate-300 rounded-lg text-sm"
            />
          </div>
          <select
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value as ScopeFilter)}
            className="min-h-[42px] px-3 bg-white border border-slate-300 rounded-lg text-sm font-semibold text-slate-700"
          >
            <option value="all">Semua Jenjang / Kampus</option>
            <option value="D4">S.Tr.Rad (D IV)</option>
            <option value="D3-semarang">D III — Semarang</option>
            <option value="D3-purwokerto">D III — Purwokerto</option>
          </select>
        </div>

        {/* Inline Secret / PIN Editor */}
        {secretEditRow && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
            <div className="text-xs text-amber-950">
              <strong>Ubah Password / PIN:</strong> {secretEditRow.name} ({secretEditRow.identifier})
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={newSecretValue}
                onChange={(e) => setNewSecretValue(e.target.value)}
                placeholder="Password atau PIN baru..."
                className="px-3 py-1.5 bg-white border border-amber-300 rounded-lg text-sm font-mono-tabular"
              />
              <button
                type="button"
                onClick={() => handleSaveSecret(false)}
                className="px-3 py-1.5 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold cursor-pointer"
              >
                Simpan
              </button>
              <button
                type="button"
                onClick={() => handleSaveSecret(true)}
                className="px-3 py-1.5 rounded-lg border border-amber-400 bg-white hover:bg-amber-100 text-amber-900 text-xs font-bold cursor-pointer"
              >
                Reset ke 1234
              </button>
              <button
                type="button"
                onClick={() => {
                  setSecretEditRow(null);
                  setNewSecretValue('');
                }}
                className="p-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Accounts Table */}
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left border-collapse text-sm">
            <thead className="bg-[#F8FAFC] border-b border-slate-200 text-xs font-bold text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">Nama &amp; Keterangan</th>
                <th className="px-4 py-3">Username / NIM / NIP</th>
                <th className="px-4 py-3">Jenjang / Lokasi</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {unifiedRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                    Belum ada data akun pada kategori dan filter ini.
                  </td>
                </tr>
              ) : (
                unifiedRows.map((row) => (
                  <tr key={row.uid} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-bold text-[#0F172A]">{row.name}</div>
                      <div className="text-xs text-slate-600">{row.subLabel}</div>
                    </td>
                    <td className="px-4 py-3 font-mono-tabular text-xs text-slate-800">
                      {row.identifier}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-xs font-bold border ${
                          row.source === 'D4'
                            ? 'bg-orange-50 border-orange-200 text-orange-800'
                            : row.source === 'super-admin'
                              ? 'bg-slate-900 border-slate-900 text-white'
                              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        }`}
                      >
                        {row.scopeLabel}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {row.source === 'super-admin' || row.source === 'D4' ? (
                        <button
                          type="button"
                          disabled={row.isProtected}
                          onClick={() => handleToggleActive(row)}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-bold border cursor-pointer disabled:cursor-default ${
                            row.isActive
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-slate-100 border-slate-300 text-slate-600'
                          }`}
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>{row.isActive ? 'Aktif' : 'Nonaktif'}</span>
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-bold border bg-emerald-50 border-emerald-200 text-emerald-800">
                          Aktif
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSecretEditRow(row);
                            setNewSecretValue('');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
                          title="Ubah Password / PIN / Reset Akses"
                        >
                          <KeyRound className="w-3.5 h-3.5 text-[#0284C7]" />
                          <span>Sandi/PIN</span>
                        </button>
                        {!row.isProtected &&
                          (confirmDeleteUid === row.uid ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleDeleteRow(row)}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold cursor-pointer"
                              >
                                Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteUid(null)}
                                className="px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-600 cursor-pointer"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteUid(row.uid)}
                              className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                              title="Hapus akun"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          ))}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
