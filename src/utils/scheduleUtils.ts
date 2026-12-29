import { ExamRecord, ExamTimerState } from '../types/exam';
import { isExamFullyGraded, isExamInProgress } from './pdfUtils';

export type RealtimeExamPhase = 'ongoing' | 'upcoming' | 'completed' | 'unscheduled';

export interface ScheduleWindow {
  dateKey: string; // YYYY-MM-DD
  startMs: number;
  endMs: number;
}

export const MONITORING_MAX_ITEMS = 10;

export interface MonitoringListItem {
  exam: ExamRecord;
  status: 'ongoing' | 'upcoming' | 'examined' | 'unscheduled';
}

export interface MonitoringListResult {
  items: MonitoringListItem[];
  totalAvailableInTab: number;
  isRotated: boolean;
  rotationPage: number;
  totalRotationPages: number;
  todayCount: number;
  hidingUnscheduledDueToQuota: boolean;
}

export function getTodayDateKey(nowMs: number = Date.now()): string {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseScheduleDateKey(dateStr: string): string {
  const clean = String(dateStr || '').trim();
  if (!clean) return '';

  const isoMatch = clean.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  const dmyMatch = clean.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmyMatch) {
    const [, d, m, y] = dmyMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  return '';
}

export function parseScheduleWindow(dateStr: string, timeStr: string): ScheduleWindow | null {
  const dateKey = parseScheduleDateKey(dateStr);
  if (!dateKey) return null;

  const [year, month, day] = dateKey.split('-').map(Number);
  if (!year || !month || !day) return null;

  const timeMatches = Array.from(String(timeStr || '').matchAll(/(\d{1,2})[:.](\d{2})/g));
  if (timeMatches.length >= 1) {
    const startH = Math.min(23, Math.max(0, Number(timeMatches[0][1])));
    const startM = Math.min(59, Math.max(0, Number(timeMatches[0][2])));
    const startMs = new Date(year, month - 1, day, startH, startM, 0, 0).getTime();

    let endMs = startMs + 90 * 60 * 1000;
    if (timeMatches.length >= 2) {
      const endH = Math.min(23, Math.max(0, Number(timeMatches[1][1])));
      const endM = Math.min(59, Math.max(0, Number(timeMatches[1][2])));
      const candidateEnd = new Date(year, month - 1, day, endH, endM, 0, 0).getTime();
      endMs = candidateEnd > startMs ? candidateEnd : startMs + 65 * 60 * 1000;
    }

    return { dateKey, startMs, endMs };
  }

  return {
    dateKey,
    startMs: new Date(year, month - 1, day, 8, 0, 0, 0).getTime(),
    endMs: new Date(year, month - 1, day, 17, 0, 0, 0).getTime(),
  };
}

export function getExamRealtimePhase(
  exam: ExamRecord,
  timer?: ExamTimerState,
  nowMs: number = Date.now()
): RealtimeExamPhase {
  if (!exam.schedule.isScheduled) return 'unscheduled';
  if (isExamFullyGraded(exam)) return 'completed';
  if (isExamInProgress(exam, timer)) return 'ongoing';

  const win = parseScheduleWindow(exam.schedule.date, exam.schedule.time);
  if (win) {
    if (nowMs >= win.startMs && nowMs < win.endMs) return 'ongoing';
    if (nowMs >= win.endMs) return 'completed';
  }

  return 'upcoming';
}

const PHASE_PRIORITY: Record<RealtimeExamPhase, number> = {
  ongoing: 0,
  upcoming: 1,
  completed: 2,
  unscheduled: 3,
};

export function compareExamsRealtime(
  a: ExamRecord,
  b: ExamRecord,
  examTimers: Record<string, ExamTimerState>,
  nowMs: number = Date.now()
): number {
  const phaseA = getExamRealtimePhase(a, examTimers[a.id], nowMs);
  const phaseB = getExamRealtimePhase(b, examTimers[b.id], nowMs);

  if (phaseA !== phaseB) {
    return PHASE_PRIORITY[phaseA] - PHASE_PRIORITY[phaseB];
  }

  const todayKey = getTodayDateKey(nowMs);
  const winA = parseScheduleWindow(a.schedule.date, a.schedule.time);
  const winB = parseScheduleWindow(b.schedule.date, b.schedule.time);
  const dateA = winA?.dateKey ?? '9999-12-31';
  const dateB = winB?.dateKey ?? '9999-12-31';

  if (phaseA === 'ongoing' || phaseA === 'upcoming') {
    const todayRankA = dateA === todayKey ? 0 : dateA > todayKey ? 1 : 2;
    const todayRankB = dateB === todayKey ? 0 : dateB > todayKey ? 1 : 2;
    if (todayRankA !== todayRankB) return todayRankA - todayRankB;

    if (dateA !== dateB) return dateA.localeCompare(dateB);

    const startA = winA?.startMs ?? Number.MAX_SAFE_INTEGER;
    const startB = winB?.startMs ?? Number.MAX_SAFE_INTEGER;
    if (startA !== startB) return startA - startB;
  } else if (phaseA === 'completed') {
    const todayRankA = dateA === todayKey ? 0 : dateA > todayKey ? 1 : 2;
    const todayRankB = dateB === todayKey ? 0 : dateB > todayKey ? 1 : 2;
    if (todayRankA !== todayRankB) return todayRankA - todayRankB;

    if (dateA !== dateB) {
      return todayRankA === 2 ? dateB.localeCompare(dateA) : dateA.localeCompare(dateB);
    }

    const startA = winA?.startMs ?? Number.MAX_SAFE_INTEGER;
    const startB = winB?.startMs ?? Number.MAX_SAFE_INTEGER;
    if (startA !== startB) return startA - startB;
  }

  return a.student.name.localeCompare(b.student.name, 'id');
}

export function sortExamsRealtime(
  exams: ExamRecord[],
  examTimers: Record<string, ExamTimerState>,
  nowMs: number = Date.now()
): ExamRecord[] {
  return [...exams].sort((a, b) => compareExamsRealtime(a, b, examTimers, nowMs));
}

function rotateSliceWithPinning(
  pool: ExamRecord[],
  maxItems: number,
  rotationTick: number,
  examTimers: Record<string, ExamTimerState>,
  nowMs: number
): { items: ExamRecord[]; page: number; totalPages: number } {
  if (pool.length <= maxItems) {
    return { items: pool, page: 0, totalPages: 1 };
  }

  const ongoing = pool.filter(
    (exam) => getExamRealtimePhase(exam, examTimers[exam.id], nowMs) === 'ongoing'
  );
  const pinnedOngoing = ongoing.slice(0, Math.min(9, maxItems));
  const pinnedIds = new Set(pinnedOngoing.map((e) => e.id));
  const rotatable = pool.filter((e) => !pinnedIds.has(e.id));

  const remainingSlots = Math.max(0, maxItems - pinnedOngoing.length);
  if (remainingSlots === 0 || rotatable.length === 0) {
    return { items: pinnedOngoing, page: 0, totalPages: 1 };
  }

  const totalPages = Math.max(1, Math.ceil(rotatable.length / remainingSlots));
  const page = ((rotationTick % totalPages) + totalPages) % totalPages;
  const start = page * remainingSlots;

  let slice = rotatable.slice(start, start + remainingSlots);
  if (slice.length < remainingSlots && rotatable.length > remainingSlots) {
    const needed = remainingSlots - slice.length;
    slice = [...slice, ...rotatable.slice(0, needed)];
  }

  const combined = sortExamsRealtime([...pinnedOngoing, ...slice], examTimers, nowMs);
  return { items: combined, page, totalPages };
}

function mapExamToMonitoringItem(
  exam: ExamRecord,
  examTimers: Record<string, ExamTimerState>,
  nowMs: number
): MonitoringListItem {
  const phase = getExamRealtimePhase(exam, examTimers[exam.id], nowMs);
  const status: MonitoringListItem['status'] =
    phase === 'completed'
      ? 'examined'
      : phase === 'ongoing'
        ? 'ongoing'
        : phase === 'upcoming'
          ? 'upcoming'
          : 'unscheduled';
  return { exam, status };
}

export function buildMonitoringList(params: {
  exams: ExamRecord[];
  examTimers: Record<string, ExamTimerState>;
  tab: 'all' | 'examined' | 'upcoming' | 'unscheduled';
  nowMs: number;
  rotationTick: number;
  maxItems?: number;
}): MonitoringListResult {
  const {
    exams,
    examTimers,
    tab,
    nowMs,
    rotationTick,
    maxItems = MONITORING_MAX_ITEMS,
  } = params;

  const todayKey = getTodayDateKey(nowMs);
  // Kecualikan sesi berstatus 'ongoing' dari Daftar Jadwal & Peserta Teruji di kanan
  // karena sesi aktif sudah ditampilkan pada area Sidang Sedang Berlangsung di kiri.
  const scheduledExams = exams.filter(
    (e) =>
      e.schedule.isScheduled &&
      getExamRealtimePhase(e, examTimers[e.id], nowMs) !== 'ongoing'
  );
  const unscheduledExams = exams
    .filter((e) => !e.schedule.isScheduled)
    .sort((a, b) => a.student.name.localeCompare(b.student.name, 'id'));

  const todayScheduled = sortExamsRealtime(
    scheduledExams.filter((e) => parseScheduleDateKey(e.schedule.date) === todayKey),
    examTimers,
    nowMs
  );
  const nextDaysScheduled = sortExamsRealtime(
    scheduledExams.filter((e) => {
      const key = parseScheduleDateKey(e.schedule.date);
      return key !== '' && key > todayKey;
    }),
    examTimers,
    nowMs
  );
  const pastDaysScheduled = sortExamsRealtime(
    scheduledExams.filter((e) => {
      const key = parseScheduleDateKey(e.schedule.date);
      return key === '' || key < todayKey;
    }),
    examTimers,
    nowMs
  );

  if (tab === 'examined') {
    const pool = sortExamsRealtime(
      scheduledExams.filter(
        (e) => getExamRealtimePhase(e, examTimers[e.id], nowMs) === 'completed'
      ),
      examTimers,
      nowMs
    );
    const rotated = rotateSliceWithPinning(pool, maxItems, rotationTick, examTimers, nowMs);
    return {
      items: rotated.items.map((e) => mapExamToMonitoringItem(e, examTimers, nowMs)),
      totalAvailableInTab: pool.length,
      isRotated: rotated.totalPages > 1,
      rotationPage: rotated.page,
      totalRotationPages: rotated.totalPages,
      todayCount: todayScheduled.length,
      hidingUnscheduledDueToQuota: false,
    };
  }

  if (tab === 'upcoming') {
    const pool = sortExamsRealtime(
      scheduledExams.filter(
        (e) => getExamRealtimePhase(e, examTimers[e.id], nowMs) === 'upcoming'
      ),
      examTimers,
      nowMs
    );
    const rotated = rotateSliceWithPinning(pool, maxItems, rotationTick, examTimers, nowMs);
    return {
      items: rotated.items.map((e) => mapExamToMonitoringItem(e, examTimers, nowMs)),
      totalAvailableInTab: pool.length,
      isRotated: rotated.totalPages > 1,
      rotationPage: rotated.page,
      totalRotationPages: rotated.totalPages,
      todayCount: todayScheduled.length,
      hidingUnscheduledDueToQuota: false,
    };
  }

  if (tab === 'unscheduled') {
    const totalPages = Math.max(1, Math.ceil(unscheduledExams.length / maxItems));
    const page = ((rotationTick % totalPages) + totalPages) % totalPages;
    const start = page * maxItems;
    const slice =
      unscheduledExams.length <= maxItems
        ? unscheduledExams
        : unscheduledExams.slice(start, start + maxItems);
    return {
      items: slice.map((e) => ({ exam: e, status: 'unscheduled' as const })),
      totalAvailableInTab: unscheduledExams.length,
      isRotated: totalPages > 1,
      rotationPage: page,
      totalRotationPages: totalPages,
      todayCount: todayScheduled.length,
      hidingUnscheduledDueToQuota: false,
    };
  }

  // tab === 'all':
  // 1) Jika jadwal hari berjalan (non-ongoing) memenuhi kuota >= 10: rotasi khusus jadwal hari berjalan,
  //    jangan tampilkan Belum Terjadwal dan jangan dicampur hari lain.
  if (todayScheduled.length >= maxItems) {
    const rotatedToday = rotateSliceWithPinning(
      todayScheduled,
      maxItems,
      rotationTick,
      examTimers,
      nowMs
    );
    return {
      items: rotatedToday.items.map((e) => mapExamToMonitoringItem(e, examTimers, nowMs)),
      totalAvailableInTab: scheduledExams.length + unscheduledExams.length,
      isRotated: rotatedToday.totalPages > 1,
      rotationPage: rotatedToday.page,
      totalRotationPages: rotatedToday.totalPages,
      todayCount: todayScheduled.length,
      hidingUnscheduledDueToQuota: unscheduledExams.length > 0,
    };
  }

  // 2) Jika hari berjalan < 10: tampilkan seluruh jadwal hari berjalan terlebih dahulu,
  //    lalu lanjutkan ke jadwal hari berikutnya secara berurutan tanggal & jam (dan hari lalu jika masih sisa).
  const remainingAfterToday = maxItems - todayScheduled.length;
  const followUpScheduled = [...nextDaysScheduled, ...pastDaysScheduled];

  let selectedFollowUp = followUpScheduled;
  let rotationPage = 0;
  let totalRotationPages = 1;

  if (followUpScheduled.length > remainingAfterToday) {
    const rotatedFollowUp = rotateSliceWithPinning(
      followUpScheduled,
      remainingAfterToday,
      rotationTick,
      examTimers,
      nowMs
    );
    selectedFollowUp = rotatedFollowUp.items;
    rotationPage = rotatedFollowUp.page;
    totalRotationPages = rotatedFollowUp.totalPages;
  }

  const selectedScheduled = sortExamsRealtime(
    [...todayScheduled, ...selectedFollowUp],
    examTimers,
    nowMs
  );

  // 3) Tampilkan Belum Terjadwal HANYA jika total item terjadwal yang tampil < 10
  const remainingForUnscheduled = Math.max(0, maxItems - selectedScheduled.length);
  const selectedUnscheduled =
    remainingForUnscheduled > 0 ? unscheduledExams.slice(0, remainingForUnscheduled) : [];

  const finalItems: MonitoringListItem[] = [
    ...selectedScheduled.map((e) => mapExamToMonitoringItem(e, examTimers, nowMs)),
    ...selectedUnscheduled.map((e) => ({ exam: e, status: 'unscheduled' as const })),
  ];

  return {
    items: finalItems,
    totalAvailableInTab: scheduledExams.length + unscheduledExams.length,
    isRotated: totalRotationPages > 1,
    rotationPage,
    totalRotationPages,
    todayCount: todayScheduled.length,
    hidingUnscheduledDueToQuota: remainingForUnscheduled === 0 && unscheduledExams.length > 0,
  };
}
