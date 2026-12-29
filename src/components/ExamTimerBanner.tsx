import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  Check,
  Clock,
  Lock,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Timer,
  Volume2,
  X,
} from 'lucide-react';
import { useExam } from '../context/ExamContext';
import { EXAM_TIMER_SEGMENTS } from '../data/initialData';
import { ExamRecord, ExamTimerSegmentKey } from '../types/exam';
import {
  buildDynamicExamAgenda,
  computeActualExamElapsedSeconds,
  computeTimerRemainingSeconds,
  findLecturer,
  formatActualDurationStopReason,
  formatExamTypeLabel,
  formatTimerClock,
  normalizeExamTimerState,
  resolveExamActualDuration,
} from '../utils/pdfUtils';
import {
  playCountdownTickSound,
  playOneMinuteWarningSound,
  playTimeUpAlarmSound,
  unlockTimerAudio,
} from '../utils/timerAudio';

interface ExamTimerBannerProps {
  exam: ExamRecord;
  canControl: boolean;
  roleLabel: string;
}

export function ExamTimerBanner({ exam, canControl, roleLabel }: ExamTimerBannerProps) {
  const {
    lecturers,
    examTimers,
    selectExamTimerSegment,
    startExamTimer,
    pauseExamTimer,
    resetExamTimer,
    setAllExamSegmentDurations,
    dismissTimerAlert,
    finishExamTimer,
    showToast,
  } = useExam();

  const timer = normalizeExamTimerState(exam.id, examTimers[exam.id]);
  const activeSegment = timer.activeSegment;
  const activeSegState = timer.segments[activeSegment];
  const durationSeconds = activeSegState.durationSeconds;
  const status = activeSegState.status;

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [showDurationSettings, setShowDurationSettings] = useState<boolean>(false);
  const [segmentInputs, setSegmentInputs] = useState<Record<ExamTimerSegmentKey, string>>(() => ({
    presentasi: String(Math.max(1, Math.round(timer.segments.presentasi.durationSeconds / 60))),
    ketuaPenguji: String(Math.max(1, Math.round(timer.segments.ketuaPenguji.durationSeconds / 60))),
    penguji1: String(Math.max(1, Math.round(timer.segments.penguji1.durationSeconds / 60))),
    penguji2: String(Math.max(1, Math.round(timer.segments.penguji2.durationSeconds / 60))),
    diskusiKeputusan: String(
      Math.max(1, Math.round(timer.segments.diskusiKeputusan.durationSeconds / 60))
    ),
  }));

  const warnedOneMinuteRef = useRef<string | null>(null);
  const lastTickSecRef = useRef<number | null>(null);
  const triggeredFinishRef = useRef<string | null>(null);

  useEffect(() => {
    const t = normalizeExamTimerState(exam.id, examTimers[exam.id]);
    setSegmentInputs({
      presentasi: String(Math.max(1, Math.round(t.segments.presentasi.durationSeconds / 60))),
      ketuaPenguji: String(Math.max(1, Math.round(t.segments.ketuaPenguji.durationSeconds / 60))),
      penguji1: String(Math.max(1, Math.round(t.segments.penguji1.durationSeconds / 60))),
      penguji2: String(Math.max(1, Math.round(t.segments.penguji2.durationSeconds / 60))),
      diskusiKeputusan: String(
        Math.max(1, Math.round(t.segments.diskusiKeputusan.durationSeconds / 60))
      ),
    });
  }, [
    exam.id,
    examTimers,
    timer.segments.presentasi.durationSeconds,
    timer.segments.ketuaPenguji.durationSeconds,
    timer.segments.penguji1.durationSeconds,
    timer.segments.penguji2.durationSeconds,
    timer.segments.diskusiKeputusan.durationSeconds,
  ]);

  const actualDuration = resolveExamActualDuration(exam, timer);

  useEffect(() => {
    if (status !== 'running' && actualDuration.status !== 'running') {
      setNowMs(Date.now());
      return;
    }
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 250);
    return () => window.clearInterval(id);
  }, [status, activeSegment, actualDuration.status]);

  const remainingSeconds = computeTimerRemainingSeconds(timer, nowMs, activeSegment);
  const actualElapsedSeconds = computeActualExamElapsedSeconds(actualDuration, nowMs);
  const runSignature = `${exam.id}-${activeSegment}-${activeSegState.lastStartedEpochMs ?? 0}-${durationSeconds}`;

  useEffect(() => {
    if (status === 'idle') {
      warnedOneMinuteRef.current = null;
      lastTickSecRef.current = null;
      triggeredFinishRef.current = null;
      return;
    }

    if (status === 'running') {
      if (
        remainingSeconds <= 60 &&
        remainingSeconds > 0 &&
        warnedOneMinuteRef.current !== runSignature
      ) {
        warnedOneMinuteRef.current = runSignature;
        playOneMinuteWarningSound();
      }

      if (remainingSeconds <= 10 && remainingSeconds > 0) {
        if (lastTickSecRef.current !== remainingSeconds) {
          lastTickSecRef.current = remainingSeconds;
          playCountdownTickSound();
        }
      }

      if (remainingSeconds <= 0 && triggeredFinishRef.current !== runSignature) {
        triggeredFinishRef.current = runSignature;
        playTimeUpAlarmSound();
        finishExamTimer(exam.id, activeSegment);
      }
    }
  }, [status, remainingSeconds, runSignature, exam.id, activeSegment, finishExamTimer]);

  const isOneMinuteZone = status === 'running' && remainingSeconds <= 60 && remainingSeconds > 10;
  const isTenSecondZone = status === 'running' && remainingSeconds <= 10 && remainingSeconds > 0;
  const isFinished = status === 'finished' || (status === 'running' && remainingSeconds <= 0);
  const showFullRedAlert = isFinished && !activeSegState.alertDismissed;

  const progressPct =
    durationSeconds > 0
      ? Math.max(0, Math.min(100, Math.round((remainingSeconds / durationSeconds) * 100)))
      : 0;

  const agendaSummary = buildDynamicExamAgenda(timer);

  const segmentOwners: Record<ExamTimerSegmentKey, string> = {
    presentasi: exam.student.name,
    ketuaPenguji: findLecturer(lecturers, exam.ketuaPengujiId)?.name ?? 'Belum Di-plot',
    penguji1: findLecturer(lecturers, exam.penguji1Id)?.name ?? 'Belum Di-plot',
    penguji2: findLecturer(lecturers, exam.penguji2Id)?.name ?? 'Belum Di-plot',
    diskusiKeputusan: 'Rapat Dewan Penguji',
  };

  const activeSegmentMeta =
    EXAM_TIMER_SEGMENTS.find((s) => s.key === activeSegment) ?? EXAM_TIMER_SEGMENTS[0];
  const activeIdx = EXAM_TIMER_SEGMENTS.findIndex((s) => s.key === activeSegment);
  const nextSegmentMeta =
    activeIdx >= 0 && activeIdx < EXAM_TIMER_SEGMENTS.length - 1
      ? EXAM_TIMER_SEGMENTS[activeIdx + 1]
      : null;

  const handleApplyAllDurations = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canControl) return;
    unlockTimerAudio();
    const parsed: Record<ExamTimerSegmentKey, number> = {
      presentasi: Math.max(1, Math.min(180, Math.round(Number(segmentInputs.presentasi) || 15))),
      ketuaPenguji: Math.max(1, Math.min(180, Math.round(Number(segmentInputs.ketuaPenguji) || 15))),
      penguji1: Math.max(1, Math.min(180, Math.round(Number(segmentInputs.penguji1) || 15))),
      penguji2: Math.max(1, Math.min(180, Math.round(Number(segmentInputs.penguji2) || 15))),
      diskusiKeputusan: Math.max(
        1,
        Math.min(180, Math.round(Number(segmentInputs.diskusiKeputusan) || 5))
      ),
    };
    setAllExamSegmentDurations(exam.id, parsed);
    setShowDurationSettings(false);
    const totalAgendaMin =
      5 +
      parsed.presentasi +
      parsed.ketuaPenguji +
      parsed.penguji1 +
      parsed.penguji2 +
      parsed.diskusiKeputusan;
    showToast(
      'Alokasi Waktu Sesi Disimpan',
      `Presentasi ${parsed.presentasi} mnt · Ketua ${parsed.ketuaPenguji} mnt · P1 ${parsed.penguji1} mnt · P2 ${parsed.penguji2} mnt · Rapat ${parsed.diskusiKeputusan} mnt (Total Agenda: ${totalAgendaMin} menit).`
    );
  };

  const handleStartOrResume = () => {
    if (!canControl) return;
    unlockTimerAudio();
    startExamTimer(exam.id, activeSegment);
  };

  const handlePause = () => {
    if (!canControl) return;
    pauseExamTimer(exam.id, activeSegment);
  };

  const handleReset = () => {
    if (!canControl) return;
    warnedOneMinuteRef.current = null;
    lastTickSecRef.current = null;
    triggeredFinishRef.current = null;
    resetExamTimer(exam.id, activeSegment);
  };

  const handleAdvanceToNextSegment = () => {
    if (!canControl || !nextSegmentMeta) return;
    unlockTimerAudio();
    dismissTimerAlert(exam.id, activeSegment);
    selectExamTimerSegment(exam.id, nextSegmentMeta.key);
  };

  return (
    <>
      <section
        className={`rounded-xl border-2 p-4 sm:p-5 shadow-xs transition-colors space-y-4 ${
          isFinished
            ? 'bg-rose-50 border-rose-500'
            : isTenSecondZone
              ? 'bg-rose-50 border-rose-400'
              : isOneMinuteZone
                ? 'bg-amber-50 border-amber-400'
                : status === 'running'
                  ? 'bg-sky-50/80 border-[#0284C7]'
                  : 'bg-white border-slate-300'
        }`}
      >
        {/* Top Row: Info & Active Segment Big Clock + Controls */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4">
            <div
              className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
                isFinished || isTenSecondZone
                  ? 'bg-rose-700 text-white'
                  : isOneMinuteZone
                    ? 'bg-[#D97706] text-white'
                    : status === 'running'
                      ? 'bg-[#0284C7] text-white'
                      : 'bg-[#0F172A] text-white'
              }`}
            >
              <Timer className="w-6 h-6" />
            </div>

            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-[#0F172A]">
                  Timer Sidang ({formatExamTypeLabel(exam.examType)}) — Sesi:{' '}
                  <span className="text-[#0284C7]">{activeSegmentMeta.label}</span>
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                    isFinished
                      ? 'bg-rose-100 border-rose-300 text-rose-900'
                      : status === 'running'
                        ? 'bg-emerald-100 border-emerald-300 text-emerald-900'
                        : status === 'paused'
                          ? 'bg-amber-100 border-amber-300 text-amber-900'
                          : 'bg-slate-100 border-slate-300 text-slate-700'
                  }`}
                >
                  {isFinished
                    ? 'Waktu Habis'
                    : status === 'running'
                      ? 'Sedang Berjalan'
                      : status === 'paused'
                        ? 'Dijeda'
                        : 'Siap Dimulai'}
                </span>
              </div>

              <div className="text-xs text-slate-600">
                Peserta: <strong>{exam.student.name}</strong> ({exam.student.nim}) · Sesi Aktif:{' '}
                <strong>{segmentOwners[activeSegment]}</strong> (
                <span className="font-mono-tabular font-bold">
                  {Math.round(durationSeconds / 60)} mnt
                </span>
                ) · Total Agenda:{' '}
                <span className="font-mono-tabular font-bold text-[#0F172A]">
                  {agendaSummary.totalMinutes} menit
                </span>{' '}
                · {roleLabel}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-bold border ${
                    actualDuration.status === 'completed'
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                      : actualDuration.status === 'running'
                        ? 'bg-sky-50 border-sky-300 text-[#0369A1]'
                        : actualDuration.status === 'paused'
                          ? 'bg-amber-50 border-amber-300 text-amber-900'
                          : 'bg-slate-50 border-slate-300 text-slate-700'
                  }`}
                >
                  {actualDuration.status === 'completed' ? (
                    <Lock className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  ) : (
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>Lama Sidang:</span>
                  <span className="font-mono-tabular font-extrabold">
                    {formatTimerClock(actualElapsedSeconds)}
                  </span>
                  <span className="font-semibold">
                    {actualDuration.status === 'completed'
                      ? `(${formatActualDurationStopReason(actualDuration.stoppedReason)})`
                      : actualDuration.status === 'running'
                        ? '(Berjalan)'
                        : actualDuration.status === 'paused'
                          ? '(Dijeda)'
                          : '(Mulai saat Presentasi)'}
                  </span>
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3.5">
            <div
              className={`px-5 py-2.5 rounded-xl border text-center min-w-[148px] ${
                isFinished || isTenSecondZone
                  ? 'bg-rose-700 border-rose-800 text-white'
                  : isOneMinuteZone
                    ? 'bg-[#D97706] border-amber-700 text-white'
                    : 'bg-[#0F172A] border-slate-800 text-white'
              }`}
            >
              <div className="text-[11px] uppercase tracking-wider text-slate-200 font-semibold">
                {activeSegmentMeta.label}
              </div>
              <div className="font-mono-tabular text-3xl sm:text-4xl font-extrabold leading-tight">
                {formatTimerClock(remainingSeconds)}
              </div>
            </div>

            {canControl ? (
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {status !== 'running' ? (
                    <button
                      type="button"
                      onClick={handleStartOrResume}
                      disabled={isFinished}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 disabled:text-slate-500 text-white text-sm font-bold cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Play className="w-4 h-4 shrink-0" />
                      <span>{status === 'paused' ? 'Lanjut' : 'Mulai'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handlePause}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-lg bg-[#D97706] hover:bg-amber-700 text-white text-sm font-bold cursor-pointer"
                    >
                      <Pause className="w-4 h-4 shrink-0" />
                      <span>Jeda</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[42px] rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-[#0F172A] text-sm font-bold cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4 shrink-0" />
                    <span>Atur Ulang</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowDurationSettings((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[42px] rounded-lg border text-sm font-bold cursor-pointer transition-colors ${
                      showDurationSettings
                        ? 'bg-[#0284C7] border-[#0369A1] text-white'
                        : 'bg-[#F8FAFC] hover:bg-slate-100 border-slate-300 text-[#0F172A]'
                    }`}
                  >
                    <SlidersHorizontal className="w-4 h-4 shrink-0" />
                    <span>Atur Waktu Per Sesi</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg px-3.5 py-2.5 text-xs text-slate-700 max-w-xs">
                <div className="font-bold text-[#0F172A] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#0284C7]" />
                  <span>Sinkronisasi Timer Otomatis</span>
                </div>
                <p className="mt-0.5 leading-snug">
                  Waktu dikendalikan oleh <strong>Panitera bertugas</strong> atau{' '}
                  <strong>Ketua Penguji</strong>.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* 5 Segment Cards (Presentasi, Ketua Penguji, Penguji 1, Penguji 2, Diskusi & Keputusan) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {EXAM_TIMER_SEGMENTS.map((segMeta) => {
            const segState = timer.segments[segMeta.key];
            const segRem = computeTimerRemainingSeconds(timer, nowMs, segMeta.key);
            const segDurMin = Math.round(segState.durationSeconds / 60);
            const isSelected = activeSegment === segMeta.key;
            const segRunning = segState.status === 'running';
            const segPaused = segState.status === 'paused';
            const segFinished = segState.status === 'finished' || (segRunning && segRem <= 0);

            return (
              <button
                key={segMeta.key}
                type="button"
                disabled={!canControl}
                onClick={() => {
                  if (canControl) {
                    selectExamTimerSegment(exam.id, segMeta.key);
                  }
                }}
                className={`text-left rounded-xl border p-3 transition-all ${
                  canControl ? 'cursor-pointer' : 'cursor-default'
                } ${
                  isSelected
                    ? 'bg-[#0F172A] border-[#0F172A] text-white shadow-xs'
                    : segFinished
                      ? 'bg-rose-50 border-rose-300 text-[#0F172A] hover:bg-rose-100/70'
                      : segRunning
                        ? 'bg-sky-50 border-[#0284C7] text-[#0F172A]'
                        : 'bg-[#F8FAFC] border-slate-200 text-[#0F172A] hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span
                    className={`text-xs font-bold uppercase tracking-wide ${
                      isSelected ? 'text-sky-300' : 'text-[#0284C7]'
                    }`}
                  >
                    {segMeta.label}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      segFinished
                        ? isSelected
                          ? 'bg-rose-600 text-white'
                          : 'bg-rose-100 text-rose-900'
                        : segRunning
                          ? 'bg-emerald-600 text-white'
                          : segPaused
                            ? isSelected
                              ? 'bg-amber-500 text-white'
                              : 'bg-amber-100 text-amber-900'
                            : isSelected
                              ? 'bg-slate-700 text-slate-200'
                              : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {segFinished
                      ? 'Habis'
                      : segRunning
                        ? 'Berjalan'
                        : segPaused
                          ? 'Jeda'
                          : `${segDurMin} mnt`}
                  </span>
                </div>

                <div className="font-mono-tabular text-xl font-extrabold mt-1">
                  {formatTimerClock(segRem)}
                </div>
                <div
                  className={`text-[11px] truncate mt-0.5 ${
                    isSelected ? 'text-slate-300' : 'text-slate-600'
                  }`}
                >
                  {segmentOwners[segMeta.key]}
                </div>
              </button>
            );
          })}
        </div>

        {/* Pengaturan Durasi Terpisah Per Bagian / Peran */}
        {canControl && showDurationSettings && (
          <form
            onSubmit={handleApplyAllDurations}
            className="bg-[#F8FAFC] border border-slate-300 rounded-xl p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-bold text-[#0F172A]">
                  Pengaturan Alokasi Waktu Terpisah Per Sesi (Menit)
                </div>
                <div className="text-xs text-slate-600">
                  Default pedoman: Presentasi 15 mnt, masing-masing Penguji 15 mnt, dan Diskusi &amp; Keputusan 5 mnt (ditambah pembukaan &amp; penutup 5 mnt). Perubahan langsung tersinkronisasi ke Agenda Ujian.
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setSegmentInputs({
                    presentasi: '15',
                    ketuaPenguji: '15',
                    penguji1: '15',
                    penguji2: '15',
                    diskusiKeputusan: '5',
                  })
                }
                className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-bold text-[#0F172A] cursor-pointer"
              >
                Reset Default (15/5 mnt)
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {EXAM_TIMER_SEGMENTS.map((segMeta) => {
                const segRunning = timer.segments[segMeta.key].status === 'running';
                return (
                  <div
                    key={segMeta.key}
                    className="bg-white border border-slate-200 rounded-lg p-2.5 space-y-1"
                  >
                    <label
                      htmlFor={`seg-min-${exam.id}-${segMeta.key}`}
                      className="block text-xs font-bold text-[#0F172A]"
                    >
                      {segMeta.label} (mnt)
                    </label>
                    <input
                      id={`seg-min-${exam.id}-${segMeta.key}`}
                      type="number"
                      min={1}
                      max={180}
                      disabled={segRunning}
                      value={segmentInputs[segMeta.key]}
                      onChange={(e) =>
                        setSegmentInputs((prev) => ({
                          ...prev,
                          [segMeta.key]: e.target.value,
                        }))
                      }
                      className="w-full min-h-[38px] px-2.5 py-1 bg-white border border-slate-300 rounded-md text-sm font-mono-tabular font-bold text-[#0F172A] disabled:bg-slate-100"
                    />
                    {segRunning && (
                      <div className="text-[10px] font-semibold text-amber-800">
                        Sedang berjalan (jeda dulu untuk ubah)
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="text-xs font-semibold text-slate-700">
                Estimasi Total Agenda Ujian:{' '}
                <strong className="font-mono-tabular text-[#0284C7]">
                  {5 +
                    (Number(segmentInputs.presentasi) || 0) +
                    (Number(segmentInputs.ketuaPenguji) || 0) +
                    (Number(segmentInputs.penguji1) || 0) +
                    (Number(segmentInputs.penguji2) || 0) +
                    (Number(segmentInputs.diskusiKeputusan) || 0)}{' '}
                  menit
                </strong>{' '}
                (termasuk pembukaan 2,5 mnt &amp; penutup 2,5 mnt)
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-bold cursor-pointer"
              >
                <Check className="w-4 h-4 shrink-0" />
                <span>Simpan &amp; Sinkronkan Durasi</span>
              </button>
            </div>
          </form>
        )}

        {/* Progress Bar */}
        <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${
              isFinished || isTenSecondZone
                ? 'bg-rose-600'
                : isOneMinuteZone
                  ? 'bg-[#D97706]'
                  : 'bg-[#0284C7]'
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* 1-Minute Warning Banner */}
        {isOneMinuteZone && (
          <div className="p-3.5 rounded-lg bg-amber-100 border-2 border-amber-500 text-amber-950 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Volume2 className="w-5 h-5 text-amber-800 shrink-0 animate-pulse" />
              <div>
                <div className="text-sm sm:text-base font-extrabold">
                  PERINGATAN ({activeSegmentMeta.label}): Waktu Sisa 1 Menit!
                </div>
                <div className="text-xs sm:text-sm font-medium">
                  Mohon bersiap menyelesaikan sesi {activeSegmentMeta.label.toLowerCase()}.
                </div>
              </div>
            </div>
            <span className="font-mono-tabular text-xl font-extrabold text-amber-900">
              {remainingSeconds} dtk
            </span>
          </div>
        )}

        {/* Last 10 Seconds Prominent Countdown */}
        {isTenSecondZone && (
          <div className="p-4 rounded-xl bg-rose-700 text-white border-2 border-rose-900 flex items-center justify-between gap-4 shadow-md">
            <div className="flex items-center gap-3">
              <BellRing className="w-7 h-7 shrink-0 animate-bounce" />
              <div>
                <div className="text-base sm:text-lg font-extrabold uppercase tracking-wide">
                  Hitung Mundur 10 Detik Terakhir — {activeSegmentMeta.label}
                </div>
                <div className="text-xs sm:text-sm text-rose-100">
                  Waktu sesi {activeSegmentMeta.label.toLowerCase()} hampir berakhir.
                </div>
              </div>
            </div>
            <div className="font-mono-tabular text-4xl sm:text-5xl font-black px-4 py-1 rounded-lg bg-rose-900/70 border border-rose-300/40">
              {remainingSeconds}
            </div>
          </div>
        )}
      </section>

      {/* Full-Screen Red Alert Overlay when Active Segment Reaches 00:00 */}
      {showFullRedAlert && (
        <div
          className="fixed inset-0 z-[70] bg-red-700/95 text-white flex items-center justify-center p-4 sm:p-8"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="timer-expired-title"
        >
          <div className="max-w-xl w-full bg-red-800 border-4 border-white/60 rounded-2xl p-6 sm:p-10 text-center shadow-2xl space-y-6">
            <div className="w-20 h-20 rounded-full bg-white text-red-700 flex items-center justify-center mx-auto animate-pulse">
              <AlertTriangle className="w-12 h-12" />
            </div>

            <div className="space-y-2">
              <div className="font-mono-tabular text-5xl sm:text-6xl font-black tracking-tight">
                00:00
              </div>
              <h2
                id="timer-expired-title"
                className="text-2xl sm:text-3xl font-extrabold uppercase tracking-wide"
              >
                Waktu Sesi {activeSegmentMeta.label} Habis
              </h2>
              <p className="text-base sm:text-lg text-red-100 font-medium">
                Alokasi waktu sesi <strong>{activeSegmentMeta.label}</strong> ({segmentOwners[activeSegment]}) untuk peserta{' '}
                <strong>{exam.student.name}</strong> ({exam.student.nim}) telah berakhir.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => dismissTimerAlert(exam.id, activeSegment)}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3.5 min-h-[48px] rounded-xl bg-white hover:bg-red-50 text-red-800 text-base font-extrabold cursor-pointer shadow-sm"
              >
                <X className="w-5 h-5 shrink-0" />
                <span>Tutup Peringatan</span>
              </button>
              {canControl && nextSegmentMeta && (
                <button
                  type="button"
                  onClick={handleAdvanceToNextSegment}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3.5 min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-base font-extrabold cursor-pointer border border-white/30"
                >
                  <span>Lanjut: {nextSegmentMeta.label}</span>
                  <ArrowRight className="w-5 h-5 shrink-0" />
                </button>
              )}
              {canControl && (
                <button
                  type="button"
                  onClick={handleReset}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3.5 min-h-[48px] rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-base font-extrabold cursor-pointer border border-white/30"
                >
                  <RotateCcw className="w-5 h-5 shrink-0" />
                  <span>Atur Ulang Sesi</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
