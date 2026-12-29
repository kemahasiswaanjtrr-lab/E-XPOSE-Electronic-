export type UserRole = 'admin' | 'panitera' | 'mahasiswa' | 'penguji' | 'pembimbing';

export type ExamType = 'Proposal' | 'Skripsi';

export type StudentClassType = string;

export type SupervisorSlot = 'pembimbing1' | 'pembimbing2';

export type ExaminerSlot = 'ketuaPenguji' | 'penguji1' | 'penguji2';

export type ExamOutcomeStatus =
  | 'Diterima (Dapat Diteruskan)'
  | 'Ditolak (Tidak Dapat Diteruskan)'
  | 'Lulus Tanpa Revisi'
  | 'Lulus Dengan Revisi'
  | 'Tidak Lulus'
  | '';

export type SignatureMode = 'draw' | 'upload' | 'stamp' | null;

export interface UserSignatureRecord {
  ownerNip: string;
  ownerName: string;
  signatureMode: 'draw' | 'upload';
  signatureDataUrl: string;
  updatedAt: string;
}

export interface Lecturer {
  id: string;
  name: string;
  nip: string;
  expertise: string;
  roleCapability: ('penguji' | 'pembimbing')[];
  password?: string;
  isActive?: boolean;
}

export interface PaniteraOfficer {
  id: string;
  name: string;
  nip: string;
  unit: string;
  password?: string;
  isActive?: boolean;
}

export interface StudentProfile {
  id: string;
  name: string;
  nim: string;
  prodi: string;
  kelas: StudentClassType;
  semester: string;
  academicYear: string;
  photoUrl: string;
  photoVerified?: boolean;
  photoFileName?: string;
  photoFileSize?: string;
  thesisTitle: string;
  whatsappNumber?: string;
  email?: string;
  password?: string;
  isActive?: boolean;
}

export interface ExamSchedule {
  isScheduled: boolean;
  date: string;
  time: string;
  room: string;
  zoomLink: string;
  invitationNumber: string;
  beritaAcaraNumber: string;
  invitationIssued: boolean;
  paniteraId?: string;
}

export interface ManuscriptInfo {
  uploaded: boolean;
  fileName: string;
  fileSize: string;
  uploadedAt: string;
  fileDataUrl?: string;
  abstractText: string;
}

export interface CorrectionFileInfo {
  uploaded: boolean;
  fileName: string;
  fileSize: string;
  uploadedAt: string;
  fileDataUrl?: string;
  notes?: string;
}

export interface GuidanceCriteria {
  konsultasi: number; // 10%
  responSaran: number; // 30%
  kesiapanMateri: number; // 10%
  kemampuanDiskusi: number; // 30%
  sikap: number; // 20%
}

export interface SupervisorEvaluation {
  submitted: boolean;
  score: number | null;
  criteria: GuidanceCriteria;
  notes: string;
  signed: boolean;
  signatureMode: SignatureMode;
  signatureDataUrl: string | null;
  submittedAt: string | null;
  assistedByPanitera?: boolean;
}

export interface ProposalEvaluation {
  revisionNotes: string;
  revisionPages?: string;
  status: ExamOutcomeStatus;
  revisionDays: number;
  signed: boolean;
  signatureMode: SignatureMode;
  signatureDataUrl: string | null;
  submitted: boolean;
  submittedAt: string | null;
  assistedByPanitera?: boolean;
}

export interface SkripsiCriteria {
  presentasi: number;
  penguasaanMateri: number;
  argumentasi: number;
  tataTulis: number;
}

export interface SkripsiRubric {
  tataPenulisan: [number, number, number, number, number]; // 10% (5 butir)
  isiKaryaTulis: {
    bagianAwal: [number, number, number, number]; // 10% (4 butir)
    metodologi: [number, number, number]; // 15% (3 butir)
    hasilBahasan: [number, number, number]; // 20% (3 butir)
    simpulanSaran: [number, number]; // 5% (2 butir)
  };
  presentasi: [number, number, number, number, number, number, number]; // 40% (7 butir)
}

