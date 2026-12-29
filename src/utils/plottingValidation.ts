import * as XLSX from 'xlsx';
import {
  ExamRecord,
  ExamType,
  Lecturer,
  PaniteraOfficer,
} from '../types/exam';
import { parseScheduleDateKey } from './scheduleUtils';

export const MIN_LECTURER_BUFFER_MINUTES = 20;

export const BULK_PLOTTING_HEADERS = [
  'NIM',
  'Nama Mahasiswa',
  'Kelas',
  'Jenis Sidang',
  'Tanggal',
  'Jam Mulai',
  'Jam Selesai',
  'Ruang',
  'Panitera',
  'Pembimbing',
  'Ketua Penguji',
  'Penguji I',
  'Penguji II',
] as const;

export type LecturerRoleLabel =
  | 'Ketua Penguji'
  | 'Penguji I'
  | 'Penguji II'
  | 'Pembimbing 1'
  | 'Pembimbing 2';

export interface LecturerAssignmentEntry {
  lecturerId: string;
  lecturerName: string;
  role: LecturerRoleLabel;
}

export interface ScheduleConflictCandidate {
  examId?: string;
  studentNim: string;
  studentName: string;
  examType: ExamType;
  dateStr: string;
  timeStr: string;
  room?: string;
  pembimbing1Id: string;
  pembimbing2Id: string;
  ketuaPengujiId: string;
  penguji1Id: string;
  penguji2Id: string;
}

export type ConflictIssueType = 'overlap' | 'buffer' | 'duplicate_in_row';

export interface LecturerConflictIssue {
  type: ConflictIssueType;
  lecturerId: string;
  lecturerName: string;
  dateKey: string;
  candidateNim: string;
  candidateName: string;
  candidateTime: string;
  candidateRoles: LecturerRoleLabel[];
  otherExamId?: string;
  otherNim?: string;
  otherName?: string;
  otherExamType?: ExamType;
  otherTime?: string;
  otherRoles?: LecturerRoleLabel[];
  gapMinutes?: number;
  message: string;
}

export interface ParsedBulkPlottingPayload {
  examId: string;
  studentNim: string;
  studentName: string;
  kelas: string;
  examType: ExamType;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  timeLabel: string; // "HH:MM - HH:MM WIB"
  room: string;
  paniteraId: string;
  paniteraName: string;
  pembimbing1Id: string;
  pembimbing1Name: string;
  pembimbing2Id: string;
  pembimbing2Name: string;
  ketuaPengujiId: string;
  ketuaPengujiName: string;
  penguji1Id: string;
  penguji1Name: string;
  penguji2Id: string;
  penguji2Name: string;
}

export interface BulkPlottingPreviewRow {
  rowNumber: number; // 1-indexed spreadsheet row number
  rawNim: string;
  rawName: string;
  rawKelas: string;
  rawExamType: string;
  rawDate: string;
  rawStartTime: string;
  rawEndTime: string;
  rawRoom: string;
  rawPanitera: string;
  rawPembimbing: string;
  rawKetua: string;
  rawPenguji1: string;
  rawPenguji2: string;
  status: 'valid' | 'conflict' | 'error';
  errors: string[];
  conflicts: LecturerConflictIssue[];
  payload?: ParsedBulkPlottingPayload;
}

export interface BulkPlottingParseResult {
  rows: BulkPlottingPreviewRow[];
  skippedSampleRows: number;
  validCount: number;
  conflictCount: number;
  errorCount: number;
}

export interface BulkScheduleUpdateItem {
  examId: string;
  examType: ExamType;
  date: string;
  time: string;
  room: string;
  paniteraId: string;
  pembimbing1Id: string;
  pembimbing2Id: string;
  ketuaPengujiId: string;
  penguji1Id: string;
  penguji2Id: string;
}

function cleanText(val: unknown): string {
  return String(val ?? '').replace(/\s+/g, ' ').trim();
}

