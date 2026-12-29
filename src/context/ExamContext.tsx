import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  createDefaultGuidanceCriteria,
  createEmptyExaminerSlot,
  DEFAULT_ACADEMIC_YEAR,
  DEFAULT_KAPRODI_CONFIG,
  EXAM_TIMER_SEGMENTS,
  SPECIAL_PRODI,
  SYSTEM_ADMIN,
} from '../data/initialData';
import { PROGRAM_MODULES, ProgramLevel } from '../data/programIsolation';
import {
  loadAutoSyncPreference,
  matchManagedAdminCredential,
  saveAutoSyncPreference,
} from '../data/superAdminStore';
import {
  AuthSession,
  DocumentPreviewType,
  ExamActualDuration,
  ExaminerSlot,
  ExamRecord,
  ExamSchedule,
  ExamTimerSegmentKey,
  ExamTimerSegmentState,
  ExamTimerState,
  ExamType,
  KaprodiConfig,
  Lecturer,
  PaniteraOfficer,
  ProposalEvaluation,
  SkripsiEvaluation,
  StudentClassType,
  SupervisorEvaluation,
  SupervisorSlot,
  ToastMessage,
  UserRole,
  UserSignatureRecord,
} from '../types/exam';
import {
  computeActualExamElapsedSeconds,
  computeTimerRemainingSeconds,
  createDefaultExamActualDuration,
  createDefaultExamTimerState,
  formatTimerClock,
  lockExamActualDuration,
  normalizeExamActualDuration,
  normalizeExamTimerState,
  resolveExamActualDuration,
  resolveGuidanceCriteria,
} from '../utils/pdfUtils';
import {
  BulkScheduleUpdateItem,
  validateSingleScheduleConflicts,
} from '../utils/plottingValidation';
import {
  EXPOSE_PB_COLLECTIONS,
  enqueueD4Mutation,
  recordPocketBaseRead,
  replayExposeQueue,
  resetD4PocketBaseMetrics,
} from '../services/pocketbaseService';

const D4_STORAGE = PROGRAM_MODULES.D4.storage;
const STORAGE_KEY = D4_STORAGE.state;
const AUTH_STORAGE_KEY = D4_STORAGE.auth;
const USER_SIGNATURES_KEY = D4_STORAGE.signatures;
const TIMERS_STORAGE_KEY = D4_STORAGE.timers;
const SYNC_CHANNEL_NAME = D4_STORAGE.syncChannel;
const D4_REALISTIC_SEED_FLAG_KEY = 'expose_d4_realistic_seed_v1';

interface RegisterStudentPayload {
  name: string;
  nim: string;
  prodi: string;
  kelas?: StudentClassType;
  semester: string;
  academicYear?: string;
  examType: ExamType;
  thesisTitle: string;
  whatsappNumber?: string;
  email?: string;
  pembimbing1Id: string;
  pembimbing2Id: string;
  manuscriptFile?: {
    fileName: string;
    fileSize: string;
    fileDataUrl?: string;
  };
}

interface AdminNewStudentInput {
  name: string;
  nim: string;
  prodi: string;
  kelas: StudentClassType;
  semester: string;
  academicYear: string;
  thesisTitle?: string;
  password?: string;
}

interface ExamContextValue {
  landingProgramGate: ProgramLevel | null;
  setLandingProgramGate: (level: ProgramLevel | null) => void;
  authSession: AuthSession | null;
  login: (
    username: string,
    password: string,
    preferredLecturerRole?: 'penguji' | 'pembimbing'
  ) => { ok: boolean; error?: string };
  logout: () => void;
  exams: ExamRecord[];
  lecturers: Lecturer[];
  paniteras: PaniteraOfficer[];
  activeRole: UserRole;
  setActiveRole: (role: UserRole) => void;
  activeSidangTab: ExamType;
  setActiveSidangTab: (tab: ExamType) => void;
  selectedExamId: string;
  setSelectedExamId: (id: string) => void;
  selectedExam: ExamRecord | undefined;
  activePaniteraId: string;
  setActivePaniteraId: (id: string) => void;
  activePanitera: PaniteraOfficer | undefined;
  activePengujiId: string;
  setActivePengujiId: (id: string) => void;
  activePembimbingId: string;
  setActivePembimbingId: (id: string) => void;
  toasts: ToastMessage[];
  showToast: (title: string, description: string, variant?: ToastMessage['variant']) => void;
  dismissToast: (id: string) => void;
  previewDoc: { type: DocumentPreviewType; examId: string } | null;
  openDocumentPreview: (type: DocumentPreviewType, examId: string) => void;
  closeDocumentPreview: () => void;
  registerNewStudent: (payload: RegisterStudentPayload) => void;
  updateStudentRegistration: (examId: string, payload: RegisterStudentPayload) => void;
  updateStudentPhoto: (
    examId: string,
    payload: { photoUrl: string; fileName: string; fileSize: string }
  ) => void;
  updateScheduleAndPlotting: (
    examId: string,
    payload: {
      examType: ExamType;
      schedule: ExamSchedule;
      pembimbing1Id: string;
      pembimbing2Id: string;
      ketuaPengujiId: string;
      penguji1Id: string;
      penguji2Id: string;
    }
  ) => boolean;
  applyBulkScheduleAndPlotting: (updates: BulkScheduleUpdateItem[]) => {
    appliedCount: number;
  };
  issueInvitation: (examId: string) => void;
  updateBeritaAcaraNumber: (examId: string, beritaAcaraNumber: string) => void;
  uploadManuscript: (
    examId: string,
    fileName: string,
    fileSize: string,
    fileDataUrl?: string
  ) => void;
  uploadCorrectionFile: (
    examId: string,
    slot: ExaminerSlot,
    payload: {
      fileName: string;
      fileSize: string;
      fileDataUrl?: string;
      notes?: string;
    }
  ) => void;
  saveGuidanceEvaluation: (
    examId: string,
    slot: SupervisorSlot,
    evaluation: SupervisorEvaluation
  ) => void;
  saveProposalEvaluation: (
    examId: string,
    slot: ExaminerSlot,
    evaluation: ProposalEvaluation
  ) => void;
  saveSkripsiEvaluation: (
    examId: string,
    slot: ExaminerSlot,
    evaluation: SkripsiEvaluation
  ) => void;
  setExamTypeForExam: (examId: string, examType: ExamType) => void;
  // Admin Account Management Actions
  addStudentAccount: (input: AdminNewStudentInput) => void;
  bulkAddStudents: (inputs: AdminNewStudentInput[]) => void;
  deleteStudentAccount: (examId: string) => void;
  addLecturerAccount: (input: Omit<Lecturer, 'id'>) => void;
  bulkAddLecturers: (inputs: Omit<Lecturer, 'id'>[]) => void;
  deleteLecturerAccount: (lecturerId: string) => void;
  addPaniteraAccount: (input: Omit<PaniteraOfficer, 'id'>) => void;
  bulkAddPaniteras: (inputs: Omit<PaniteraOfficer, 'id'>[]) => void;
  deletePaniteraAccount: (paniteraId: string) => void;
  updateAccountPassword: (
    targetType: 'mahasiswa' | 'dosen' | 'panitera',
    id: string,
    newPassword: string
  ) => void;
  userSignatures: Record<string, UserSignatureRecord>;
  saveUserSignature: (
    ownerNip: string,
    ownerName: string,
    signatureMode: 'draw' | 'upload',
    signatureDataUrl: string
  ) => boolean;
  clearUserSignature: (ownerNip: string) => void;
  kaprodiConfig: KaprodiConfig;
  updateKaprodiConfig: (config: KaprodiConfig) => void;
  examTimers: Record<string, ExamTimerState>;
  selectExamTimerSegment: (examId: string, segment: ExamTimerSegmentKey) => void;
  startExamTimer: (examId: string, segment?: ExamTimerSegmentKey) => void;
  pauseExamTimer: (examId: string, segment?: ExamTimerSegmentKey) => void;
  resetExamTimer: (examId: string, segment?: ExamTimerSegmentKey) => void;
  setExamTimerDuration: (examId: string, minutes: number, segment?: ExamTimerSegmentKey) => void;
  setAllExamSegmentDurations: (
    examId: string,
    durations: Record<ExamTimerSegmentKey, number>
  ) => void;
  dismissTimerAlert: (examId: string, segment?: ExamTimerSegmentKey) => void;
  finishExamTimer: (examId: string, segment?: ExamTimerSegmentKey) => void;
  // Super Admin Sync, Monitoring & D IV Dummy Dataset Controls
  autoSyncEnabled: boolean;
  setAutoSyncEnabled: (enabled: boolean) => void;
  lastSyncedAt: string | null;
  lastSyncLatencyMs: number;
  storageBytesUsed: number;
  syncD4Now: () => void;
  reloadD4FromStorage: () => void;
  resetD4ToEmpty: () => void;
  toggleAccountActive: (targetType: 'mahasiswa' | 'dosen' | 'panitera', id: string) => void;
  enterAdminWorkspace: (adminDisplayName?: string, identifier?: string, username?: string) => void;
}

const ExamContext = createContext<ExamContextValue | undefined>(undefined);

function formatNowWib(): string {
  return (
    new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date()) + ' WIB'
  );
}

const EXAMINER_SLOT_LABEL: Record<ExaminerSlot, string> = {
  ketuaPenguji: 'Ketua Penguji',
  penguji1: 'Penguji 1',
  penguji2: 'Penguji 2',
};

interface PersistedState {
  exams: ExamRecord[];
  lecturers: Lecturer[];
  paniteras: PaniteraOfficer[];
  kaprodiConfig?: KaprodiConfig;
}

function normalizeExams(list: ExamRecord[]): ExamRecord[] {
  return list.map((exam) => ({
    ...exam,
    pembimbing1Id: exam.pembimbing1Id ?? '',
    pembimbing2Id: exam.pembimbing2Id ?? '',
    ketuaPengujiId: exam.ketuaPengujiId ?? '',
    penguji1Id: exam.penguji1Id ?? '',
    penguji2Id: exam.penguji2Id ?? '',
    schedule: {
      ...exam.schedule,
      paniteraId: exam.schedule?.paniteraId ?? '',
    },
    student: {
      ...exam.student,
      prodi: SPECIAL_PRODI,
      kelas: String(exam.student.kelas || 'Reguler').trim() || 'Reguler',
      academicYear: exam.student.academicYear || DEFAULT_ACADEMIC_YEAR,
    },
    guidanceScores: {
      pembimbing1: {
        ...exam.guidanceScores.pembimbing1,
        criteria: resolveGuidanceCriteria(
          exam.guidanceScores.pembimbing1?.criteria,
          exam.guidanceScores.pembimbing1?.score ?? null
        ),
      },
      pembimbing2: {
        ...exam.guidanceScores.pembimbing2,
        criteria: resolveGuidanceCriteria(
          exam.guidanceScores.pembimbing2?.criteria,
          exam.guidanceScores.pembimbing2?.score ?? null
        ),
      },
    },
    ...(exam.actualDuration
      ? { actualDuration: normalizeExamActualDuration(exam.actualDuration) }
      : {}),
  }));
}

const D4_CLEAN_INIT_FLAG_KEY = 'expose_d4_clean_init_v2';

