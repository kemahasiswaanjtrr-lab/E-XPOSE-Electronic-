import { ExamRecord, ExamTimerState, Lecturer, PaniteraOfficer } from '../types/exam';
import {
  buildDynamicExamAgenda,
  computeActualExamElapsedSeconds,
  computeExaminerAverage,
  computeGuidanceAverage,
  computeSkripsiFinalScore,
  convertScoreToGrade,
  detectGradeScaleType,
  formatActualDurationStopReason,
  formatEpochToWibClock,
  formatTimerClock,
  isExamFullyGraded,
  isExamInProgress,
  normalizeExamTimerState,
  resolveExamActualDuration,
} from './pdfUtils';

export type RecapScopeValue = 'gabungan' | 'reguler' | 'rpl_all' | `sub:${string}`;

export interface RecapScopeOption {
  value: RecapScopeValue;
  label: string;
  shortLabel: string;
  count: number;
}

export interface RecapClassStat {
  kelasName: string;
  scaleType: 'Reguler' | 'RPL';
  terdaftar: number;
  terjadwal: number;
  belumTerjadwal: number;
  sedangBerjalan: number;
  proposalCount: number;
  skripsiCount: number;
  sudahTeruji: number;
  belumTeruji: number;
  lockedDurationCount: number;
  avgDurationSeconds: number | null;
  avgDurationLabel: string;
}

export interface RecapDosenStat {
  lec: Lecturer;
  ketuaCount: number;
  penguji1Count: number;
  penguji2Count: number;
  totalDiuji: number;
  pembimbing1Count: number;
  pembimbing2Count: number;
  totalBimbingan: number;
  totalBeban: number;
  selesaiCount: number;
}

export interface RecapPaniteraStat {
  pan: PaniteraOfficer;
  total: number;
  berjalan: number;
  selesai: number;
}

export interface RecapScoreRecord {
  exam: ExamRecord;
  isComplete: boolean;
  ketuaScore: number | null;
  penguji1Score: number | null;
  penguji2Score: number | null;
  examinerAvg: number | null;
  examinerMin: number | null;
  examinerMax: number | null;
  examinerSpread: number | null;
  guidanceAvg: number | null;
  finalScore: number | null;
  gradeLambang: string;
  gradeAngkaMutu: string;
  gradePredicate: string;
  scaleType: 'Reguler' | 'RPL';
}

export interface RecapDurationRecord {
  exam: ExamRecord;
  actual: ReturnType<typeof resolveExamActualDuration>;
  elapsedSec: number;
  isRecorded: boolean;
  agendaMinutes: number;
  startLabel: string;
  endLabel: string;
  durationStateLabel: string;
}

export interface RecapAnalyticsSummary {
  scopeValue: RecapScopeValue;
  scopeLabel: string;
  filteredExams: ExamRecord[];
  terdaftar: number;
  terjadwal: number;
  belumTerjadwal: number;
  sedangBerjalan: number;
  sudahTeruji: number;
  belumTeruji: number;
  proposalCount: number;
  skripsiCount: number;
  classStats: RecapClassStat[];
  dosenStats: RecapDosenStat[];
  paniteraStats: RecapPaniteraStat[];
  scoreRecords: RecapScoreRecord[];
  scoreStats: {
    gradedCount: number;
    highestFinal: { score: number; studentName: string; grade: string } | null;
    lowestFinal: { score: number; studentName: string; grade: string } | null;
    avgFinal: number | null;
    avgExaminer: number | null;
    highestExaminerRaw: number | null;
    lowestExaminerRaw: number | null;
    avgSpread: number | null;
    maxSpread: { spread: number; studentName: string } | null;
    minSpread: { spread: number; studentName: string } | null;
    gradeDistribution: { label: string; count: number }[];
  };
  durationRecords: RecapDurationRecord[];
  durationStats: {
    lockedCount: number;
    recordedCount: number;
    avgSeconds: number | null;
    avgLabel: string;
    longest: { seconds: number; label: string; studentName: string } | null;
    fastest: { seconds: number; label: string; studentName: string } | null;
  };
}

export function normalizeKelasLabel(kelas?: string): string {
  return String(kelas || 'Reguler').trim() || 'Reguler';
}