function normalizeLookup(val: string): string {
  return val
    .toLowerCase()
    .replace(/[.,;:/\\|()[\]{}'"`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeNip(val: string): string {
  return val.replace(/[\s.\-_/]/g, '').toLowerCase();
}

export function formatMinutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = String(Math.floor(clamped / 60)).padStart(2, '0');
  const m = String(clamped % 60).padStart(2, '0');
  return `${h}:${m}`;
}

export function parseTimeToMinutes(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;

  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.getHours() * 60 + raw.getMinutes();
  }

  if (typeof raw === 'number' && Number.isFinite(raw)) {
    // Excel fractional day (0 <= x < 1) or datetime serial
    const frac = raw >= 1 ? raw - Math.floor(raw) : raw;
    if (frac >= 0 && frac < 1) {
      const totalMinutes = Math.round(frac * 24 * 60);
      if (totalMinutes >= 0 && totalMinutes <= 23 * 60 + 59) {
        return totalMinutes;
      }
    }
    return null;
  }

  const str = cleanText(raw);
  if (!str) return null;

  const match = str.match(/(\d{1,2})[:.](\d{2})/);
  if (!match) return null;

  const h = Number(match[1]);
  const m = Number(match[2]);
  if (Number.isNaN(h) || Number.isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 60 + m;
}

export function parseTimeRangeMinutes(
  timeStr: string
): { startMin: number; endMin: number; startLabel: string; endLabel: string } | null {
  const clean = cleanText(timeStr);
  if (!clean) return null;

  const matches = Array.from(clean.matchAll(/(\d{1,2})[:.](\d{2})/g));
  if (matches.length === 0) return null;

  const sH = Number(matches[0][1]);
  const sM = Number(matches[0][2]);
  if (sH < 0 || sH > 23 || sM < 0 || sM > 59) return null;
  const startMin = sH * 60 + sM;

  let endMin = startMin + 65; // fallback if only start time provided in legacy records
  if (matches.length >= 2) {
    const eH = Number(matches[1][1]);
    const eM = Number(matches[1][2]);
    if (eH < 0 || eH > 23 || eM < 0 || eM > 59) return null;
    endMin = eH * 60 + eM;
  }

  if (endMin <= startMin) return null;

  return {
    startMin,
    endMin,
    startLabel: formatMinutesToTime(startMin),
    endLabel: formatMinutesToTime(endMin),
  };
}

export function normalizeExcelDate(raw: unknown): string {
  if (raw === null || raw === undefined || raw === '') return '';

  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, '0');
    const d = String(raw.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 20000) {
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }

  const str = cleanText(raw);
  const direct = parseScheduleDateKey(str);
  if (direct) return direct;

  // Handle "2026/05/12"
  const ymdSlash = str.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  if (ymdSlash) {
    return `${ymdSlash[1]}-${ymdSlash[2].padStart(2, '0')}-${ymdSlash[3].padStart(2, '0')}`;
  }

  return '';
}

export function formatShortExamType(examType: ExamType): string {
  return examType === 'Proposal' ? 'Seminar Proposal' : 'Sidang Hasil';
}

export function parseExamTypeInput(raw: string): ExamType | null {
  const norm = normalizeLookup(raw);
  if (!norm) return null;
  if (norm.includes('proposal') || norm === 'sempro') return 'Proposal';
  if (
    norm.includes('hasil') ||
    norm.includes('skripsi') ||
    norm.includes('akhir') ||
    norm === 'semhas' ||
    norm === 'sidang'
  ) {
    return 'Skripsi';
  }
  return null;
}

function buildAssignmentsForIds(
  ids: {
    pembimbing1Id: string;
    pembimbing2Id: string;
    ketuaPengujiId: string;
    penguji1Id: string;
    penguji2Id: string;
  },
  lecturers: Lecturer[]
): LecturerAssignmentEntry[] {
  const byId = new Map(lecturers.map((l) => [l.id, l]));
  const items: { id: string; role: LecturerRoleLabel }[] = [
    { id: ids.ketuaPengujiId, role: 'Ketua Penguji' },
    { id: ids.penguji1Id, role: 'Penguji I' },
    { id: ids.penguji2Id, role: 'Penguji II' },
    { id: ids.pembimbing1Id, role: 'Pembimbing 1' },
    { id: ids.pembimbing2Id, role: 'Pembimbing 2' },
  ];

  const out: LecturerAssignmentEntry[] = [];
  for (const item of items) {
    if (!item.id) continue;
    const lec = byId.get(item.id);
    if (!lec) continue;
    out.push({
      lecturerId: lec.id,
      lecturerName: lec.name,
      role: item.role,
    });
  }
  return out;
}

interface NormalizedScheduledPoolItem {
  examId: string;
  studentNim: string;
  studentName: string;
  examType: ExamType;
  dateKey: string;
  startMin: number;
  endMin: number;
  timeLabel: string;
  assignments: LecturerAssignmentEntry[];
}

function buildPoolItemFromExam(
  exam: ExamRecord,
  lecturers: Lecturer[]
): NormalizedScheduledPoolItem | null {
  if (!exam.schedule.isScheduled) return null;
  const dateKey = parseScheduleDateKey(exam.schedule.date);
  const range = parseTimeRangeMinutes(exam.schedule.time);
  if (!dateKey || !range) return null;

  return {
    examId: exam.id,
    studentNim: exam.student.nim,
    studentName: exam.student.name,
    examType: exam.examType,
    dateKey,
    startMin: range.startMin,
    endMin: range.endMin,
    timeLabel: `${range.startLabel} - ${range.endLabel} WIB`,
    assignments: buildAssignmentsForIds(
      {
        pembimbing1Id: exam.pembimbing1Id,
        pembimbing2Id: exam.pembimbing2Id,
        ketuaPengujiId: exam.ketuaPengujiId,
        penguji1Id: exam.penguji1Id,
        penguji2Id: exam.penguji2Id,
      },
      lecturers
    ),
  };
}