function createEmptyD4State(): PersistedState {
  return {
    exams: [],
    lecturers: [],
    paniteras: [],
    kaprodiConfig: DEFAULT_KAPRODI_CONFIG,
  };
}

function measureD4StorageBytes(): number {
  try {
    const keys = [STORAGE_KEY, TIMERS_STORAGE_KEY, AUTH_STORAGE_KEY, USER_SIGNATURES_KEY];
    let total = 0;
    for (const k of keys) {
      const v = localStorage.getItem(k);
      if (v) total += v.length * 2;
    }
    return total;
  } catch {
    return 0;
  }
}

/**
 * Inisialisasi bersih khusus D IV (S.Tr.Rad):
 * - Tidak ada auto-seed maupun pemulihan data dummy saat storage kosong/di-refresh.
 * - Migrasi pembersihan sekali jalan hanya menyentuh kunci D IV, tidak menyentuh D III maupun OSCE.
 */
function loadInitialPersisted(): { state: PersistedState; seededNow: boolean; seededTimers?: Record<string, ExamTimerState> } {
  try {
    const cleanedOnce = localStorage.getItem(D4_CLEAN_INIT_FLAG_KEY) === '1';
    if (!cleanedOnce) {
      const emptyState = createEmptyD4State();
      localStorage.setItem(D4_CLEAN_INIT_FLAG_KEY, '1');
      localStorage.removeItem(D4_REALISTIC_SEED_FLAG_KEY);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(emptyState));
      localStorage.setItem(TIMERS_STORAGE_KEY, JSON.stringify({}));
      localStorage.setItem(USER_SIGNATURES_KEY, JSON.stringify({}));
      localStorage.removeItem(AUTH_STORAGE_KEY);
      resetD4PocketBaseMetrics();
      return { state: emptyState, seededNow: false };
    }

    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      if (
        Array.isArray(parsed.exams) &&
        Array.isArray(parsed.lecturers) &&
        Array.isArray(parsed.paniteras)
      ) {
        return {
          state: {
            exams: normalizeExams(parsed.exams),
            lecturers: parsed.lecturers,
            paniteras: parsed.paniteras,
            kaprodiConfig: parsed.kaprodiConfig || DEFAULT_KAPRODI_CONFIG,
          },
          seededNow: false,
        };
      }
    }
  } catch {
    // Fallback to clean empty state
  }
  return {
    state: createEmptyD4State(),
    seededNow: false,
  };
}

function normalizeTimersMap(
  rawMap: Record<string, Partial<ExamTimerState>>
): Record<string, ExamTimerState> {
  const result: Record<string, ExamTimerState> = {};
  for (const [examId, rawTimer] of Object.entries(rawMap)) {
    result[examId] = normalizeExamTimerState(examId, rawTimer);
  }
  return result;
}

function loadInitialTimers(): Record<string, ExamTimerState> {
  try {
    const raw = localStorage.getItem(TIMERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, Partial<ExamTimerState>>;
      if (parsed && typeof parsed === 'object') {
        return normalizeTimersMap(parsed);
      }
    }
  } catch {
    // Fallback to empty timers
  }
  return {};
}

function loadInitialUserSignatures(): Record<string, UserSignatureRecord> {
  try {
    const raw = localStorage.getItem(USER_SIGNATURES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, UserSignatureRecord>;
      if (parsed && typeof parsed === 'object') {
        return parsed;
      }
    }
  } catch {
    // Fallback
  }
  return {};
}

function loadInitialAuth(): AuthSession | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AuthSession;
      if (parsed && parsed.username && parsed.role) {
        if (parsed.programLevel && parsed.programLevel !== 'D4') {
          return null;
        }
        return { ...parsed, programLevel: 'D4' };
      }
    }
  } catch {
    // Fallback to logged out
  }
  return null;
}