export function buildRecapScopeOptions(exams: ExamRecord[]): RecapScopeOption[] {
  const regulerExams = exams.filter((e) => detectGradeScaleType(e.student.kelas) === 'Reguler');
  const rplExams = exams.filter((e) => detectGradeScaleType(e.student.kelas) === 'RPL');

  const rplSubNames = Array.from(
    new Set(rplExams.map((e) => normalizeKelasLabel(e.student.kelas)))
  ).sort((a, b) => a.localeCompare(b, 'id'));

  const options: RecapScopeOption[] = [
    {
      value: 'gabungan',
      label: 'Gabungan (Reguler & Seluruh RPL)',
      shortLabel: 'Gabungan',
      count: exams.length,
    },
    {
      value: 'reguler',
      label: 'Kelas Reguler',
      shortLabel: 'Reguler',
      count: regulerExams.length,
    },
    {
      value: 'rpl_all',
      label: 'Kelas RPL (Gabungan Semua Sub-Kelas)',
      shortLabel: 'RPL (Gabungan)',
      count: rplExams.length,
    },
  ];

  // Jika kelas RPL terbagi ke sub-kelas tertentu (mis. RPL Jateng, RPL Reg, RPL Sikes17), tampilkan pilihan masing-masing
  if (rplSubNames.length > 1 || (rplSubNames.length === 1 && rplSubNames[0] !== 'RPL')) {
    for (const subName of rplSubNames) {
      const subCount = exams.filter(
        (e) => normalizeKelasLabel(e.student.kelas) === subName
      ).length;
      options.push({
        value: `sub:${subName}`,
        label: `Sub-Kelas ${subName}`,
        shortLabel: subName,
        count: subCount,
      });
    }
  }

  return options;
}

export function filterExamsByRecapScope(
  exams: ExamRecord[],
  scope: RecapScopeValue
): ExamRecord[] {
  if (scope === 'gabungan') return exams;
  if (scope === 'reguler') {
    return exams.filter((e) => detectGradeScaleType(e.student.kelas) === 'Reguler');
  }
  if (scope === 'rpl_all') {
    return exams.filter((e) => detectGradeScaleType(e.student.kelas) === 'RPL');
  }
  if (scope.startsWith('sub:')) {
    const target = scope.slice(4);
    return exams.filter((e) => normalizeKelasLabel(e.student.kelas) === target);
  }
  return exams;
}