function checkCandidateAgainstPool(
  candidate: ScheduleConflictCandidate,
  pool: NormalizedScheduledPoolItem[],
  lecturers: Lecturer[],
  ignoreExamId?: string
): LecturerConflictIssue[] {
  const issues: LecturerConflictIssue[] = [];
  const assignments = buildAssignmentsForIds(candidate, lecturers);
  if (assignments.length === 0) return issues;

  // Group roles per lecturer in candidate row
  const rolesByLecturer = new Map<string, { name: string; roles: LecturerRoleLabel[] }>();
  for (const a of assignments) {
    const existing = rolesByLecturer.get(a.lecturerId);
    if (existing) {
      existing.roles.push(a.role);
    } else {
      rolesByLecturer.set(a.lecturerId, { name: a.lecturerName, roles: [a.role] });
    }
  }

  const dateKey = parseScheduleDateKey(candidate.dateStr);
  const range = parseTimeRangeMinutes(candidate.timeStr);
  const candidateTimeLabel = range
    ? `${range.startLabel} - ${range.endLabel} WIB`
    : candidate.timeStr;

  // 1. Check duplicate lecturer within the same session/row
  for (const [lecturerId, info] of rolesByLecturer.entries()) {
    if (info.roles.length > 1) {
      issues.push({
        type: 'duplicate_in_row',
        lecturerId,
        lecturerName: info.name,
        dateKey: dateKey || candidate.dateStr,
        candidateNim: candidate.studentNim,
        candidateName: candidate.studentName,
        candidateTime: candidateTimeLabel,
        candidateRoles: info.roles,
        message: `${info.name} diinput ganda pada jadwal ${candidate.studentName} (${candidate.studentNim}) sebagai ${info.roles.join(' & ')}.`,
      });
    }
  }

  if (!dateKey || !range) return issues;

  // 2. Check overlap & 20-minute buffer against every scheduled item on the same date
  for (const other of pool) {
    if (ignoreExamId && other.examId === ignoreExamId) continue;
    if (other.dateKey !== dateKey) continue;

    // Group other roles by lecturerId
    const otherRolesByLecturer = new Map<string, LecturerRoleLabel[]>();
    for (const a of other.assignments) {
      const list = otherRolesByLecturer.get(a.lecturerId);
      if (list) list.push(a.role);
      else otherRolesByLecturer.set(a.lecturerId, [a.role]);
    }

    for (const [lecturerId, info] of rolesByLecturer.entries()) {
      const otherRoles = otherRolesByLecturer.get(lecturerId);
      if (!otherRoles) continue;

      const isOverlap = range.startMin < other.endMin && other.startMin < range.endMin;
      if (isOverlap) {
        const overlapMin =
          Math.min(range.endMin, other.endMin) - Math.max(range.startMin, other.startMin);
        issues.push({
          type: 'overlap',
          lecturerId,
          lecturerName: info.name,
          dateKey,
          candidateNim: candidate.studentNim,
          candidateName: candidate.studentName,
          candidateTime: candidateTimeLabel,
          candidateRoles: info.roles,
          otherExamId: other.examId,
          otherNim: other.studentNim,
          otherName: other.studentName,
          otherExamType: other.examType,
          otherTime: other.timeLabel,
          otherRoles,
          gapMinutes: -overlapMin,
          message: `BENTROK JAM SAMA: ${info.name} (${info.roles.join(', ')}) pada ${candidate.studentName} (${candidate.studentNim}) [${candidateTimeLabel}] tumpang tindih ${overlapMin} menit dengan ${other.studentName} (${other.studentNim}, ${formatShortExamType(other.examType)}) [${other.timeLabel}] tanggal ${dateKey}.`,
        });
        continue;
      }

      const gap =
        range.startMin >= other.endMin
          ? range.startMin - other.endMin
          : other.startMin - range.endMin;

      if (gap < MIN_LECTURER_BUFFER_MINUTES) {
        issues.push({
          type: 'buffer',
          lecturerId,
          lecturerName: info.name,
          dateKey,
          candidateNim: candidate.studentNim,
          candidateName: candidate.studentName,
          candidateTime: candidateTimeLabel,
          candidateRoles: info.roles,
          otherExamId: other.examId,
          otherNim: other.studentNim,
          otherName: other.studentName,
          otherExamType: other.examType,
          otherTime: other.timeLabel,
          otherRoles,
          gapMinutes: gap,
          message: `BENTROK BUFFER < 20 MENIT: ${info.name} (${info.roles.join(', ')}) pada ${candidate.studentName} (${candidate.studentNim}) [${candidateTimeLabel}] hanya berjarak ${gap} menit dari ${other.studentName} (${other.studentNim}, ${formatShortExamType(other.examType)}) [${other.timeLabel}] tanggal ${dateKey} (minimal jeda 20 menit).`,
        });
      }
    }
  }

  return issues;
}