export interface SkripsiEvaluation {
  revisionNotes: string;
  revisionPages?: string;
  examScore: number | null;
  criteria: SkripsiCriteria;
  rubric?: SkripsiRubric;
  status: ExamOutcomeStatus;
  revisionDays: number;
  signed: boolean;
  signatureMode: SignatureMode;
  signatureDataUrl: string | null;
  submitted: boolean;
  submittedAt: string | null;
  assistedByPanitera?: boolean;
}

export interface ExaminerSlotEvaluation {
  proposal: ProposalEvaluation;
  skripsi: SkripsiEvaluation;
  correctionFile: CorrectionFileInfo;
}

export interface ExamRecord {
  id: string;
  isRegistered: boolean;
  registeredAt: string;
  student: StudentProfile;
  examType: ExamType;
  schedule: ExamSchedule;
  pembimbing1Id: string;
  pembimbing2Id: string;
  ketuaPengujiId: string;
  penguji1Id: string;
  penguji2Id: string;
  manuscript: ManuscriptInfo;
  guidanceScores: {
    pembimbing1: SupervisorEvaluation;
    pembimbing2: SupervisorEvaluation;
  };
  examinerEvaluations: {
    ketuaPenguji: ExaminerSlotEvaluation;
    penguji1: ExaminerSlotEvaluation;
    penguji2: ExaminerSlotEvaluation;
  };
  actualDuration?: ExamActualDuration;
}

export type DocumentPreviewType =
  | 'undangan'
  | 'kartu'
  | 'berita_acara'
  | 'form_penilaian'
  | 'form_bimbingan'
  | 'lembar_revisi'
  | 'integrasi_nilai'
  | 'agenda_konversi';

export interface ToastMessage {
  id: string;
  title: string;
  description: string;
  variant: 'success' | 'info' | 'warning';
}

export interface AuthSession {
  username: string;
  role: UserRole;
  isAdmin: boolean;
  displayName: string;
  identifier: string;
  programLevel?: 'D3' | 'D4';
  examId?: string;
  lecturerId?: string;
  paniteraId?: string;
}

export type ExamTimerStatus = 'idle' | 'running' | 'paused' | 'finished';

export type ExamTimerSegmentKey =
  | 'presentasi'
  | 'ketuaPenguji'
  | 'penguji1'
  | 'penguji2'
  | 'diskusiKeputusan';

export type ExamActualDurationStatus = 'idle' | 'running' | 'paused' | 'completed';

export type ExamActualDurationStopReason =
  | 'skripsi_3_penguji'
  | 'proposal_disetujui'
  | 'manual';

export interface ExamActualDuration {
  status: ExamActualDurationStatus;
  startedAtEpochMs: number | null;
  lastResumedEpochMs: number | null;
  accumulatedSeconds: number;
  endedAtEpochMs: number | null;
  finalDurationSeconds: number | null;
  stoppedReason?: ExamActualDurationStopReason;
}

export interface ExamTimerSegmentState {
  durationSeconds: number;
  remainingSecondsAtPause: number;
  status: ExamTimerStatus;
  lastStartedEpochMs: number | null;
  alertDismissed: boolean;
  updatedAtEpochMs: number;
}

export interface ExamTimerState {
  examId: string;
  activeSegment: ExamTimerSegmentKey;
  segments: Record<ExamTimerSegmentKey, ExamTimerSegmentState>;
  durationSeconds: number;
  remainingSecondsAtPause: number;
  status: ExamTimerStatus;
  lastStartedEpochMs: number | null;
  alertDismissed: boolean;
  updatedAtEpochMs: number;
  actualDuration?: ExamActualDuration;
}

export interface KaprodiConfig {
  name: string;
  nip: string;
  lecturerId?: string;
}