export function computeRecapAnalytics(params: {
  exams: ExamRecord[];
  lecturers: Lecturer[];
  paniteras: PaniteraOfficer[];
  examTimers: Record<string, ExamTimerState>;
  scope: RecapScopeValue;
  scopeLabel: string;
  nowMs: number;
}): RecapAnalyticsSummary {
  const { exams, lecturers, paniteras, examTimers, scope, scopeLabel, nowMs } = params;
  const filteredExams = filterExamsByRecapScope(exams, scope);

  const terdaftar = filteredExams.length;
  const terjadwal = filteredExams.filter((e) => e.schedule.isScheduled).length;
  const belumTerjadwal = terdaftar - terjadwal;
  const sudahTeruji = filteredExams.filter(
    (e) => e.schedule.isScheduled && isExamFullyGraded(e)
  ).length;
  const sedangBerjalan = filteredExams.filter((e) =>
    isExamInProgress(e, examTimers[e.id])
  ).length;
  const belumTeruji = terdaftar - sudahTeruji;
  const proposalCount = filteredExams.filter((e) => e.examType === 'Proposal').length;
  const skripsiCount = filteredExams.filter((e) => e.examType === 'Skripsi').length;

  const classNames = Array.from(
    new Set(filteredExams.map((e) => normalizeKelasLabel(e.student.kelas)))
  ).sort((a, b) => a.localeCompare(b, 'id'));

  const classStats: RecapClassStat[] = classNames.map((kelasName) => {
    const group = filteredExams.filter((e) => normalizeKelasLabel(e.student.kelas) === kelasName);
    const cTerdaftar = group.length;
    const cTerjadwal = group.filter((e) => e.schedule.isScheduled).length;
    const cBelumTerjadwal = cTerdaftar - cTerjadwal;
    const cSedangBerjalan = group.filter((e) => isExamInProgress(e, examTimers[e.id])).length;
    const cProposal = group.filter((e) => e.examType === 'Proposal').length;
    const cSkripsi = group.filter((e) => e.examType === 'Skripsi').length;
    const cSudahTeruji = group.filter(
      (e) => e.schedule.isScheduled && isExamFullyGraded(e)
    ).length;
    const cBelumTeruji = cTerdaftar - cSudahTeruji;

    const classLocked = group
      .map((e) => resolveExamActualDuration(e, examTimers[e.id]))
      .filter((d) => d.status === 'completed');
    const classAvgSec =
      classLocked.length > 0
        ? Math.round(
            classLocked.reduce((acc, d) => acc + computeActualExamElapsedSeconds(d, nowMs), 0) /
              classLocked.length
          )
        : null;

    return {
      kelasName,
      scaleType: detectGradeScaleType(kelasName),
      terdaftar: cTerdaftar,
      terjadwal: cTerjadwal,
      belumTerjadwal: cBelumTerjadwal,
      sedangBerjalan: cSedangBerjalan,
      proposalCount: cProposal,
      skripsiCount: cSkripsi,
      sudahTeruji: cSudahTeruji,
      belumTeruji: cBelumTeruji,
      lockedDurationCount: classLocked.length,
      avgDurationSeconds: classAvgSec,
      avgDurationLabel:
        classAvgSec !== null
          ? `${formatTimerClock(classAvgSec)} (${(classAvgSec / 60).toFixed(1)} mnt)`
          : '-',
    };
  });

  const dosenStats: RecapDosenStat[] = lecturers.map((lec) => {
    const ketuaCount = filteredExams.filter(
      (e) => e.schedule.isScheduled && e.ketuaPengujiId === lec.id
    ).length;
    const penguji1Count = filteredExams.filter(
      (e) => e.schedule.isScheduled && e.penguji1Id === lec.id
    ).length;
    const penguji2Count = filteredExams.filter(
      (e) => e.schedule.isScheduled && e.penguji2Id === lec.id
    ).length;
    const totalDiuji = ketuaCount + penguji1Count + penguji2Count;

    const pembimbing1Count = filteredExams.filter(
      (e) => e.schedule.isScheduled && e.pembimbing1Id === lec.id
    ).length;
    const pembimbing2Count = filteredExams.filter(
      (e) => e.schedule.isScheduled && e.pembimbing2Id === lec.id
    ).length;
    const totalBimbingan = pembimbing1Count + pembimbing2Count;

    const selesaiCount = filteredExams.filter(
      (e) =>
        e.schedule.isScheduled &&
        isExamFullyGraded(e) &&
        (e.ketuaPengujiId === lec.id ||
          e.penguji1Id === lec.id ||
          e.penguji2Id === lec.id)
    ).length;

    return {
      lec,
      ketuaCount,
      penguji1Count,
      penguji2Count,
      totalDiuji,
      pembimbing1Count,
      pembimbing2Count,
      totalBimbingan,
      totalBeban: totalDiuji + totalBimbingan,
      selesaiCount,
    };
  });

  const paniteraStats: RecapPaniteraStat[] = paniteras.map((pan) => {
    const handled = filteredExams.filter(
      (e) => e.schedule.isScheduled && e.schedule.paniteraId === pan.id
    );
    const selesai = handled.filter((e) => isExamFullyGraded(e)).length;
    const berjalan = handled.filter((e) => isExamInProgress(e, examTimers[e.id])).length;
    return {
      pan,
      total: handled.length,
      berjalan,
      selesai,
    };
  });

  // Statistik Nilai & Selisih Antar Penguji (untuk Skripsi yang sudah ada nilai penguji/final)
  const scoreRecords: RecapScoreRecord[] = filteredExams
    .filter((e) => e.schedule.isScheduled && e.examType === 'Skripsi')
    .map((exam) => {
      const kSk = exam.examinerEvaluations.ketuaPenguji.skripsi;
      const p1Sk = exam.examinerEvaluations.penguji1.skripsi;
      const p2Sk = exam.examinerEvaluations.penguji2.skripsi;

      const ketuaScore = kSk.submitted && kSk.examScore !== null ? kSk.examScore : null;
      const penguji1Score = p1Sk.submitted && p1Sk.examScore !== null ? p1Sk.examScore : null;
      const penguji2Score = p2Sk.submitted && p2Sk.examScore !== null ? p2Sk.examScore : null;

      const examinerScores = [ketuaScore, penguji1Score, penguji2Score].filter(
        (v): v is number => v !== null
      );

      const examinerMin = examinerScores.length >= 2 ? Math.min(...examinerScores) : null;
      const examinerMax = examinerScores.length >= 2 ? Math.max(...examinerScores) : null;
      const examinerSpread =
        examinerMin !== null && examinerMax !== null
          ? Number((examinerMax - examinerMin).toFixed(2))
          : null;

      const examinerAvg = computeExaminerAverage(exam);
      const guidanceAvg = computeGuidanceAverage(exam);
      const finalScore = computeSkripsiFinalScore(exam);
      const isComplete = isExamFullyGraded(exam) && finalScore !== null;
      const gradeInfo = convertScoreToGrade(finalScore, exam.student.kelas);

      return {
        exam,
        isComplete,
        ketuaScore,
        penguji1Score,
        penguji2Score,
        examinerAvg,
        examinerMin,
        examinerMax,
        examinerSpread,
        guidanceAvg,
        finalScore,
        gradeLambang: gradeInfo.lambang,
        gradeAngkaMutu: gradeInfo.angkaMutu,
        gradePredicate: gradeInfo.predicate,
        scaleType: gradeInfo.gradeScaleType,
      };
    })
    .filter(
      (r) =>
        r.finalScore !== null ||
        r.ketuaScore !== null ||
        r.penguji1Score !== null ||
        r.penguji2Score !== null
    )
    .sort((a, b) => {
      if (a.isComplete !== b.isComplete) return a.isComplete ? -1 : 1;
      const fa = a.finalScore ?? -1;
      const fb = b.finalScore ?? -1;
      if (fa !== fb) return fb - fa;
      return a.exam.student.name.localeCompare(b.exam.student.name, 'id');
    });

  const completedScores = scoreRecords.filter((r) => r.isComplete && r.finalScore !== null);
  const spreadRecords = scoreRecords.filter((r) => r.examinerSpread !== null);
  const scorePoolForRaw = completedScores.length > 0 ? completedScores : scoreRecords;
  const allRawExaminerScores = scorePoolForRaw.flatMap((r) =>
    [r.ketuaScore, r.penguji1Score, r.penguji2Score].filter((v): v is number => v !== null)
  );

  let highestFinal: { score: number; studentName: string; grade: string } | null = null;
  let lowestFinal: { score: number; studentName: string; grade: string } | null = null;
  let avgFinal: number | null = null;

  if (completedScores.length > 0) {
    const sorted = [...completedScores].sort(
      (a, b) => (b.finalScore ?? 0) - (a.finalScore ?? 0)
    );
    const top = sorted[0];
    const bottom = sorted[sorted.length - 1];
    highestFinal = {
      score: top.finalScore ?? 0,
      studentName: top.exam.student.name,
      grade: top.gradeLambang,
    };
    lowestFinal = {
      score: bottom.finalScore ?? 0,
      studentName: bottom.exam.student.name,
      grade: bottom.gradeLambang,
    };
    avgFinal = Number(
      (
        completedScores.reduce((sum, r) => sum + (r.finalScore ?? 0), 0) /
        completedScores.length
      ).toFixed(2)
    );
  }

  const examinerAvgs = scorePoolForRaw
    .map((r) => r.examinerAvg)
    .filter((v): v is number => v !== null);
  const avgExaminer =
    examinerAvgs.length > 0
      ? Number((examinerAvgs.reduce((s, v) => s + v, 0) / examinerAvgs.length).toFixed(2))
      : null;

  let avgSpread: number | null = null;
  let maxSpread: { spread: number; studentName: string } | null = null;
  let minSpread: { spread: number; studentName: string } | null = null;

  if (spreadRecords.length > 0) {
    const sortedSpread = [...spreadRecords].sort(
      (a, b) => (b.examinerSpread ?? 0) - (a.examinerSpread ?? 0)
    );
    avgSpread = Number(
      (
        spreadRecords.reduce((sum, r) => sum + (r.examinerSpread ?? 0), 0) /
        spreadRecords.length
      ).toFixed(2)
    );
    maxSpread = {
      spread: sortedSpread[0].examinerSpread ?? 0,
      studentName: sortedSpread[0].exam.student.name,
    };
    minSpread = {
      spread: sortedSpread[sortedSpread.length - 1].examinerSpread ?? 0,
      studentName: sortedSpread[sortedSpread.length - 1].exam.student.name,
    };
  }

  const gradeCountMap = new Map<string, number>();
  for (const r of completedScores) {
    if (r.gradeLambang !== '-') {
      gradeCountMap.set(r.gradeLambang, (gradeCountMap.get(r.gradeLambang) ?? 0) + 1);
    }
  }
  const gradeDistribution = Array.from(gradeCountMap.entries()).map(([label, count]) => ({
    label,
    count,
  }));

  // Statistik Durasi Lama Sidang
  const durationRecords: RecapDurationRecord[] = filteredExams
    .filter(
      (e) =>
        e.schedule.isScheduled || resolveExamActualDuration(e, examTimers[e.id]).status !== 'idle'
    )
    .map((ex) => {
      const normTimer = normalizeExamTimerState(ex.id, examTimers[ex.id]);
      const actual = resolveExamActualDuration(ex, normTimer);
      const elapsedSec = computeActualExamElapsedSeconds(actual, nowMs);
      const agendaInfo = buildDynamicExamAgenda(normTimer);
      const isRecorded = actual.status !== 'idle' && actual.startedAtEpochMs !== null;
      const durationStateLabel =
        actual.status === 'completed'
          ? formatActualDurationStopReason(actual.stoppedReason)
          : actual.status === 'running'
            ? 'Sedang Berjalan'
            : actual.status === 'paused'
              ? 'Dijeda'
              : 'Belum Dimulai';
      return {
        exam: ex,
        actual,
        elapsedSec,
        isRecorded,
        agendaMinutes: agendaInfo.totalMinutes,
        startLabel: formatEpochToWibClock(actual.startedAtEpochMs),
        endLabel: formatEpochToWibClock(actual.endedAtEpochMs),
        durationStateLabel,
      };
    })
    .sort((a, b) => {
      const rank = (st: string) =>
        st === 'completed' ? 0 : st === 'running' ? 1 : st === 'paused' ? 2 : 3;
      const ra = rank(a.actual.status);
      const rb = rank(b.actual.status);
      if (ra !== rb) return ra - rb;
      return b.elapsedSec - a.elapsedSec;
    });

  const lockedDurations = durationRecords.filter((r) => r.actual.status === 'completed');
  const recordedDurations = durationRecords.filter((r) => r.isRecorded);
  const statPoolDurations = lockedDurations.length > 0 ? lockedDurations : recordedDurations;

  const avgDurationSeconds =
    statPoolDurations.length > 0
      ? Math.round(
          statPoolDurations.reduce((sum, r) => sum + r.elapsedSec, 0) / statPoolDurations.length
        )
      : null;

  let longest: { seconds: number; label: string; studentName: string } | null = null;
  let fastest: { seconds: number; label: string; studentName: string } | null = null;
  if (statPoolDurations.length > 0) {
    const sortedDur = [...statPoolDurations].sort((a, b) => b.elapsedSec - a.elapsedSec);
    const maxRec = sortedDur[0];
    const minRec = sortedDur[sortedDur.length - 1];
    longest = {
      seconds: maxRec.elapsedSec,
      label: `${formatTimerClock(maxRec.elapsedSec)} (${(maxRec.elapsedSec / 60).toFixed(1)} mnt)`,
      studentName: maxRec.exam.student.name,
    };
    fastest = {
      seconds: minRec.elapsedSec,
      label: `${formatTimerClock(minRec.elapsedSec)} (${(minRec.elapsedSec / 60).toFixed(1)} mnt)`,
      studentName: minRec.exam.student.name,
    };
  }

  return {
    scopeValue: scope,
    scopeLabel,
    filteredExams,
    terdaftar,
    terjadwal,
    belumTerjadwal,
    sedangBerjalan,
    sudahTeruji,
    belumTeruji,
    proposalCount,
    skripsiCount,
    classStats,
    dosenStats,
    paniteraStats,
    scoreRecords,
    scoreStats: {
      gradedCount: completedScores.length,
      highestFinal,
      lowestFinal,
      avgFinal,
      avgExaminer,
      highestExaminerRaw:
        allRawExaminerScores.length > 0 ? Math.max(...allRawExaminerScores) : null,
      lowestExaminerRaw:
        allRawExaminerScores.length > 0 ? Math.min(...allRawExaminerScores) : null,
      avgSpread,
      maxSpread,
      minSpread,
      gradeDistribution,
    },
    durationRecords,
    durationStats: {
      lockedCount: lockedDurations.length,
      recordedCount: recordedDurations.length,
      avgSeconds: avgDurationSeconds,
      avgLabel:
        avgDurationSeconds !== null
          ? `${formatTimerClock(avgDurationSeconds)} (${(avgDurationSeconds / 60).toFixed(1)} mnt)`
          : '-',
      longest,
      fastest,
    },
  };
}