export function validateSingleScheduleConflicts(
  candidate: ScheduleConflictCandidate,
  existingExams: ExamRecord[],
  lecturers: Lecturer[],
  ignoreExamId?: string
): LecturerConflictIssue[] {
  const pool: NormalizedScheduledPoolItem[] = [];
  for (const ex of existingExams) {
    if (ignoreExamId && ex.id === ignoreExamId) continue;
    const item = buildPoolItemFromExam(ex, lecturers);
    if (item) pool.push(item);
  }
  return checkCandidateAgainstPool(candidate, pool, lecturers, ignoreExamId);
}

function matchLecturer(raw: string, lecturers: Lecturer[]): { lecturer?: Lecturer; error?: string } {
  const clean = cleanText(raw);
  if (!clean) return {};

  const normNip = normalizeNip(clean);
  if (normNip.length >= 4) {
    const byNip = lecturers.find((l) => normalizeNip(l.nip) === normNip);
    if (byNip) return { lecturer: byNip };
    const containedNip = lecturers.filter(
      (l) => l.nip && normNip.includes(normalizeNip(l.nip))
    );
    if (containedNip.length === 1) return { lecturer: containedNip[0] };
  }

  const norm = normalizeLookup(clean);
  const exactName = lecturers.find((l) => normalizeLookup(l.name) === norm);
  if (exactName) return { lecturer: exactName };

  // Match if stripped of academic titles prefix/suffix still uniquely matches
  const baseName = (name: string) =>
    normalizeLookup(name.split(',')[0] || name)
      .replace(/\b(dr|drs|dra|prof|ir|h|hj|ns|apt|s|m|ph|d)\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const rawBase = baseName(clean);
  if (rawBase.length >= 4) {
    const partialMatches = lecturers.filter((l) => {
      const lBase = baseName(l.name);
      return lBase === rawBase || lBase.includes(rawBase) || rawBase.includes(lBase);
    });
    if (partialMatches.length === 1) return { lecturer: partialMatches[0] };
    if (partialMatches.length > 1) {
      return {
        error: `Nama dosen "${clean}" ambigu (${partialMatches.map((m) => m.name).join(', ')}). Gunakan nama lengkap atau NIP.`,
      };
    }
  }

  return { error: `Dosen "${clean}" tidak ditemukan pada data dosen D IV.` };
}

function matchPanitera(raw: string, paniteras: PaniteraOfficer[]): { panitera?: PaniteraOfficer; error?: string } {
  const clean = cleanText(raw);
  if (!clean) return {};

  const normNip = normalizeNip(clean);
  if (normNip.length >= 4) {
    const byNip = paniteras.find((p) => normalizeNip(p.nip) === normNip);
    if (byNip) return { panitera: byNip };
    const containedNip = paniteras.filter(
      (p) => p.nip && normNip.includes(normalizeNip(p.nip))
    );
    if (containedNip.length === 1) return { panitera: containedNip[0] };
  }

  const norm = normalizeLookup(clean);
  const exact = paniteras.find((p) => normalizeLookup(p.name) === norm);
  if (exact) return { panitera: exact };

  const baseName = (name: string) =>
    normalizeLookup(name.split(',')[0] || name)
      .replace(/\b(dr|drs|dra|prof|ir|h|hj)\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const rawBase = baseName(clean);
  if (rawBase.length >= 4) {
    const matches = paniteras.filter((p) => {
      const pBase = baseName(p.name);
      return pBase === rawBase || pBase.includes(rawBase) || rawBase.includes(pBase);
    });
    if (matches.length === 1) return { panitera: matches[0] };
    if (matches.length > 1) {
      return {
        error: `Nama Panitera "${clean}" ambigu (${matches.map((m) => m.name).join(', ')}). Gunakan nama lengkap atau NIP.`,
      };
    }
  }

  return { error: `Panitera "${clean}" tidak ditemukan pada data Panitera D IV.` };
}

function findColumnIndex(headers: string[], aliases: string[]): number {
  const normHeaders = headers.map((h) => normalizeLookup(h));
  for (const alias of aliases) {
    const exactIdx = normHeaders.findIndex((h) => h === alias);
    if (exactIdx !== -1) return exactIdx;
  }
  for (const alias of aliases) {
    const partialIdx = normHeaders.findIndex((h) => h.includes(alias));
    if (partialIdx !== -1) return partialIdx;
  }
  return -1;
}

export function isSampleRow(rawNim: string, rawName: string): boolean {
  const nimUpper = rawNim.toUpperCase();
  const nameUpper = rawName.toUpperCase();
  return (
    nimUpper.includes('CONTOH') ||
    nameUpper.includes('[CONTOH') ||
    nameUpper.includes('CONTOH - HAPUS') ||
    nameUpper.includes('CONTOH BARIS')
  );
}

export function parseAndValidateBulkPlotting(
  sheetRows: unknown[][],
  exams: ExamRecord[],
  lecturers: Lecturer[],
  paniteras: PaniteraOfficer[]
): BulkPlottingParseResult {
  if (!sheetRows || sheetRows.length < 2) {
    return {
      rows: [],
      skippedSampleRows: 0,
      validCount: 0,
      conflictCount: 0,
      errorCount: 0,
    };
  }

  const headerRow = (sheetRows[0] || []).map((cell) => cleanText(cell));
  const colIdx = {
    nim: findColumnIndex(headerRow, ['nim']),
    nama: findColumnIndex(headerRow, ['nama mahasiswa', 'nama']),
    kelas: findColumnIndex(headerRow, ['kelas']),
    jenis: findColumnIndex(headerRow, ['jenis sidang', 'jenis ujian', 'jenis']),
    tanggal: findColumnIndex(headerRow, ['tanggal', 'tgl']),
    jamMulai: findColumnIndex(headerRow, ['jam mulai', 'mulai', 'waktu mulai']),
    jamSelesai: findColumnIndex(headerRow, ['jam selesai', 'selesai', 'waktu selesai']),
    ruang: findColumnIndex(headerRow, ['ruang', 'ruangan']),
    panitera: findColumnIndex(headerRow, ['panitera']),
    pembimbing: findColumnIndex(headerRow, ['pembimbing', 'pembimbing 1']),
    ketua: findColumnIndex(headerRow, ['ketua penguji', 'ketua']),
    penguji1: findColumnIndex(headerRow, ['penguji i', 'penguji 1', 'penguji satu']),
    penguji2: findColumnIndex(headerRow, ['penguji ii', 'penguji 2', 'penguji dua']),
  };

  // Fallback to positional columns matching BULK_PLOTTING_HEADERS when headers match order
  const getCell = (row: unknown[], key: keyof typeof colIdx, fallbackPos: number): unknown => {
    const idx = colIdx[key] !== -1 ? colIdx[key] : fallbackPos;
    return row[idx];
  };

  const examByNim = new Map<string, ExamRecord>();
  for (const ex of exams) {
    examByNim.set(normalizeNip(ex.student.nim), ex);
  }

  // First pass: identify non-sample rows & targeted exam IDs so rescheduled exams
  // do not self-conflict with their old time slot.
  const targetedExamIds = new Set<string>();
  const dataEntries: { rowNumber: number; row: unknown[] }[] = [];
  let skippedSampleRows = 0;

  for (let i = 1; i < sheetRows.length; i++) {
    const row = sheetRows[i] || [];
    const hasAnyValue = row.some((c) => cleanText(c) !== '');
    if (!hasAnyValue) continue;

    const rawNim = cleanText(getCell(row, 'nim', 0));
    const rawName = cleanText(getCell(row, 'nama', 1));
    if (isSampleRow(rawNim, rawName)) {
      skippedSampleRows += 1;
      continue;
    }

    dataEntries.push({ rowNumber: i + 1, row });
    const matchedExam = examByNim.get(normalizeNip(rawNim));
    if (matchedExam) targetedExamIds.add(matchedExam.id);
  }

  // Seed conflict pool with existing scheduled D IV exams NOT being overwritten by this batch
  const pool: NormalizedScheduledPoolItem[] = [];
  for (const ex of exams) {
    if (targetedExamIds.has(ex.id)) continue;
    const item = buildPoolItemFromExam(ex, lecturers);
    if (item) pool.push(item);
  }

  const seenNims = new Set<string>();
  const previewRows: BulkPlottingPreviewRow[] = [];

  for (const { rowNumber, row } of dataEntries) {
    const rawNim = cleanText(getCell(row, 'nim', 0));
    const rawName = cleanText(getCell(row, 'nama', 1));
    const rawKelas = cleanText(getCell(row, 'kelas', 2));
    const rawExamType = cleanText(getCell(row, 'jenis', 3));
    const rawDateCell = getCell(row, 'tanggal', 4);
    const rawStartCell = getCell(row, 'jamMulai', 5);
    const rawEndCell = getCell(row, 'jamSelesai', 6);
    const rawRoom = cleanText(getCell(row, 'ruang', 7));
    const rawPanitera = cleanText(getCell(row, 'panitera', 8));
    const rawPembimbing = cleanText(getCell(row, 'pembimbing', 9));
    const rawKetua = cleanText(getCell(row, 'ketua', 10));
    const rawPenguji1 = cleanText(getCell(row, 'penguji1', 11));
    const rawPenguji2 = cleanText(getCell(row, 'penguji2', 12));

    const dateKey = normalizeExcelDate(rawDateCell);
    const startMin = parseTimeToMinutes(rawStartCell);
    const endMin = parseTimeToMinutes(rawEndCell);
    const rawDateDisplay = dateKey || cleanText(rawDateCell);
    const rawStartDisplay =
      startMin !== null ? formatMinutesToTime(startMin) : cleanText(rawStartCell);
    const rawEndDisplay = endMin !== null ? formatMinutesToTime(endMin) : cleanText(rawEndCell);

    const errors: string[] = [];

    // 1. Validate NIM & Student exists in D IV
    const nimKey = normalizeNip(rawNim);
    let matchedExam: ExamRecord | undefined;
    if (!rawNim) {
      errors.push('Kolom NIM wajib diisi.');
    } else if (seenNims.has(nimKey)) {
      errors.push(`NIM ${rawNim} duplikat di dalam file unggahan.`);
    } else {
      seenNims.add(nimKey);
      matchedExam = examByNim.get(nimKey);
      if (!matchedExam) {
        errors.push(`NIM "${rawNim}" tidak terdaftar di data Mahasiswa D IV.`);
      }
    }

    // 2. Validate Jenis Sidang
    const parsedExamType = parseExamTypeInput(rawExamType);
    if (!parsedExamType) {
      errors.push(
        `Jenis Sidang "${rawExamType || '-'}" tidak valid. Gunakan "Seminar Proposal" atau "Sidang Hasil".`
      );
    }

    // 3. Validate Tanggal
    if (!dateKey) {
      errors.push(
        `Tanggal "${cleanText(rawDateCell) || '-'}" tidak valid. Gunakan YYYY-MM-DD atau DD/MM/YYYY.`
      );
    }

    // 4. Validate Jam Mulai & Jam Selesai
    if (startMin === null) {
      errors.push(`Jam Mulai "${cleanText(rawStartCell) || '-'}" tidak valid (format HH:MM).`);
    }
    if (endMin === null) {
      errors.push(`Jam Selesai "${cleanText(rawEndCell) || '-'}" tidak valid (format HH:MM).`);
    }
    if (startMin !== null && endMin !== null && endMin <= startMin) {
      errors.push('Jam Selesai harus lebih akhir daripada Jam Mulai.');
    }

    // 5. Validate Ruang
    if (!rawRoom) {
      errors.push('Kolom Ruang wajib diisi.');
    }

    // 6. Validate Panitera
    const panMatch = matchPanitera(rawPanitera, paniteras);
    if (!rawPanitera) {
      errors.push('Kolom Panitera wajib diisi.');
    } else if (panMatch.error) {
      errors.push(panMatch.error);
    }

    // 7. Validate Pembimbing (supports 1 or 2 separated by ; / |)
    let pembimbing1: Lecturer | undefined;
    let pembimbing2: Lecturer | undefined;
    if (rawPembimbing) {
      const parts = rawPembimbing
        .split(/[;/|\n]+/)
        .map((p) => cleanText(p))
        .filter(Boolean);
      if (parts[0]) {
        const m1 = matchLecturer(parts[0], lecturers);
        if (m1.error) errors.push(`Pembimbing 1: ${m1.error}`);
        else pembimbing1 = m1.lecturer;
      }
      if (parts[1]) {
        const m2 = matchLecturer(parts[1], lecturers);
        if (m2.error) errors.push(`Pembimbing 2: ${m2.error}`);
        else pembimbing2 = m2.lecturer;
      }
    } else if (matchedExam) {
      pembimbing1 = lecturers.find((l) => l.id === matchedExam!.pembimbing1Id);
      pembimbing2 = lecturers.find((l) => l.id === matchedExam!.pembimbing2Id);
    }

    // 8. Validate Ketua Penguji, Penguji I, Penguji II
    const ketuaMatch = matchLecturer(rawKetua, lecturers);
    if (!rawKetua) {
      errors.push('Kolom Ketua Penguji wajib diisi.');
    } else if (ketuaMatch.error) {
      errors.push(`Ketua Penguji: ${ketuaMatch.error}`);
    }

    const p1Match = matchLecturer(rawPenguji1, lecturers);
    if (!rawPenguji1) {
      errors.push('Kolom Penguji I wajib diisi.');
    } else if (p1Match.error) {
      errors.push(`Penguji I: ${p1Match.error}`);
    }

    const p2Match = matchLecturer(rawPenguji2, lecturers);
    if (!rawPenguji2) {
      errors.push('Kolom Penguji II wajib diisi.');
    } else if (p2Match.error) {
      errors.push(`Penguji II: ${p2Match.error}`);
    }

    // 9. Conflict checks (same time, overlap, < 20 min buffer, duplicate lecturer in row)
    let conflicts: LecturerConflictIssue[] = [];
    if (
      dateKey &&
      startMin !== null &&
      endMin !== null &&
      endMin > startMin &&
      (ketuaMatch.lecturer || p1Match.lecturer || p2Match.lecturer || pembimbing1 || pembimbing2)
    ) {
      const startLabel = formatMinutesToTime(startMin);
      const endLabel = formatMinutesToTime(endMin);
      const timeLabel = `${startLabel} - ${endLabel} WIB`;

      conflicts = checkCandidateAgainstPool(
        {
          examId: matchedExam?.id,
          studentNim: matchedExam?.student.nim ?? (rawNim || `Baris ${rowNumber}`),
          studentName: matchedExam?.student.name ?? (rawName || `Baris ${rowNumber}`),
          examType: parsedExamType ?? matchedExam?.examType ?? 'Proposal',
          dateStr: dateKey,
          timeStr: timeLabel,
          room: rawRoom,
          pembimbing1Id: pembimbing1?.id ?? '',
          pembimbing2Id: pembimbing2?.id ?? '',
          ketuaPengujiId: ketuaMatch.lecturer?.id ?? '',
          penguji1Id: p1Match.lecturer?.id ?? '',
          penguji2Id: p2Match.lecturer?.id ?? '',
        },
        pool,
        lecturers,
        matchedExam?.id
      );
    }

    const isError = errors.length > 0;
    const isConflict = conflicts.length > 0;

    let payload: ParsedBulkPlottingPayload | undefined;
    if (
      !isError &&
      !isConflict &&
      matchedExam &&
      parsedExamType &&
      startMin !== null &&
      endMin !== null &&
      panMatch.panitera &&
      ketuaMatch.lecturer &&
      p1Match.lecturer &&
      p2Match.lecturer
    ) {
      const startTime = formatMinutesToTime(startMin);
      const endTime = formatMinutesToTime(endMin);
      const timeLabel = `${startTime} - ${endTime} WIB`;

      payload = {
        examId: matchedExam.id,
        studentNim: matchedExam.student.nim,
        studentName: matchedExam.student.name,
        kelas: rawKelas || matchedExam.student.kelas,
        examType: parsedExamType,
        date: dateKey,
        startTime,
        endTime,
        timeLabel,
        room: rawRoom,
        paniteraId: panMatch.panitera.id,
        paniteraName: panMatch.panitera.name,
        pembimbing1Id: pembimbing1?.id ?? matchedExam.pembimbing1Id,
        pembimbing1Name: pembimbing1?.name ?? '-',
        pembimbing2Id: pembimbing2?.id ?? matchedExam.pembimbing2Id,
        pembimbing2Name: pembimbing2?.name ?? '-',
        ketuaPengujiId: ketuaMatch.lecturer.id,
        ketuaPengujiName: ketuaMatch.lecturer.name,
        penguji1Id: p1Match.lecturer.id,
        penguji1Name: p1Match.lecturer.name,
        penguji2Id: p2Match.lecturer.id,
        penguji2Name: p2Match.lecturer.name,
      };

      // Reserve this valid row's slot in the conflict pool so subsequent rows are checked against it
      pool.push({
        examId: matchedExam.id,
        studentNim: matchedExam.student.nim,
        studentName: matchedExam.student.name,
        examType: parsedExamType,
        dateKey,
        startMin,
        endMin,
        timeLabel,
        assignments: buildAssignmentsForIds(
          {
            pembimbing1Id: payload.pembimbing1Id,
            pembimbing2Id: payload.pembimbing2Id,
            ketuaPengujiId: payload.ketuaPengujiId,
            penguji1Id: payload.penguji1Id,
            penguji2Id: payload.penguji2Id,
          },
          lecturers
        ),
      });
    }

    previewRows.push({
      rowNumber,
      rawNim,
      rawName: matchedExam?.student.name ?? rawName,
      rawKelas: rawKelas || matchedExam?.student.kelas || '',
      rawExamType,
      rawDate: rawDateDisplay,
      rawStartTime: rawStartDisplay,
      rawEndTime: rawEndDisplay,
      rawRoom,
      rawPanitera,
      rawPembimbing,
      rawKetua,
      rawPenguji1,
      rawPenguji2,
      status: isError ? 'error' : isConflict ? 'conflict' : 'valid',
      errors,
      conflicts,
      payload,
    });
  }

  return {
    rows: previewRows,
    skippedSampleRows,
    validCount: previewRows.filter((r) => r.status === 'valid').length,
    conflictCount: previewRows.filter((r) => r.status === 'conflict').length,
    errorCount: previewRows.filter((r) => r.status === 'error').length,
  };
}

function buildTemplateSampleRows(
  lecturers: Lecturer[],
  paniteras: PaniteraOfficer[]
): string[][] {
  const lec = (idx: number, fallback: string) => lecturers[idx]?.name ?? fallback;
  const pan = (idx: number, fallback: string) => paniteras[idx]?.name ?? fallback;

  return [
    [
      '[CONTOH 1 - HAPUS]',
      '[CONTOH - HAPUS] Nama Mahasiswa A',
      'REG',
      'Seminar Proposal',
      '2026-06-15',
      '08:00',
      '09:05',
      'R-Lab 1 JTRR',
      pan(0, 'Dra. Sri Wahyuni, M.Kes'),
      `${lec(0, 'Nama Pembimbing 1')}; ${lec(1, 'Nama Pembimbing 2')}`,
      lec(2, 'Nama Ketua Penguji'),
      lec(3, 'Nama Penguji I'),
      lec(4, 'Nama Penguji II'),
    ],
    [
      '[CONTOH 2 - HAPUS]',
      '[CONTOH - HAPUS] Nama Mahasiswa B',
      'RPL JT',
      'Sidang Hasil',
      '2026-06-15',
      '09:25',
      '10:30',
      'R-Lab 2 JTRR',
      pan(1, pan(0, 'Dra. Sri Wahyuni, M.Kes')),
      lec(1, 'Nama Pembimbing'),
      lec(2, 'Nama Ketua Penguji'),
      lec(5, 'Nama Penguji I'),
      lec(6, 'Nama Penguji II'),
    ],
  ];
}

export function downloadPlottingTemplateXlsx(
  exams: ExamRecord[],
  lecturers: Lecturer[],
  paniteras: PaniteraOfficer[]
): void {
  const headers = [...BULK_PLOTTING_HEADERS];
  const sampleRows = buildTemplateSampleRows(lecturers, paniteras);

  const wsTemplate = XLSX.utils.aoa_to_sheet([headers, ...sampleRows]);
  wsTemplate['!cols'] = headers.map((header, idx) => {
    const maxLen = Math.max(header.length, ...sampleRows.map((r) => (r[idx] || '').length));
    return { wch: Math.min(Math.max(maxLen + 4, 16), 44) };
  });

  // Sheet 2: Reference list of D IV data for easy copy-paste
  const refRows: string[][] = [
    ['DAFTAR REFERENSI DATA D IV E-XPOSE (Untuk Copy-Paste ke Sheet Template Plotting)'],
    ['Catatan: Minimal jeda antar sidang dosen yang sama adalah 20 menit (mis. selesai 09:05, mulai paling awal 09:25).'],
    ['Catatan Pembimbing: Isi 1 dosen, atau 2 dosen dipisahkan titik koma (;).'],
    [],
    ['--- DAFTAR MAHASISWA D IV ---'],
    ['NIM', 'Nama Mahasiswa', 'Kelas', 'Jenis Sidang Saat Ini', 'Status Jadwal'],
    ...exams.map((ex) => [
      ex.student.nim,
      ex.student.name,
      ex.student.kelas,
      formatShortExamType(ex.examType),
      ex.schedule.isScheduled ? `${ex.schedule.date} (${ex.schedule.time})` : 'Belum Terjadwal',
    ]),
    [],
    ['--- DAFTAR DOSEN D IV ---'],
    ['NIP', 'Nama Lengkap & Gelar', 'Bidang Keahlian'],
    ...lecturers.map((l) => [l.nip, l.name, l.expertise || '-']),
    [],
    ['--- DAFTAR PANITERA D IV ---'],
    ['NIP / ID Pegawai', 'Nama Lengkap & Gelar', 'Unit Tugas'],
    ...paniteras.map((p) => [p.nip, p.name, p.unit || '-']),
  ];

  const wsRef = XLSX.utils.aoa_to_sheet(refRows);
  wsRef['!cols'] = [{ wch: 24 }, { wch: 38 }, { wch: 26 }, { wch: 22 }, { wch: 28 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, wsTemplate, 'Template Plotting');
  XLSX.utils.book_append_sheet(wb, wsRef, 'Referensi Data D IV');
  XLSX.writeFile(wb, 'Template_Plotting_Massal_E-XPOSE_D4.xlsx');
}