export function ExamProvider({ children }: { children: React.ReactNode }) {
  const [initialBundle] = useState(() => loadInitialPersisted());
  const initial = initialBundle.state;
  const initialAuth = loadInitialAuth();

  const [exams, setExams] = useState<ExamRecord[]>(initial.exams);
  const [lecturers, setLecturers] = useState<Lecturer[]>(initial.lecturers);
  const [paniteras, setPaniteras] = useState<PaniteraOfficer[]>(initial.paniteras);
  const [kaprodiConfig, setKaprodiConfig] = useState<KaprodiConfig>(
    initial.kaprodiConfig || DEFAULT_KAPRODI_CONFIG
  );
  const [examTimers, setExamTimers] = useState<Record<string, ExamTimerState>>(() =>
    initialBundle.seededTimers ?? loadInitialTimers()
  );
  const [authSession, setAuthSession] = useState<AuthSession | null>(initialAuth);
  const [landingProgramGate, setLandingProgramGate] = useState<ProgramLevel | null>(
    initialAuth ? 'D4' : null
  );
  const [userSignatures, setUserSignatures] = useState<Record<string, UserSignatureRecord>>(() =>
    loadInitialUserSignatures()
  );
  const [autoSyncEnabled, setAutoSyncEnabledState] = useState<boolean>(() =>
    loadAutoSyncPreference()
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(() => formatNowWib());
  const [lastSyncLatencyMs, setLastSyncLatencyMs] = useState<number>(0);
  const [storageBytesUsed, setStorageBytesUsed] = useState<number>(() =>
    measureD4StorageBytes()
  );
  const syncChannelRef = useRef<BroadcastChannel | null>(null);
  const skipNextBroadcastRef = useRef(false);
  const examsRef = useRef<ExamRecord[]>(exams);
  const examTimersRef = useRef<Record<string, ExamTimerState>>(examTimers);
  examsRef.current = exams;
  examTimersRef.current = examTimers;

  const setAutoSyncEnabled = useCallback((enabled: boolean) => {
    setAutoSyncEnabledState(enabled);
    saveAutoSyncPreference(enabled);
  }, []);

  const [activeRole, setActiveRoleState] = useState<UserRole>(
    initialAuth?.role ?? 'admin'
  );
  const initialSelectedExam =
    initial.exams.find((e) => e.id === initialAuth?.examId) || initial.exams[0];
  const [selectedExamId, setSelectedExamIdState] = useState<string>(initialSelectedExam?.id ?? '');
  const [activeSidangTab, setActiveSidangTabState] = useState<ExamType>(
    initialSelectedExam?.examType ?? 'Proposal'
  );
  const [activePaniteraId, setActivePaniteraId] = useState<string>(
    initialAuth?.paniteraId || initial.paniteras[0]?.id || ''
  );
  const [activePengujiId, setActivePengujiId] = useState<string>(
    initialAuth?.role === 'penguji' && initialAuth.lecturerId
      ? initialAuth.lecturerId
      : initial.lecturers[0]?.id ?? ''
  );
  const [activePembimbingId, setActivePembimbingId] = useState<string>(
    initialAuth?.role === 'pembimbing' && initialAuth.lecturerId
      ? initialAuth.lecturerId
      : initial.lecturers[0]?.id ?? ''
  );
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [previewDoc, setPreviewDoc] = useState<{
    type: DocumentPreviewType;
    examId: string;
  } | null>(null);

  useEffect(() => {
    if (!autoSyncEnabled) return;
    try {
      const t0 = performance.now();
      const payload: PersistedState = { exams, lecturers, paniteras, kaprodiConfig };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      if (!skipNextBroadcastRef.current) {
        syncChannelRef.current?.postMessage({ type: 'state', payload });
      }
      setLastSyncLatencyMs(Math.max(1, Math.round(performance.now() - t0)));
      setLastSyncedAt(formatNowWib());
      setStorageBytesUsed(measureD4StorageBytes());
    } catch {
      // Ignore storage quota issues
    }
  }, [exams, lecturers, paniteras, kaprodiConfig, autoSyncEnabled]);

  useEffect(() => {
    if (!autoSyncEnabled) return;
    try {
      const t0 = performance.now();
      localStorage.setItem(TIMERS_STORAGE_KEY, JSON.stringify(examTimers));
      if (!skipNextBroadcastRef.current) {
        syncChannelRef.current?.postMessage({ type: 'timers', payload: examTimers });
      }
      setLastSyncLatencyMs(Math.max(1, Math.round(performance.now() - t0)));
      setLastSyncedAt(formatNowWib());
      setStorageBytesUsed(measureD4StorageBytes());
    } catch {
      // Ignore storage quota issues
    }
  }, [examTimers, autoSyncEnabled]);

  useEffect(() => {
    try {
      if (authSession) {
        localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(authSession));
      } else {
        localStorage.removeItem(AUTH_STORAGE_KEY);
      }
    } catch {
      // Ignore storage issues
    }
  }, [authSession]);

  useEffect(() => {
    if (!autoSyncEnabled) return;
    try {
      localStorage.setItem(USER_SIGNATURES_KEY, JSON.stringify(userSignatures));
      if (!skipNextBroadcastRef.current) {
        syncChannelRef.current?.postMessage({ type: 'signatures', payload: userSignatures });
      }
      setStorageBytesUsed(measureD4StorageBytes());
    } catch {
      // Ignore storage quota issues
    }
  }, [userSignatures, autoSyncEnabled]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let channel: BroadcastChannel | null = null;
    if ('BroadcastChannel' in window) {
      channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
      syncChannelRef.current = channel;
      channel.onmessage = (event) => {
        const msg = event.data as { type?: string; payload?: unknown } | null;
        if (!msg?.type) return;
        skipNextBroadcastRef.current = true;
        if (msg.type === 'state' && msg.payload) {
          const p = msg.payload as Partial<PersistedState>;
          if (Array.isArray(p.exams)) setExams(normalizeExams(p.exams));
          if (Array.isArray(p.lecturers)) setLecturers(p.lecturers);
          if (Array.isArray(p.paniteras)) setPaniteras(p.paniteras);
          if (p.kaprodiConfig) setKaprodiConfig(p.kaprodiConfig);
        } else if (msg.type === 'timers' && msg.payload) {
          setExamTimers(normalizeTimersMap(msg.payload as Record<string, Partial<ExamTimerState>>));
        } else if (msg.type === 'signatures' && msg.payload) {
          setUserSignatures(msg.payload as Record<string, UserSignatureRecord>);
        }
        window.setTimeout(() => {
          skipNextBroadcastRef.current = false;
        }, 0);
      };
    }

    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue) as Partial<PersistedState>;
          skipNextBroadcastRef.current = true;
          if (Array.isArray(parsed.exams)) setExams(normalizeExams(parsed.exams));
          if (Array.isArray(parsed.lecturers)) setLecturers(parsed.lecturers);
          if (Array.isArray(parsed.paniteras)) setPaniteras(parsed.paniteras);
          if (parsed.kaprodiConfig) setKaprodiConfig(parsed.kaprodiConfig);
          window.setTimeout(() => {
            skipNextBroadcastRef.current = false;
          }, 0);
        } catch {
          // ignore
        }
      } else if (e.key === TIMERS_STORAGE_KEY && e.newValue) {
        try {
          skipNextBroadcastRef.current = true;
          setExamTimers(
            normalizeTimersMap(JSON.parse(e.newValue) as Record<string, Partial<ExamTimerState>>)
          );
          window.setTimeout(() => {
            skipNextBroadcastRef.current = false;
          }, 0);
        } catch {
          // ignore
        }
      } else if (e.key === USER_SIGNATURES_KEY && e.newValue) {
        try {
          skipNextBroadcastRef.current = true;
          setUserSignatures(JSON.parse(e.newValue) as Record<string, UserSignatureRecord>);
          window.setTimeout(() => {
            skipNextBroadcastRef.current = false;
          }, 0);
        } catch {
          // ignore
        }
      }
    };

    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('storage', handleStorage);
      channel?.close();
      syncChannelRef.current = null;
    };
  }, []);

  const setActiveRole = (role: UserRole) => {
    if (authSession && !authSession.isAdmin && role !== authSession.role) {
      return;
    }
    setActiveRoleState(role);
  };

  const selectedExam = exams.find((e) => e.id === selectedExamId) || exams[0];
  const activePanitera = paniteras.find((p) => p.id === activePaniteraId) || paniteras[0];

  const setSelectedExamId = (id: string) => {
    setSelectedExamIdState(id);
    const target = exams.find((e) => e.id === id);
    const isLockedStudent =
      authSession && !authSession.isAdmin && authSession.role === 'mahasiswa';
    if (target && !isLockedStudent) {
      setActiveSidangTabState(target.examType);
    }
  };

  const setActiveSidangTab = (tab: ExamType) => {
    setActiveSidangTabState(tab);
    const isLockedStudent =
      authSession && !authSession.isAdmin && authSession.role === 'mahasiswa';
    if (isLockedStudent) {
      return;
    }

    const effectiveRole = authSession?.isAdmin ? activeRole : authSession?.role;
    let candidate: ExamRecord | undefined;

    if (effectiveRole === 'penguji') {
      candidate = exams.find(
        (item) =>
          item.examType === tab &&
          item.schedule.isScheduled &&
          (item.ketuaPengujiId === activePengujiId ||
            item.penguji1Id === activePengujiId ||
            item.penguji2Id === activePengujiId)
      );
    } else if (effectiveRole === 'pembimbing') {
      candidate = exams.find(
        (item) =>
          item.examType === tab &&
          item.schedule.isScheduled &&
          (item.pembimbing1Id === activePembimbingId ||
            item.pembimbing2Id === activePembimbingId)
      );
    }

    if (!candidate) {
      candidate = exams.find((item) => item.examType === tab);
    }

    if (candidate && selectedExam?.examType !== tab) {
      setSelectedExamIdState(candidate.id);
    }
  };

  const showToast = (
    title: string,
    description: string,
    variant: ToastMessage['variant'] = 'success'
  ) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, title, description, variant }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const openDocumentPreview = (type: DocumentPreviewType, examId: string) => {
    setPreviewDoc({ type, examId });
  };

  const closeDocumentPreview = () => {
    setPreviewDoc(null);
  };

  const buildExamRecord = (
    input: {
      name: string;
      nim: string;
      prodi: string;
      kelas?: StudentClassType;
      semester: string;
      academicYear?: string;
      examType: ExamType;
      thesisTitle: string;
      whatsappNumber?: string;
      email?: string;
      pembimbing1Id: string;
      pembimbing2Id: string;
      password?: string;
    },
    seqOffset: number
  ): ExamRecord => {
    const now = formatNowWib();
    const uid = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nextSeq = String(145 + seqOffset).padStart(4, '0');
    const cleanPassword = input.password?.trim();

    return {
      id: `exam-${uid}`,
      isRegistered: true,
      registeredAt: now,
      student: {
        id: `mhs-${uid}`,
        name: input.name,
        nim: input.nim,
        prodi: SPECIAL_PRODI,
        kelas: String(input.kelas || 'Reguler').trim() || 'Reguler',
        semester: input.semester,
        academicYear: input.academicYear || DEFAULT_ACADEMIC_YEAR,
        photoUrl: '/src/assets/images/student_photo_ahmad_1797333675399.jpg',
        photoVerified: false,
        thesisTitle: input.thesisTitle,
        whatsappNumber: input.whatsappNumber?.trim() || '',
        email: input.email?.trim() || '',
        ...(cleanPassword ? { password: cleanPassword } : {}),
      },
      examType: input.examType,
      schedule: {
        isScheduled: false,
        date: '2026-12-22',
        time: '09:00 - 11:00 WIB',
        room: 'R-Lab 1 / Ruang Sidang JTRR',
        zoomLink: '',
        invitationNumber: `PP.04.03/JTRR/${nextSeq}/2026`,
        beritaAcaraNumber: '',
        invitationIssued: false,
      },
      pembimbing1Id: input.pembimbing1Id || '',
      pembimbing2Id: input.pembimbing2Id || '',
      ketuaPengujiId: '',
      penguji1Id: '',
      penguji2Id: '',
      manuscript: {
        uploaded: false,
        fileName: '',
        fileSize: '',
        uploadedAt: '',
        abstractText: `Naskah Skripsi berjudul "${input.thesisTitle}" oleh ${input.name} (NIM ${input.nim}).`,
      },
      guidanceScores: {
        pembimbing1: {
          submitted: false,
          score: null,
          criteria: createDefaultGuidanceCriteria(85),
          notes: '',
          signed: false,
          signatureMode: null,
          signatureDataUrl: null,
          submittedAt: null,
        },
        pembimbing2: {
          submitted: false,
          score: null,
          criteria: createDefaultGuidanceCriteria(85),
          notes: '',
          signed: false,
          signatureMode: null,
          signatureDataUrl: null,
          submittedAt: null,
        },
      },
      examinerEvaluations: {
        ketuaPenguji: createEmptyExaminerSlot(),
        penguji1: createEmptyExaminerSlot(),
        penguji2: createEmptyExaminerSlot(),
      },
    };
  };

  const registerNewStudent = (payload: RegisterStudentPayload) => {
    const newRecord = buildExamRecord(payload, exams.length + 1);
    if (payload.manuscriptFile) {
      newRecord.manuscript = {
        ...newRecord.manuscript,
        uploaded: true,
        fileName: payload.manuscriptFile.fileName,
        fileSize: payload.manuscriptFile.fileSize,
        uploadedAt: formatNowWib(),
        fileDataUrl: payload.manuscriptFile.fileDataUrl,
      };
    }
    setExams((prev) => [newRecord, ...prev]);
    setSelectedExamIdState(newRecord.id);
    setActiveSidangTabState(newRecord.examType);
    showToast(
      'Pendaftaran Mandiri Mahasiswa Berhasil',
      `Data ${payload.name} (Judul Skripsi, Pembimbing 1-2${payload.manuscriptFile ? ', & Naskah Word' : ''}) otomatis tersinkronisasi ke Admin, Panitera, dan Pembimbing!`
    );
  };

  const updateStudentRegistration = (examId: string, payload: RegisterStudentPayload) => {
    const now = formatNowWib();
    setExams((prev) =>
      prev.map((exam) =>
        exam.id === examId
          ? {
              ...exam,
              isRegistered: true,
              registeredAt: exam.registeredAt || now,
              examType: payload.examType,
              pembimbing1Id: payload.pembimbing1Id,
              pembimbing2Id: payload.pembimbing2Id,
              student: {
                ...exam.student,
                prodi: exam.student.prodi || SPECIAL_PRODI,
                thesisTitle: payload.thesisTitle,
                whatsappNumber:
                  payload.whatsappNumber !== undefined
                    ? payload.whatsappNumber.trim()
                    : exam.student.whatsappNumber || '',
                email:
                  payload.email !== undefined
                    ? payload.email.trim()
                    : exam.student.email || '',
              },
              ...(payload.manuscriptFile
                ? {
                    manuscript: {
                      ...exam.manuscript,
                      uploaded: true,
                      fileName: payload.manuscriptFile.fileName,
                      fileSize: payload.manuscriptFile.fileSize,
                      uploadedAt: now,
                      fileDataUrl: payload.manuscriptFile.fileDataUrl,
                    },
                  }
                : {}),
            }
          : exam
      )
    );
    if (examId === selectedExamId) {
      setActiveSidangTabState(payload.examType);
    }
    showToast(
      'Pendaftaran Ujian Disimpan & Tersinkronisasi',
      'Jenis sidang, judul skripsi, pembimbing, dan berkas naskah telah diperbarui ke seluruh panel terkait.'
    );
  };

  const updateStudentPhoto = (
    examId: string,
    payload: { photoUrl: string; fileName: string; fileSize: string }
  ) => {
    setExams((prev) =>
      prev.map((exam) =>
        exam.id === examId
          ? {
              ...exam,
              student: {
                ...exam.student,
                photoUrl: payload.photoUrl,
                photoVerified: true,
                photoFileName: payload.fileName,
                photoFileSize: payload.fileSize,
              },
            }
          : exam
      )
    );
    showToast(
      'Pas Foto Ujian Disimpan',
      'Pas foto berlatar merah dengan jas almamater otomatis tampil di Kartu Ujian dan Berita Acara.'
    );
  };

  const updateScheduleAndPlotting = (
    examId: string,
    payload: {
      examType?: ExamType;
      schedule: ExamSchedule;
      pembimbing1Id: string;
      pembimbing2Id: string;
      ketuaPengujiId: string;
      penguji1Id: string;
      penguji2Id: string;
    }
  ): boolean => {
    const targetExam = exams.find((e) => e.id === examId);
    if (!targetExam) return false;

    const conflicts = validateSingleScheduleConflicts(
      {
        examId,
        studentNim: targetExam.student.nim,
        studentName: targetExam.student.name,
        examType: payload.examType ?? targetExam.examType,
        dateStr: payload.schedule.date,
        timeStr: payload.schedule.time,
        room: payload.schedule.room,
        pembimbing1Id: payload.pembimbing1Id,
        pembimbing2Id: payload.pembimbing2Id,
        ketuaPengujiId: payload.ketuaPengujiId,
        penguji1Id: payload.penguji1Id,
        penguji2Id: payload.penguji2Id,
      },
      exams,
      lecturers,
      examId
    );

    if (conflicts.length > 0) {
      showToast(
        'Jadwal Ditolak: Terdeteksi Bentrok Dosen',
        conflicts[0].message,
        'warning'
      );
      return false;
    }

    setExams((prev) =>
      prev.map((exam) =>
        exam.id === examId
          ? {
              ...exam,
              ...(payload.examType ? { examType: payload.examType } : {}),
              schedule: { ...payload.schedule, isScheduled: true },
              pembimbing1Id: payload.pembimbing1Id,
              pembimbing2Id: payload.pembimbing2Id,
              ketuaPengujiId: payload.ketuaPengujiId,
              penguji1Id: payload.penguji1Id,
              penguji2Id: payload.penguji2Id,
            }
          : exam
      )
    );
    enqueueD4Mutation({
      collection: EXPOSE_PB_COLLECTIONS.D4.schedules,
      storageCategory: 'schedules',
      entityType: 'plotting',
      entityId: examId,
      payload: {
        exam_id: examId,
        exam_type: payload.examType ?? null,
        schedule: { ...payload.schedule, isScheduled: true },
        pembimbing1_id: payload.pembimbing1Id,
        pembimbing2_id: payload.pembimbing2Id,
        ketua_penguji_id: payload.ketuaPengujiId,
        penguji1_id: payload.penguji1Id,
        penguji2_id: payload.penguji2Id,
      },
    });
    showToast(
      'Jadwal & Plotting Dosen/Panitera Tersimpan',
      'Jadwal ujian, Panitera bertugas, serta Tim Penguji dan Pembimbing otomatis tersinkronisasi ke seluruh peran.'
    );
    return true;
  };

  const applyBulkScheduleAndPlotting = (
    updates: BulkScheduleUpdateItem[]
  ): { appliedCount: number } => {
    if (updates.length === 0) return { appliedCount: 0 };

    const updateMap = new Map(updates.map((u) => [u.examId, u]));
    let appliedCount = 0;

    setExams((prev) =>
      prev.map((exam) => {
        const u = updateMap.get(exam.id);
        if (!u) return exam;
        appliedCount += 1;
        return {
          ...exam,
          examType: u.examType,
          schedule: {
            ...exam.schedule,
            isScheduled: true,
            date: u.date,
            time: u.time,
            room: u.room,
            paniteraId: u.paniteraId,
          },
          pembimbing1Id: u.pembimbing1Id,
          pembimbing2Id: u.pembimbing2Id,
          ketuaPengujiId: u.ketuaPengujiId,
          penguji1Id: u.penguji1Id,
          penguji2Id: u.penguji2Id,
        };
      })
    );

    if (appliedCount > 0) {
      updates.forEach((u) => {
        enqueueD4Mutation({
          collection: EXPOSE_PB_COLLECTIONS.D4.schedules,
          storageCategory: 'schedules',
          entityType: 'bulk_plotting',
          entityId: u.examId,
          payload: {
            exam_id: u.examId,
            exam_type: u.examType,
            date: u.date,
            time: u.time,
            room: u.room,
            panitera_id: u.paniteraId,
            pembimbing1_id: u.pembimbing1Id,
            pembimbing2_id: u.pembimbing2Id,
            ketua_penguji_id: u.ketuaPengujiId,
            penguji1_id: u.penguji1Id,
            penguji2_id: u.penguji2Id,
          },
        });
      });
      showToast(
        `Plotting Massal Diterapkan (${appliedCount} Jadwal)`,
        'Daftar jadwal Admin, Panitera (Tugas Saya), Penguji, Pembimbing, Mahasiswa, dan Monitoring Sidang D IV telah disinkronkan.',
        'success'
      );
    }

    return { appliedCount };
  };

  const issueInvitation = (examId: string) => {
    setExams((prev) =>
      prev.map((exam) =>
        exam.id === examId
          ? {
              ...exam,
              schedule: { ...exam.schedule, invitationIssued: true },
            }
          : exam
      )
    );
    openDocumentPreview('undangan', examId);
    showToast(
      'Undangan Menguji Siap Dicetak',
      'Surat Undangan resmi berlogo Kemenkes Poltekkes Semarang telah diterbitkan.'
    );
  };

  const updateBeritaAcaraNumber = (examId: string, beritaAcaraNumber: string) => {
    const targetExam = exams.find((e) => e.id === examId);
    if (!targetExam) return;
    const isPaniteraMode =
      (authSession && !authSession.isAdmin && authSession.role === 'panitera') ||
      (authSession?.isAdmin && activeRole === 'panitera');
    if (
      isPaniteraMode &&
      targetExam.schedule.paniteraId &&
      targetExam.schedule.paniteraId !== activePaniteraId
    ) {
      showToast(
        'Akses Edit Terkunci',
        'Anda hanya dapat mengedit data peserta yang di-plot ke Panitera Anda.',
        'warning'
      );
      return;
    }

    setExams((prev) =>
      prev.map((exam) =>
        exam.id === examId
          ? {
              ...exam,
              schedule: { ...exam.schedule, beritaAcaraNumber },
            }
          : exam
      )
    );
    enqueueD4Mutation({
      collection: EXPOSE_PB_COLLECTIONS.D4.minutes,
      storageCategory: 'documents',
      entityType: 'berita_acara',
      entityId: examId,
      payload: {
        exam_id: examId,
        berita_acara_number: beritaAcaraNumber,
      },
    });
  };

  const uploadManuscript = (
    examId: string,
    fileName: string,
    fileSize: string,
    fileDataUrl?: string
  ) => {
    const uploadedAt = formatNowWib();
    setExams((prev) =>
      prev.map((exam) =>
        exam.id === examId
          ? {
              ...exam,
              manuscript: {
                ...exam.manuscript,
                uploaded: true,
                fileName,
                fileSize,
                uploadedAt,
                fileDataUrl,
              },
            }
          : exam
      )
    );
    showToast(
      'File Word Berhasil Diunggah',
      `Berkas "${fileName}" telah dikirim ke akun Penguji untuk diunduh dan dikoreksi.`
    );
  };

  const uploadCorrectionFile = (
    examId: string,
    slot: ExaminerSlot,
    payload: {
      fileName: string;
      fileSize: string;
      fileDataUrl?: string;
      notes?: string;
    }
  ) => {
    const uploadedAt = formatNowWib();
    setExams((prev) =>
      prev.map((exam) =>
        exam.id === examId
          ? {
              ...exam,
              examinerEvaluations: {
                ...exam.examinerEvaluations,
                [slot]: {
                  ...exam.examinerEvaluations[slot],
                  correctionFile: {
                    uploaded: true,
                    fileName: payload.fileName,
                    fileSize: payload.fileSize,
                    uploadedAt,
                    fileDataUrl: payload.fileDataUrl,
                    notes: payload.notes,
                  },
                },
              },
            }
          : exam
      )
    );
    showToast(
      `File Koreksi ${EXAMINER_SLOT_LABEL[slot]} Diunggah`,
      `Berkas "${payload.fileName}" otomatis tersedia untuk diunduh di menu Mahasiswa.`
    );
  };

  const verifySlotOwnership = (examId: string, lecturerIdKey: keyof ExamRecord): boolean => {
    if (!authSession) return true;
    const exam = exams.find((e) => e.id === examId);
    if (!exam) return false;
    const currentEffectiveRole = authSession.isAdmin ? activeRole : authSession.role;
    if (currentEffectiveRole === 'panitera') {
      const targetPanId = authSession.isAdmin ? activePaniteraId : authSession.paniteraId;
      if (exam.schedule.paniteraId && exam.schedule.paniteraId !== targetPanId) {
        showToast(
          'Akses Panitera Terbatas',
          'Anda hanya dapat membantu mengisi nilai untuk peserta yang dijadwalkan pada tugas Panitera Anda.',
          'warning'
        );
        return false;
      }
      return true;
    }
    if (authSession.isAdmin) return true;
    const assignedLecturerId = exam[lecturerIdKey] as string;
    const assignedLecturer = lecturers.find((l) => l.id === assignedLecturerId);
    if (!assignedLecturer || assignedLecturer.nip !== authSession.identifier) {
      showToast(
        'Akses Ditolak',
        'Anda hanya dapat mengisi penilaian dan TTD pada akun serta slot tugas Anda sendiri.',
        'warning'
      );
      return false;
    }
    return true;
  };

  const saveGuidanceEvaluation = (
    examId: string,
    slot: SupervisorSlot,
    evaluation: SupervisorEvaluation
  ) => {
    if (!verifySlotOwnership(examId, slot === 'pembimbing1' ? 'pembimbing1Id' : 'pembimbing2Id')) {
      return;
    }
    const submittedAt = formatNowWib();
    setExams((prev) =>
      prev.map((exam) =>
        exam.id === examId
          ? {
              ...exam,
              guidanceScores: {
                ...exam.guidanceScores,
                [slot]: {
                  ...evaluation,
                  submitted: true,
                  submittedAt,
                },
              },
            }
          : exam
      )
    );
    enqueueD4Mutation({
      collection: EXPOSE_PB_COLLECTIONS.D4.scores,
      storageCategory: 'documents',
      entityType: 'score',
      entityId: `${examId}_guidance_${slot}`,
      payload: {
        exam_id: examId,
        stage: 'guidance',
        slot,
        submitted_at: submittedAt,
        score_payload: evaluation,
      },
    });
    showToast(
      `Nilai ${slot === 'pembimbing1' ? 'Pembimbing 1' : 'Pembimbing 2'} Tersimpan`,
      'Nilai bimbingan otomatis terkirim ke halaman Penguji dan rekapitulasi Berita Acara.'
    );
  };

  const saveProposalEvaluation = (
    examId: string,
    slot: ExaminerSlot,
    evaluation: ProposalEvaluation
  ) => {
    const key =
      slot === 'ketuaPenguji'
        ? 'ketuaPengujiId'
        : slot === 'penguji1'
          ? 'penguji1Id'
          : 'penguji2Id';
    if (!verifySlotOwnership(examId, key)) return;
    const submittedAt = formatNowWib();
    const nowMs = Date.now();
    const targetExam = exams.find((e) => e.id === examId);
    const curActual = targetExam
      ? resolveExamActualDuration(targetExam, examTimers[examId])
      : createDefaultExamActualDuration();
    const shouldLockProposal =
      slot === 'ketuaPenguji' &&
      evaluation.status === 'Diterima (Dapat Diteruskan)' &&
      (curActual.status === 'running' || curActual.status === 'paused');
    const lockedActual = shouldLockProposal
      ? lockExamActualDuration(curActual, nowMs, 'proposal_disetujui')
      : null;

    setExams((prev) =>
      prev.map((exam) => {
        if (exam.id !== examId) return exam;
        const syncedRevisionDays =
          slot === 'ketuaPenguji'
            ? evaluation.revisionDays
            : exam.examinerEvaluations.ketuaPenguji.proposal.revisionDays;
        return {
          ...exam,
          examinerEvaluations: {
            ketuaPenguji: {
              ...exam.examinerEvaluations.ketuaPenguji,
              proposal:
                slot === 'ketuaPenguji'
                  ? {
                      ...evaluation,
                      revisionDays: syncedRevisionDays,
                      submitted: true,
                      submittedAt,
                    }
                  : exam.examinerEvaluations.ketuaPenguji.proposal,
            },
            penguji1: {
              ...exam.examinerEvaluations.penguji1,
              proposal:
                slot === 'penguji1'
                  ? {
                      ...evaluation,
                      revisionDays: syncedRevisionDays,
                      submitted: true,
                      submittedAt,
                    }
                  : {
                      ...exam.examinerEvaluations.penguji1.proposal,
                      revisionDays: syncedRevisionDays,
                    },
            },
            penguji2: {
              ...exam.examinerEvaluations.penguji2,
              proposal:
                slot === 'penguji2'
                  ? {
                      ...evaluation,
                      revisionDays: syncedRevisionDays,
                      submitted: true,
                      submittedAt,
                    }
                  : {
                      ...exam.examinerEvaluations.penguji2.proposal,
                      revisionDays: syncedRevisionDays,
                    },
            },
          },
          ...(lockedActual ? { actualDuration: lockedActual } : {}),
        };
      })
    );

    if (lockedActual) {
      setExamTimers((prev) => {
        const cur = getOrCreateTimer(prev, examId);
        return {
          ...prev,
          [examId]: {
            ...cur,
            actualDuration: lockedActual,
            updatedAtEpochMs: nowMs,
          },
        };
      });
    }

    enqueueD4Mutation({
      collection: EXPOSE_PB_COLLECTIONS.D4.scores,
      storageCategory: 'documents',
      entityType: 'score',
      entityId: `${examId}_proposal_${slot}`,
      payload: {
        exam_id: examId,
        stage: 'proposal',
        slot,
        submitted_at: submittedAt,
        status: evaluation.status,
      },
    });
    if (slot === 'ketuaPenguji') {
      enqueueD4Mutation({
        collection: EXPOSE_PB_COLLECTIONS.D4.revisions,
        storageCategory: 'documents',
        entityType: 'revision',
        entityId: `${examId}_proposal`,
        payload: {
          exam_id: examId,
          stage: 'proposal',
          revision_days: evaluation.revisionDays,
          status: evaluation.status,
          updated_by: 'ketuaPenguji',
          submitted_at: submittedAt,
        },
      });
    }

    showToast(
      `Evaluasi Proposal (${EXAMINER_SLOT_LABEL[slot]}) Disimpan`,
      lockedActual && lockedActual.finalDurationSeconds !== null
        ? `Judul disetujui. Durasi sidang otomatis terkunci pada ${formatTimerClock(
            lockedActual.finalDurationSeconds
          )} dan tercatat di rekapitulasi Admin.`
        : 'Catatan revisi, status kelulusan, dan tanda tangan telah masuk ke Berita Acara.'
    );
  };

  const saveSkripsiEvaluation = (
    examId: string,
    slot: ExaminerSlot,
    evaluation: SkripsiEvaluation
  ) => {
    const key =
      slot === 'ketuaPenguji'
        ? 'ketuaPengujiId'
        : slot === 'penguji1'
          ? 'penguji1Id'
          : 'penguji2Id';
    if (!verifySlotOwnership(examId, key)) return;
    const submittedAt = formatNowWib();
    const nowMs = Date.now();
    const targetExam = exams.find((e) => e.id === examId);
    const allThreeSubmitted = targetExam
      ? (['ketuaPenguji', 'penguji1', 'penguji2'] as ExaminerSlot[]).every((s) =>
          s === slot ? true : targetExam.examinerEvaluations[s].skripsi.submitted
        )
      : false;
    const curActual = targetExam
      ? resolveExamActualDuration(targetExam, examTimers[examId])
      : createDefaultExamActualDuration();
    const shouldLockSkripsi =
      allThreeSubmitted &&
      (curActual.status === 'running' || curActual.status === 'paused');
    const lockedActual = shouldLockSkripsi
      ? lockExamActualDuration(curActual, nowMs, 'skripsi_3_penguji')
      : null;

    setExams((prev) =>
      prev.map((exam) => {
        if (exam.id !== examId) return exam;
        const syncedRevisionDays =
          slot === 'ketuaPenguji'
            ? evaluation.revisionDays
            : exam.examinerEvaluations.ketuaPenguji.skripsi.revisionDays;
        return {
          ...exam,
          examinerEvaluations: {
            ketuaPenguji: {
              ...exam.examinerEvaluations.ketuaPenguji,
              skripsi:
                slot === 'ketuaPenguji'
                  ? {
                      ...evaluation,
                      revisionDays: syncedRevisionDays,
                      submitted: true,
                      submittedAt,
                    }
                  : exam.examinerEvaluations.ketuaPenguji.skripsi,
            },
            penguji1: {
              ...exam.examinerEvaluations.penguji1,
              skripsi:
                slot === 'penguji1'
                  ? {
                      ...evaluation,
                      revisionDays: syncedRevisionDays,
                      submitted: true,
                      submittedAt,
                    }
                  : {
                      ...exam.examinerEvaluations.penguji1.skripsi,
                      revisionDays: syncedRevisionDays,
                    },
            },
            penguji2: {
              ...exam.examinerEvaluations.penguji2,
              skripsi:
                slot === 'penguji2'
                  ? {
                      ...evaluation,
                      revisionDays: syncedRevisionDays,
                      submitted: true,
                      submittedAt,
                    }
                  : {
                      ...exam.examinerEvaluations.penguji2.skripsi,
                      revisionDays: syncedRevisionDays,
                    },
            },
          },
          ...(lockedActual ? { actualDuration: lockedActual } : {}),
        };
      })
    );

    if (lockedActual) {
      setExamTimers((prev) => {
        const cur = getOrCreateTimer(prev, examId);
        return {
          ...prev,
          [examId]: {
            ...cur,
            actualDuration: lockedActual,
            updatedAtEpochMs: nowMs,
          },
        };
      });
    }

    enqueueD4Mutation({
      collection: EXPOSE_PB_COLLECTIONS.D4.scores,
      storageCategory: 'documents',
      entityType: 'score',
      entityId: `${examId}_skripsi_${slot}`,
      payload: {
        exam_id: examId,
        stage: 'skripsi',
        slot,
        submitted_at: submittedAt,
        status: evaluation.status,
      },
    });
    if (slot === 'ketuaPenguji') {
      enqueueD4Mutation({
        collection: EXPOSE_PB_COLLECTIONS.D4.revisions,
        storageCategory: 'documents',
        entityType: 'revision',
        entityId: `${examId}_skripsi`,
        payload: {
          exam_id: examId,
          stage: 'skripsi',
          revision_days: evaluation.revisionDays,
          status: evaluation.status,
          updated_by: 'ketuaPenguji',
          submitted_at: submittedAt,
        },
      });
    }

    showToast(
      `Nilai & Revisi Skripsi (${EXAMINER_SLOT_LABEL[slot]}) Disimpan`,
      lockedActual && lockedActual.finalDurationSeconds !== null
        ? `Ketiga penguji telah menyelesaikan penilaian. Durasi sidang otomatis terkunci pada ${formatTimerClock(
            lockedActual.finalDurationSeconds
          )} dan tercatat di rekapitulasi Admin.`
        : 'Nilai ujian telah digabungkan dengan nilai bimbingan & dewan penguji untuk Berita Acara.'
    );
  };

  const setExamTypeForExam = (examId: string, examType: ExamType) => {
    setExams((prev) =>
      prev.map((exam) => (exam.id === examId ? { ...exam, examType } : exam))
    );
    if (examId === selectedExamId) {
      setActiveSidangTabState(examType);
    }
  };

  // --- ADMIN ACCOUNT MANAGEMENT ACTIONS ---
  const addStudentAccount = (input: AdminNewStudentInput) => {
    const newRecord = buildExamRecord(
      {
        name: input.name,
        nim: input.nim,
        prodi: SPECIAL_PRODI,
        kelas: input.kelas,
        semester: input.semester,
        academicYear: input.academicYear,
        examType: 'Proposal',
        thesisTitle: input.thesisTitle?.trim() || 'Belum mengisi judul Skripsi',
        pembimbing1Id: '',
        pembimbing2Id: '',
        password: input.password,
      },
      exams.length + 1
    );
    setExams((prev) => [newRecord, ...prev]);
    if (!selectedExamId) {
      setSelectedExamIdState(newRecord.id);
      setActiveSidangTabState(newRecord.examType);
    }
    showToast(
      'Akun Mahasiswa Ditambahkan',
      `${input.name} (${input.nim} · Kelas ${input.kelas}) telah terdaftar di sistem dengan slot Pembimbing & Penguji belum di-plot.`
    );
  };

  const bulkAddStudents = (inputs: AdminNewStudentInput[]) => {
    if (inputs.length === 0) return;
    const created = inputs.map((inp, idx) =>
      buildExamRecord(
        {
          name: inp.name,
          nim: inp.nim,
          prodi: SPECIAL_PRODI,
          kelas: inp.kelas,
          semester: inp.semester,
          academicYear: inp.academicYear,
          examType: 'Proposal',
          thesisTitle: inp.thesisTitle?.trim() || 'Belum mengisi judul Skripsi',
          pembimbing1Id: '',
          pembimbing2Id: '',
          password: inp.password,
        },
        exams.length + idx + 1
      )
    );
    setExams((prev) => [...created, ...prev]);
    if (!selectedExamId && created[0]) {
      setSelectedExamIdState(created[0].id);
      setActiveSidangTabState(created[0].examType);
    }
    const customPassCount = created.filter((e) => Boolean(e.student.password)).length;
    showToast(
      'Import Massal Mahasiswa Berhasil',
      `${created.length} akun mahasiswa baru telah ditambahkan${
        customPassCount > 0 ? ` (${customPassCount} akun dengan password dari Excel).` : '.'
      }`
    );
  };

  const deleteStudentAccount = (examId: string) => {
    const target = exams.find((e) => e.id === examId);
    const remaining = exams.filter((e) => e.id !== examId);
    setExams(remaining);
    if (selectedExamId === examId) {
      setSelectedExamIdState(remaining[0]?.id ?? '');
      if (remaining[0]) {
        setActiveSidangTabState(remaining[0].examType);
      }
    }
    showToast(
      'Akun Mahasiswa Dihapus',
      `Data ${target?.student.name ?? 'mahasiswa'} telah dihapus dari daftar.`,
      'info'
    );
  };

  const addLecturerAccount = (input: Omit<Lecturer, 'id'>) => {
    const cleanPassword = input.password?.trim();
    const newLec: Lecturer = {
      ...input,
      ...(cleanPassword ? { password: cleanPassword } : { password: undefined }),
      id: `lec-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    };
    setLecturers((prev) => [...prev, newLec]);
    if (!activePengujiId) setActivePengujiId(newLec.id);
    if (!activePembimbingId) setActivePembimbingId(newLec.id);
    showToast(
      'Akun Dosen Ditambahkan',
      `${newLec.name} (NIP. ${newLec.nip}) kini tersedia di daftar Pembimbing/Penguji.`
    );
  };

  const bulkAddLecturers = (inputs: Omit<Lecturer, 'id'>[]) => {
    if (inputs.length === 0) return;
    const created: Lecturer[] = inputs.map((inp, idx) => {
      const cleanPassword = inp.password?.trim();
      return {
        ...inp,
        ...(cleanPassword ? { password: cleanPassword } : { password: undefined }),
        id: `lec-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      };
    });
    setLecturers((prev) => [...prev, ...created]);
    if (!activePengujiId && created[0]) setActivePengujiId(created[0].id);
    if (!activePembimbingId && created[0]) setActivePembimbingId(created[0].id);
    const customPassCount = created.filter((l) => Boolean(l.password)).length;
    showToast(
      'Import Massal Dosen Berhasil',
      `${created.length} akun dosen baru telah ditambahkan ke data master${
        customPassCount > 0 ? ` (${customPassCount} akun dengan password dari Excel).` : '.'
      }`
    );
  };

  const deleteLecturerAccount = (lecturerId: string) => {
    const target = lecturers.find((l) => l.id === lecturerId);
    const remaining = lecturers.filter((l) => l.id !== lecturerId);
    setLecturers(remaining);
    if (activePengujiId === lecturerId) setActivePengujiId(remaining[0]?.id ?? '');
    if (activePembimbingId === lecturerId) setActivePembimbingId(remaining[0]?.id ?? '');
    showToast(
      'Akun Dosen Dihapus',
      `Data ${target?.name ?? 'dosen'} telah dihapus dari daftar.`,
      'info'
    );
  };

  const addPaniteraAccount = (input: Omit<PaniteraOfficer, 'id'>) => {
    const cleanPassword = input.password?.trim();
    const newPan: PaniteraOfficer = {
      ...input,
      ...(cleanPassword ? { password: cleanPassword } : { password: undefined }),
      id: `pan-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    };
    setPaniteras((prev) => [...prev, newPan]);
    if (!activePaniteraId) setActivePaniteraId(newPan.id);
    showToast(
      'Akun Panitera Ditambahkan',
      `${newPan.name} (NIP/ID. ${newPan.nip}) telah ditambahkan ke daftar Panitera.`
    );
  };

  const bulkAddPaniteras = (inputs: Omit<PaniteraOfficer, 'id'>[]) => {
    if (inputs.length === 0) return;
    const created: PaniteraOfficer[] = inputs.map((inp, idx) => {
      const cleanPassword = inp.password?.trim();
      return {
        ...inp,
        ...(cleanPassword ? { password: cleanPassword } : { password: undefined }),
        id: `pan-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      };
    });
    setPaniteras((prev) => [...prev, ...created]);
    if (!activePaniteraId && created[0]) setActivePaniteraId(created[0].id);
    const customPassCount = created.filter((p) => Boolean(p.password)).length;
    showToast(
      'Import Massal Panitera Berhasil',
      `${created.length} akun Panitera baru telah ditambahkan${
        customPassCount > 0 ? ` (${customPassCount} akun dengan password dari Excel).` : '.'
      }`
    );
  };

  const deletePaniteraAccount = (paniteraId: string) => {
    const target = paniteras.find((p) => p.id === paniteraId);
    const remaining = paniteras.filter((p) => p.id !== paniteraId);
    setPaniteras(remaining);
    if (activePaniteraId === paniteraId) setActivePaniteraId(remaining[0]?.id ?? '');
    showToast(
      'Akun Panitera Dihapus',
      `Data ${target?.name ?? 'panitera'} telah dihapus dari daftar.`,
      'info'
    );
  };

  const updateAccountPassword = (
    targetType: 'mahasiswa' | 'dosen' | 'panitera',
    id: string,
    newPassword: string
  ) => {
    const trimmed = newPassword.trim();
    if (!trimmed) return;
    let targetName = '';
    if (targetType === 'mahasiswa') {
      targetName = exams.find((e) => e.id === id)?.student.name ?? 'Mahasiswa';
      setExams((prev) =>
        prev.map((e) =>
          e.id === id ? { ...e, student: { ...e.student, password: trimmed } } : e
        )
      );
    } else if (targetType === 'dosen') {
      targetName = lecturers.find((l) => l.id === id)?.name ?? 'Dosen';
      setLecturers((prev) =>
        prev.map((l) => (l.id === id ? { ...l, password: trimmed } : l))
      );
    } else {
      targetName = paniteras.find((p) => p.id === id)?.name ?? 'Panitera';
      setPaniteras((prev) =>
        prev.map((p) => (p.id === id ? { ...p, password: trimmed } : p))
      );
    }
    showToast(
      'Password Berhasil Diperbarui',
      `Password baru untuk akun ${targetName} telah disimpan dan langsung berlaku.`
    );
  };

  const toggleAccountActive = (
    targetType: 'mahasiswa' | 'dosen' | 'panitera',
    id: string
  ) => {
    if (targetType === 'mahasiswa') {
      const target = exams.find((e) => e.id === id);
      const nextActive = target?.student.isActive === false;
      setExams((prev) =>
        prev.map((e) =>
          e.id === id ? { ...e, student: { ...e.student, isActive: nextActive } } : e
        )
      );
      showToast(
        nextActive ? 'Akun Diaktifkan' : 'Akun Dinonaktifkan',
        `Akun mahasiswa ${target?.student.name ?? ''} kini ${nextActive ? 'aktif' : 'nonaktif'}.`,
        'info'
      );
    } else if (targetType === 'dosen') {
      const target = lecturers.find((l) => l.id === id);
      const nextActive = target?.isActive === false;
      setLecturers((prev) =>
        prev.map((l) => (l.id === id ? { ...l, isActive: nextActive } : l))
      );
      showToast(
        nextActive ? 'Akun Diaktifkan' : 'Akun Dinonaktifkan',
        `Akun dosen ${target?.name ?? ''} kini ${nextActive ? 'aktif' : 'nonaktif'}.`,
        'info'
      );
    } else {
      const target = paniteras.find((p) => p.id === id);
      const nextActive = target?.isActive === false;
      setPaniteras((prev) =>
        prev.map((p) => (p.id === id ? { ...p, isActive: nextActive } : p))
      );
      showToast(
        nextActive ? 'Akun Diaktifkan' : 'Akun Dinonaktifkan',
        `Akun panitera ${target?.name ?? ''} kini ${nextActive ? 'aktif' : 'nonaktif'}.`,
        'info'
      );
    }
  };

  const syncD4Now = useCallback(() => {
    try {
      const t0 = performance.now();
      const payload: PersistedState = { exams, lecturers, paniteras, kaprodiConfig };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      localStorage.setItem(TIMERS_STORAGE_KEY, JSON.stringify(examTimers));
      localStorage.setItem(USER_SIGNATURES_KEY, JSON.stringify(userSignatures));
      syncChannelRef.current?.postMessage({ type: 'state', payload });
      syncChannelRef.current?.postMessage({ type: 'timers', payload: examTimers });
      syncChannelRef.current?.postMessage({ type: 'signatures', payload: userSignatures });
      const latency = Math.max(1, Math.round(performance.now() - t0));
      setLastSyncLatencyMs(latency);
      setLastSyncedAt(formatNowWib());
      setStorageBytesUsed(measureD4StorageBytes());
      enqueueD4Mutation({
        collection: EXPOSE_PB_COLLECTIONS.D4.schedules,
        storageCategory: 'backups',
        entityType: 'snapshot',
        entityId: 'd4_latest_snapshot',
        payload: {
          exams_count: exams.length,
          lecturers_count: lecturers.length,
          paniteras_count: paniteras.length,
          signatures_count: Object.keys(userSignatures).length,
          synced_at: formatNowWib(),
        },
      });
      void replayExposeQueue('d4').catch(() => {
        // Tetap aman di antrean lokal
      });
      showToast(
        'Data D IV Tersinkronisasi',
        `Seluruh data, jadwal, dan timer D IV berhasil disimpan (${latency} ms).`
      );
    } catch {
      showToast('Gagal Sinkronisasi', 'Penyimpanan browser penuh atau dibatasi.', 'warning');
    }
  }, [exams, lecturers, paniteras, kaprodiConfig, examTimers, userSignatures, showToast]);

  const reloadD4FromStorage = useCallback(() => {
    try {
      const t0 = performance.now();
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedState>;
        if (
          Array.isArray(parsed.exams) &&
          Array.isArray(parsed.lecturers) &&
          Array.isArray(parsed.paniteras)
        ) {
          const normExams = normalizeExams(parsed.exams);
          setExams(normExams);
          setLecturers(parsed.lecturers);
          setPaniteras(parsed.paniteras);
          setKaprodiConfig(parsed.kaprodiConfig || DEFAULT_KAPRODI_CONFIG);
          setSelectedExamIdState((prev) =>
            normExams.some((e) => e.id === prev) ? prev : normExams[0]?.id ?? ''
          );
          setActivePaniteraId((prev) =>
            parsed.paniteras!.some((p) => p.id === prev) ? prev : parsed.paniteras![0]?.id ?? ''
          );
          setActivePengujiId((prev) =>
            parsed.lecturers!.some((l) => l.id === prev) ? prev : parsed.lecturers![0]?.id ?? ''
          );
          setActivePembimbingId((prev) =>
            parsed.lecturers!.some((l) => l.id === prev) ? prev : parsed.lecturers![0]?.id ?? ''
          );
        }
      }
      setExamTimers(loadInitialTimers());
      setUserSignatures(loadInitialUserSignatures());
      const latency = Math.max(1, Math.round(performance.now() - t0));
      setLastSyncLatencyMs(latency);
      setLastSyncedAt(formatNowWib());
      setStorageBytesUsed(measureD4StorageBytes());
      recordPocketBaseRead(1);
      showToast(
        'Data Dimuat Ulang',
        `State D IV berhasil disegarkan dari penyimpanan lokal (${latency} ms).`,
        'info'
      );
    } catch {
      showToast('Gagal Memuat Ulang', 'Terjadi kesalahan membaca penyimpanan lokal.', 'warning');
    }
  }, [showToast]);

  const resetD4ToEmpty = useCallback(() => {
    const t0 = performance.now();
    const emptyState: PersistedState = createEmptyD4State();
    try {
      localStorage.setItem(D4_CLEAN_INIT_FLAG_KEY, '1');
      localStorage.removeItem(D4_REALISTIC_SEED_FLAG_KEY);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(emptyState));
      localStorage.setItem(TIMERS_STORAGE_KEY, JSON.stringify({}));
      localStorage.setItem(USER_SIGNATURES_KEY, JSON.stringify({}));
      syncChannelRef.current?.postMessage({ type: 'state', payload: emptyState });
      syncChannelRef.current?.postMessage({ type: 'timers', payload: {} });
      syncChannelRef.current?.postMessage({ type: 'signatures', payload: {} });
    } catch {
      // Ignore storage quota issues
    }
    setExams([]);
    setLecturers([]);
    setPaniteras([]);
    setKaprodiConfig(DEFAULT_KAPRODI_CONFIG);
    setExamTimers({});
    setUserSignatures({});
    setSelectedExamIdState('');
    setActivePaniteraId('');
    setActivePengujiId('');
    setActivePembimbingId('');
    setLastSyncLatencyMs(Math.max(1, Math.round(performance.now() - t0)));
    setLastSyncedAt(formatNowWib());
    setStorageBytesUsed(measureD4StorageBytes());
    // Kunci reset hanya pada namespace D IV (antrean & metrik D III serta OSCE tidak tersentuh)
    resetD4PocketBaseMetrics();
    showToast(
      'Data D IV Direset',
      'Seluruh data transaksi, antrean sinkronisasi, dan akun non-Admin D IV telah dikosongkan. Data D III dan koleksi OSCE tetap aman.',
      'warning'
    );
  }, [showToast]);

  const enterAdminWorkspace = useCallback(
    (
      adminDisplayName = SYSTEM_ADMIN.name,
      identifier = SYSTEM_ADMIN.nip,
      username = 'admin'
    ) => {
      const session: AuthSession = {
        username,
        role: 'admin',
        isAdmin: true,
        displayName: adminDisplayName,
        identifier,
        programLevel: 'D4',
      };
      setAuthSession(session);
      setLandingProgramGate('D4');
      setActiveRoleState('admin');
      showToast('Masuk Ruang Kerja D IV', `Anda masuk sebagai ${adminDisplayName}.`);
    },
    [showToast]
  );

  const saveUserSignature = (
    ownerNip: string,
    ownerName: string,
    signatureMode: 'draw' | 'upload',
    signatureDataUrl: string
  ): boolean => {
    if (authSession && !authSession.isAdmin && authSession.identifier !== ownerNip) {
      showToast(
        'Akses TTD Ditolak',
        'Setiap pengguna hanya dapat menggunakan dan menyimpan tanda tangan milik akunnya sendiri.',
        'warning'
      );
      return false;
    }
    const updatedAt = formatNowWib();
    setUserSignatures((prev) => ({
      ...prev,
      [ownerNip]: {
        ownerNip,
        ownerName,
        signatureMode,
        signatureDataUrl,
        updatedAt,
      },
    }));
    enqueueD4Mutation({
      collection: EXPOSE_PB_COLLECTIONS.D4.users,
      storageCategory: 'signatures',
      entityType: 'signature',
      entityId: ownerNip,
      payload: {
        owner_nip: ownerNip,
        owner_name: ownerName,
        signature_mode: signatureMode,
        has_signature: Boolean(signatureDataUrl),
        updated_at: updatedAt,
      },
    });
    return true;
  };

  const clearUserSignature = (ownerNip: string) => {
    if (authSession && !authSession.isAdmin && authSession.identifier !== ownerNip) {
      return;
    }
    setUserSignatures((prev) => {
      const next = { ...prev };
      delete next[ownerNip];
      return next;
    });
  };

  const updateKaprodiConfig = (config: KaprodiConfig) => {
    setKaprodiConfig(config);
    showToast(
      'Pengaturan Kaprodi Disimpan',
      `${config.name} (NIP. ${config.nip}) ditetapkan sebagai Kaprodi untuk pengesahan Undangan Dosen Penguji.`
    );
  };

  const getOrCreateTimer = useCallback(
    (prev: Record<string, ExamTimerState>, examId: string): ExamTimerState => {
      const existing = prev[examId];
      if (existing && existing.segments) return existing;
      if (existing) return normalizeExamTimerState(examId, existing);
      return createDefaultExamTimerState(examId);
    },
    []
  );

  const syncTopLevelTimer = (
    examId: string,
    activeSegment: ExamTimerSegmentKey,
    segments: Record<ExamTimerSegmentKey, ExamTimerSegmentState>,
    nowMs: number,
    actualDuration?: ExamActualDuration
  ): ExamTimerState => {
    const seg = segments[activeSegment];
    return {
      examId,
      activeSegment,
      segments,
      durationSeconds: seg.durationSeconds,
      remainingSecondsAtPause: seg.remainingSecondsAtPause,
      status: seg.status,
      lastStartedEpochMs: seg.lastStartedEpochMs,
      alertDismissed: seg.alertDismissed,
      updatedAtEpochMs: nowMs,
      ...(actualDuration ? { actualDuration } : {}),
    };
  };

  const pauseAnyRunningSegments = (
    timer: ExamTimerState,
    exceptSegment: ExamTimerSegmentKey | null,
    nowMs: number
  ): Record<ExamTimerSegmentKey, ExamTimerSegmentState> => {
    const nextSegments = { ...timer.segments };
    for (const { key } of EXAM_TIMER_SEGMENTS) {
      if (key === exceptSegment) continue;
      const seg = nextSegments[key];
      if (seg.status === 'running') {
        const rem = computeTimerRemainingSeconds(timer, nowMs, key);
        nextSegments[key] = {
          ...seg,
          remainingSecondsAtPause: rem,
          status: rem <= 0 ? 'finished' : 'paused',
          lastStartedEpochMs: null,
          updatedAtEpochMs: nowMs,
        };
      }
    }
    return nextSegments;
  };

  const selectExamTimerSegment = useCallback(
    (examId: string, segment: ExamTimerSegmentKey) => {
      const now = Date.now();
      setExamTimers((prev) => {
        const cur = getOrCreateTimer(prev, examId);
        if (cur.activeSegment === segment) return prev;
        const nextSegments = pauseAnyRunningSegments(cur, segment, now);
        return {
          ...prev,
          [examId]: syncTopLevelTimer(examId, segment, nextSegments, now, cur.actualDuration),
        };
      });
    },
    [getOrCreateTimer]
  );

  const startExamTimer = useCallback(
    (examId: string, segment?: ExamTimerSegmentKey) => {
      const now = Date.now();
      const targetExam = examsRef.current.find((e) => e.id === examId);
      const existingTimer = getOrCreateTimer(examTimersRef.current, examId);
      const targetSeg = segment ?? existingTimer.activeSegment;
      const segState = existingTimer.segments[targetSeg];
      if (segState.status === 'running' && existingTimer.activeSegment === targetSeg) return;

      const curActual = resolveExamActualDuration(targetExam, existingTimer);
      let nextActual: ExamActualDuration = curActual;
      let actualTransitioned = false;

      if (curActual.status === 'idle' && targetSeg === 'presentasi') {
        nextActual = {
          status: 'running',
          startedAtEpochMs: now,
          lastResumedEpochMs: now,
          accumulatedSeconds: 0,
          endedAtEpochMs: null,
          finalDurationSeconds: null,
        };
        actualTransitioned = true;
      } else if (curActual.status === 'paused') {
        nextActual = {
          ...curActual,
          status: 'running',
          startedAtEpochMs: curActual.startedAtEpochMs ?? now,
          lastResumedEpochMs: now,
        };
        actualTransitioned = true;
      }

      setExamTimers((prev) => {
        const cur = getOrCreateTimer(prev, examId);
        const curSegKey = segment ?? cur.activeSegment;
        const curSegState = cur.segments[curSegKey];
        if (curSegState.status === 'running' && cur.activeSegment === curSegKey) return prev;

        const nextSegments = pauseAnyRunningSegments(cur, curSegKey, now);
        const rem =
          curSegState.status === 'finished'
            ? curSegState.durationSeconds
            : Math.max(1, curSegState.remainingSecondsAtPause || curSegState.durationSeconds);

        nextSegments[curSegKey] = {
          ...curSegState,
          remainingSecondsAtPause: rem,
          status: 'running',
          lastStartedEpochMs: now,
          alertDismissed: false,
          updatedAtEpochMs: now,
        };

        return {
          ...prev,
          [examId]: syncTopLevelTimer(
            examId,
            curSegKey,
            nextSegments,
            now,
            actualTransitioned ? nextActual : cur.actualDuration ?? nextActual
          ),
        };
      });

      if (actualTransitioned) {
        setExams((prev) =>
          prev.map((exam) =>
            exam.id === examId ? { ...exam, actualDuration: nextActual } : exam
          )
        );
      }
    },
    [getOrCreateTimer]
  );

  const pauseExamTimer = useCallback(
    (examId: string, segment?: ExamTimerSegmentKey) => {
      const now = Date.now();
      const targetExam = examsRef.current.find((e) => e.id === examId);
      const existingTimer = getOrCreateTimer(examTimersRef.current, examId);
      const targetSeg = segment ?? existingTimer.activeSegment;
      if (existingTimer.segments[targetSeg].status !== 'running') return;

      const curActual = resolveExamActualDuration(targetExam, existingTimer);
      let nextActual: ExamActualDuration = curActual;
      let actualTransitioned = false;

      if (curActual.status === 'running') {
        const elapsed = computeActualExamElapsedSeconds(curActual, now);
        nextActual = {
          ...curActual,
          status: 'paused',
          accumulatedSeconds: elapsed,
          lastResumedEpochMs: null,
        };
        actualTransitioned = true;
      }

      setExamTimers((prev) => {
        const cur = getOrCreateTimer(prev, examId);
        const curSegKey = segment ?? cur.activeSegment;
        const segState = cur.segments[curSegKey];
        if (segState.status !== 'running') return prev;
        const rem = computeTimerRemainingSeconds(cur, now, curSegKey);
        const nextSegments = {
          ...cur.segments,
          [curSegKey]: {
            ...segState,
            remainingSecondsAtPause: rem,
            status: rem <= 0 ? ('finished' as const) : ('paused' as const),
            lastStartedEpochMs: null,
            updatedAtEpochMs: now,
          },
        };
        return {
          ...prev,
          [examId]: syncTopLevelTimer(
            examId,
            cur.activeSegment,
            nextSegments,
            now,
            actualTransitioned ? nextActual : cur.actualDuration ?? nextActual
          ),
        };
      });

      if (actualTransitioned) {
        setExams((prev) =>
          prev.map((exam) =>
            exam.id === examId ? { ...exam, actualDuration: nextActual } : exam
          )
        );
      }
    },
    [getOrCreateTimer]
  );

  const resetExamTimer = useCallback(
    (examId: string, segment?: ExamTimerSegmentKey) => {
      const now = Date.now();
      const targetExam = examsRef.current.find((e) => e.id === examId);
      const existingTimer = getOrCreateTimer(examTimersRef.current, examId);
      const targetSeg = segment ?? existingTimer.activeSegment;
      const curActual = resolveExamActualDuration(targetExam, existingTimer);
      const otherSegmentsAllIdle = EXAM_TIMER_SEGMENTS.every(
        ({ key }) => key === targetSeg || existingTimer.segments[key].status === 'idle'
      );
      const shouldResetActual =
        targetSeg === 'presentasi' &&
        curActual.status !== 'completed' &&
        curActual.status !== 'idle' &&
        otherSegmentsAllIdle;
      const nextActual = shouldResetActual ? createDefaultExamActualDuration() : curActual;

      setExamTimers((prev) => {
        const cur = getOrCreateTimer(prev, examId);
        const curSegKey = segment ?? cur.activeSegment;
        const segState = cur.segments[curSegKey];
        const nextSegments = {
          ...cur.segments,
          [curSegKey]: {
            ...segState,
            remainingSecondsAtPause: segState.durationSeconds,
            status: 'idle' as const,
            lastStartedEpochMs: null,
            alertDismissed: false,
            updatedAtEpochMs: now,
          },
        };
        return {
          ...prev,
          [examId]: syncTopLevelTimer(
            examId,
            cur.activeSegment,
            nextSegments,
            now,
            shouldResetActual ? nextActual : cur.actualDuration
          ),
        };
      });

      if (shouldResetActual) {
        setExams((prev) =>
          prev.map((exam) =>
            exam.id === examId ? { ...exam, actualDuration: nextActual } : exam
          )
        );
      }
    },
    [getOrCreateTimer]
  );

  const setExamTimerDuration = useCallback(
    (examId: string, minutes: number, segment?: ExamTimerSegmentKey) => {
      const now = Date.now();
      const durSec = Math.max(1, Math.min(180, Math.round(minutes))) * 60;
      setExamTimers((prev) => {
        const cur = getOrCreateTimer(prev, examId);
        const targetSeg = segment ?? cur.activeSegment;
        const nextSegments = {
          ...cur.segments,
          [targetSeg]: {
            durationSeconds: durSec,
            remainingSecondsAtPause: durSec,
            status: 'idle' as const,
            lastStartedEpochMs: null,
            alertDismissed: false,
            updatedAtEpochMs: now,
          },
        };
        return {
          ...prev,
          [examId]: syncTopLevelTimer(examId, cur.activeSegment, nextSegments, now, cur.actualDuration),
        };
      });
    },
    [getOrCreateTimer]
  );

  const setAllExamSegmentDurations = useCallback(
    (examId: string, durations: Record<ExamTimerSegmentKey, number>) => {
      const now = Date.now();
      setExamTimers((prev) => {
        const cur = getOrCreateTimer(prev, examId);
        const nextSegments = { ...cur.segments };
        for (const { key, defaultMinutes } of EXAM_TIMER_SEGMENTS) {
          const segState = nextSegments[key];
          const clampedMin = Math.max(1, Math.min(180, Math.round(durations[key] || defaultMinutes)));
          const durSec = clampedMin * 60;
          if (segState.status === 'running') {
            continue;
          }
          if (segState.durationSeconds !== durSec) {
            nextSegments[key] = {
              durationSeconds: durSec,
              remainingSecondsAtPause: durSec,
              status: 'idle',
              lastStartedEpochMs: null,
              alertDismissed: false,
              updatedAtEpochMs: now,
            };
          }
        }
        return {
          ...prev,
          [examId]: syncTopLevelTimer(examId, cur.activeSegment, nextSegments, now, cur.actualDuration),
        };
      });
    },
    [getOrCreateTimer]
  );

  const dismissTimerAlert = useCallback(
    (examId: string, segment?: ExamTimerSegmentKey) => {
      const now = Date.now();
      setExamTimers((prev) => {
        const cur = getOrCreateTimer(prev, examId);
        const targetSeg = segment ?? cur.activeSegment;
        const segState = cur.segments[targetSeg];
        const nextSegments = {
          ...cur.segments,
          [targetSeg]: {
            ...segState,
            alertDismissed: true,
            updatedAtEpochMs: now,
          },
        };
        return {
          ...prev,
          [examId]: syncTopLevelTimer(examId, cur.activeSegment, nextSegments, now, cur.actualDuration),
        };
      });
    },
    [getOrCreateTimer]
  );

  const finishExamTimer = useCallback(
    (examId: string, segment?: ExamTimerSegmentKey) => {
      const now = Date.now();
      setExamTimers((prev) => {
        const cur = getOrCreateTimer(prev, examId);
        const targetSeg = segment ?? cur.activeSegment;
        const segState = cur.segments[targetSeg];
        if (segState.status === 'finished') return prev;
        const nextSegments = {
          ...cur.segments,
          [targetSeg]: {
            ...segState,
            remainingSecondsAtPause: 0,
            status: 'finished' as const,
            lastStartedEpochMs: null,
            alertDismissed: false,
            updatedAtEpochMs: now,
          },
        };
        return {
          ...prev,
          [examId]: syncTopLevelTimer(examId, cur.activeSegment, nextSegments, now, cur.actualDuration),
        };
      });
    },
    [getOrCreateTimer]
  );

  const login = (
    usernameInput: string,
    passwordInput: string,
    preferredLecturerRole?: 'penguji' | 'pembimbing'
  ): { ok: boolean; error?: string } => {
    const uname = usernameInput.trim();
    const unameLower = uname.toLowerCase();
    const pass = passwordInput.trim();

    if (!uname || !pass) {
      return { ok: false, error: 'Username dan kata sandi wajib diisi.' };
    }

    // 1. Akun Admin terdaftar (utama admin atau admin tambahan dari Super Admin Store)
    const adminCheck = matchManagedAdminCredential(uname, pass);
    if (adminCheck.ok) {
      const adm = adminCheck.admin;
      const session: AuthSession = {
        username: adm.username,
        role: 'admin',
        isAdmin: true,
        displayName: adm.name,
        identifier: adm.nip,
        programLevel: 'D4',
      };
      setAuthSession(session);
      setLandingProgramGate('D4');
      setActiveRoleState('admin');
      showToast('Berhasil Masuk', `Selamat datang, ${adm.name}.`);
      return { ok: true };
    }
    if (unameLower === 'admin') {
      return { ok: false, error: adminCheck.error };
    }

    // 2. Akun Panitera terdaftar (NIP atau alias 'panitera')
    const matchedPanitera =
      unameLower === 'panitera'
        ? paniteras[0]
        : paniteras.find(
            (p) => p.nip.toLowerCase() === unameLower || p.name.toLowerCase() === unameLower
          );
    if (matchedPanitera) {
      if (matchedPanitera.isActive === false) {
        return { ok: false, error: 'Akun Panitera ini sedang dinonaktifkan oleh Admin.' };
      }
      const hasCustom = Boolean(matchedPanitera.password);
      const isValidPass = hasCustom
        ? pass === matchedPanitera.password
        : pass === '1234' || pass === matchedPanitera.nip;
      if (!isValidPass) {
        return {
          ok: false,
          error: hasCustom
            ? 'Kata sandi akun Panitera tidak sesuai.'
            : 'Kata sandi Panitera tidak sesuai (default: 1234).',
        };
      }
      const session: AuthSession = {
        username: matchedPanitera.nip,
        role: 'panitera',
        isAdmin: false,
        displayName: matchedPanitera.name,
        identifier: matchedPanitera.nip,
        programLevel: 'D4',
        paniteraId: matchedPanitera.id,
      };
      setAuthSession(session);
      setLandingProgramGate('D4');
      setActivePaniteraId(matchedPanitera.id);
      if (selectedExam) {
        setActiveSidangTabState(selectedExam.examType);
      }
      setActiveRoleState('panitera');
      showToast('Berhasil Masuk', `Selamat datang, ${matchedPanitera.name} (Panitera).`);
      return { ok: true };
    }

    // 3. Akun Mahasiswa terdaftar (NIM atau alias 'mahasiswa')
    const matchedExam =
      unameLower === 'mahasiswa'
        ? exams[0]
        : exams.find(
            (e) =>
              e.student.nim.toLowerCase() === unameLower ||
              e.student.name.toLowerCase() === unameLower
          );
    if (matchedExam) {
      if (matchedExam.student.isActive === false) {
        return { ok: false, error: 'Akun Mahasiswa ini sedang dinonaktifkan oleh Admin.' };
      }
      const hasCustom = Boolean(matchedExam.student.password);
      const isValidPass = hasCustom
        ? pass === matchedExam.student.password
        : pass === '1234' || pass === matchedExam.student.nim;
      if (!isValidPass) {
        return {
          ok: false,
          error: hasCustom
            ? 'Kata sandi akun Mahasiswa tidak sesuai.'
            : 'Kata sandi Mahasiswa tidak sesuai (default: 1234).',
        };
      }
      const session: AuthSession = {
        username: matchedExam.student.nim,
        role: 'mahasiswa',
        isAdmin: false,
        displayName: matchedExam.student.name,
        identifier: matchedExam.student.nim,
        programLevel: 'D4',
        examId: matchedExam.id,
      };
      setAuthSession(session);
      setLandingProgramGate('D4');
      setSelectedExamIdState(matchedExam.id);
      setActiveSidangTabState(matchedExam.examType);
      setActiveRoleState('mahasiswa');
      showToast('Berhasil Masuk', `Selamat datang, ${matchedExam.student.name} (Mahasiswa).`);
      return { ok: true };
    }

    // 4. Akun Dosen Penguji / Pembimbing terdaftar (NIP atau alias 'penguji'/'pembimbing')
    const matchedLecturer =
      unameLower === 'penguji'
        ? lecturers[0]
        : unameLower === 'pembimbing'
          ? lecturers[3] || lecturers[0]
          : lecturers.find(
              (l) => l.nip.toLowerCase() === unameLower || l.name.toLowerCase() === unameLower
            );
    if (matchedLecturer) {
      if (matchedLecturer.isActive === false) {
        return { ok: false, error: 'Akun Dosen ini sedang dinonaktifkan oleh Admin.' };
      }
      const hasCustom = Boolean(matchedLecturer.password);
      const isValidPass = hasCustom
        ? pass === matchedLecturer.password
        : pass === '1234' || pass === matchedLecturer.nip;
      if (!isValidPass) {
        return {
          ok: false,
          error: hasCustom
            ? 'Kata sandi akun Dosen tidak sesuai.'
            : 'Kata sandi Dosen tidak sesuai (default: 1234).',
        };
      }
      let targetRole: 'penguji' | 'pembimbing' = 'penguji';
      if (unameLower === 'penguji') {
        targetRole = 'penguji';
      } else if (unameLower === 'pembimbing') {
        targetRole = 'pembimbing';
      } else if (
        preferredLecturerRole &&
        matchedLecturer.roleCapability.includes(preferredLecturerRole)
      ) {
        targetRole = preferredLecturerRole;
      } else if (matchedLecturer.roleCapability.includes('penguji')) {
        targetRole = 'penguji';
      } else {
        targetRole = 'pembimbing';
      }

      const session: AuthSession = {
        username: matchedLecturer.nip,
        role: targetRole,
        isAdmin: false,
        displayName: matchedLecturer.name,
        identifier: matchedLecturer.nip,
        programLevel: 'D4',
        lecturerId: matchedLecturer.id,
      };
      setAuthSession(session);
      setLandingProgramGate('D4');
      if (targetRole === 'penguji') {
        setActivePengujiId(matchedLecturer.id);
      } else {
        setActivePembimbingId(matchedLecturer.id);
      }
      setActiveRoleState(targetRole);
      showToast(
        'Berhasil Masuk',
        `Selamat datang, ${matchedLecturer.name} (${targetRole === 'penguji' ? 'Penguji' : 'Pembimbing'}).`
      );
      return { ok: true };
    }

    return {
      ok: false,
      error: 'Username (NIM / NIP) atau kata sandi tidak terdaftar di sistem.',
    };
  };

  const logout = () => {
    setAuthSession(null);
    setPreviewDoc(null);
    setLandingProgramGate('D4');
    showToast('Berhasil Keluar', 'Anda telah keluar dari sesi sistem ujian.', 'info');
  };

  return (
    <ExamContext.Provider
      value={{
        landingProgramGate,
        setLandingProgramGate,
        authSession,
        login,
        logout,
        exams,
        lecturers,
        paniteras,
        activeRole,
        setActiveRole,
        activeSidangTab,
        setActiveSidangTab,
        selectedExamId,
        setSelectedExamId,
        selectedExam,
        activePaniteraId,
        setActivePaniteraId,
        activePanitera,
        activePengujiId,
        setActivePengujiId,
        activePembimbingId,
        setActivePembimbingId,
        toasts,
        showToast,
        dismissToast,
        previewDoc,
        openDocumentPreview,
        closeDocumentPreview,
        registerNewStudent,
        updateStudentRegistration,
        updateStudentPhoto,
        updateScheduleAndPlotting,
        applyBulkScheduleAndPlotting,
        issueInvitation,
        updateBeritaAcaraNumber,
        uploadManuscript,
        uploadCorrectionFile,
        saveGuidanceEvaluation,
        saveProposalEvaluation,
        saveSkripsiEvaluation,
        setExamTypeForExam,
        addStudentAccount,
        bulkAddStudents,
        deleteStudentAccount,
        addLecturerAccount,
        bulkAddLecturers,
        deleteLecturerAccount,
        addPaniteraAccount,
        bulkAddPaniteras,
        deletePaniteraAccount,
        updateAccountPassword,
        userSignatures,
        saveUserSignature,
        clearUserSignature,
        kaprodiConfig,
        updateKaprodiConfig,
        examTimers,
        selectExamTimerSegment,
        startExamTimer,
        pauseExamTimer,
        resetExamTimer,
        setExamTimerDuration,
        setAllExamSegmentDurations,
        dismissTimerAlert,
        finishExamTimer,
        autoSyncEnabled,
        setAutoSyncEnabled,
        lastSyncedAt,
        lastSyncLatencyMs,
        storageBytesUsed,
        syncD4Now,
        reloadD4FromStorage,
        resetD4ToEmpty,
        toggleAccountActive,
        enterAdminWorkspace,
      }}
    >
      {children}
    </ExamContext.Provider>
  );
}

export function useExam() {
  const ctx = useContext(ExamContext);
  if (!ctx) {
    throw new Error('useExam must be used within ExamProvider');
  }
  return ctx;
}
