import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Eye, FileText, Lock, RotateCcw, Save, Search, Users } from 'lucide-react';
import { useExam } from '../../context/ExamContext';
import { ExamRecord, GuidanceCriteria, SignatureMode } from '../../types/exam';
import {
  computeGuidanceAverage,
  computeGuidanceCriteriaScore,
  computeWeightedGuidance,
  convertScoreToGrade,
  findLecturer,
  formatExamTypeLabel,
  formatIndonesianDate,
  resolveGuidanceCriteria,
} from '../../utils/pdfUtils';
import { getExamRealtimePhase, sortExamsRealtime } from '../../utils/scheduleUtils';
import { AgendaAndConversionPanel } from '../AgendaAndConversionPanel';
import { GuidanceScoringFields } from '../GuidanceScoringFields';
import { SearchableSelect } from '../SearchableSelect';
import { SignaturePad } from '../SignaturePad';

export function PembimbingView() {
  const { selectedExam } = useExam();
  if (!selectedExam) return null;
  return <PembimbingViewInner selectedExam={selectedExam} />;
}

function PembimbingViewInner({ selectedExam }: { selectedExam: ExamRecord }) {
  const {
    exams,
    lecturers,
    setSelectedExamId,
    activePembimbingId,
    examTimers,
    saveGuidanceEvaluation,
    openDocumentPreview,
    showToast,
  } = useExam();

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 10000);
    return () => window.clearInterval(id);
  }, []);

  const assignedExams = sortExamsRealtime(
    exams.filter(
      (item) =>
        item.schedule.isScheduled &&
        (item.pembimbing1Id === activePembimbingId || item.pembimbing2Id === activePembimbingId)
    ),
    examTimers,
    nowMs
  );
  const currentPembimbing = findLecturer(lecturers, activePembimbingId);
  const activeExam = assignedExams.find((item) => item.id === selectedExam.id) ?? assignedExams[0];
  const safeExam = activeExam ?? selectedExam;

  const [activeSlot, setActiveSlot] = useState<'pembimbing1' | 'pembimbing2'>('pembimbing1');
  const [activeTab, setActiveTab] = useState<'mahasiswa' | 'penilaian' | 'dokumen' | 'all'>('mahasiswa');
  const [searchQuery, setSearchQuery] = useState('');
  const [classFilter, setClassFilter] = useState('semua');

  const availableClasses = Array.from(
    new Set(assignedExams.map((item) => (item.student.kelas || 'Reguler').trim()).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b, 'id'));

  useEffect(() => {
    if (classFilter !== 'semua' && !availableClasses.includes(classFilter)) {
      setClassFilter('semua');
    }
  }, [availableClasses, classFilter]);

  useEffect(() => {
    if (assignedExams.length > 0 && !assignedExams.some((item) => item.id === selectedExam.id)) {
      setSelectedExamId(assignedExams[0].id);
    }
  }, [assignedExams, selectedExam.id, setSelectedExamId]);

  useEffect(() => {
    if (safeExam.pembimbing1Id === activePembimbingId) {
      setActiveSlot('pembimbing1');
    } else if (safeExam.pembimbing2Id === activePembimbingId) {
      setActiveSlot('pembimbing2');
    }
  }, [safeExam.id, safeExam.pembimbing1Id, safeExam.pembimbing2Id, activePembimbingId]);

  const mySlots: ('pembimbing1' | 'pembimbing2')[] = (['pembimbing1', 'pembimbing2'] as const).filter(
    (slot) =>
      slot === 'pembimbing1'
        ? safeExam.pembimbing1Id === activePembimbingId
        : safeExam.pembimbing2Id === activePembimbingId
  );
  const isMySlot = mySlots.includes(activeSlot);

  const currentSlotEval = safeExam.guidanceScores[activeSlot];
  const slotLecturerId =
    activeSlot === 'pembimbing1' ? safeExam.pembimbing1Id : safeExam.pembimbing2Id;
  const slotLecturer = findLecturer(lecturers, slotLecturerId);
  const slotLecturerName = slotLecturer?.name ?? 'Belum Di-plot';
  const slotLecturerNip = slotLecturer?.nip ?? '-';
  const slotLabel = activeSlot === 'pembimbing1' ? 'Pembimbing 1' : 'Pembimbing 2';

  const initialCriteria = resolveGuidanceCriteria(currentSlotEval.criteria, currentSlotEval.score);
  const [criteria, setCriteria] = useState<GuidanceCriteria>(initialCriteria);
  const [score, setScore] = useState<number>(
    currentSlotEval.score ?? computeGuidanceCriteriaScore(initialCriteria)
  );
  const [notes, setNotes] = useState<string>(currentSlotEval.notes);
  const [signed, setSigned] = useState<boolean>(currentSlotEval.signed);
  const [signatureMode, setSignatureMode] = useState<SignatureMode>(currentSlotEval.signatureMode);
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(
    currentSlotEval.signatureDataUrl
  );

  useEffect(() => {
    const ev = safeExam.guidanceScores[activeSlot];
    const resolved = resolveGuidanceCriteria(ev.criteria, ev.score);
    setCriteria(resolved);
    setScore(ev.score ?? computeGuidanceCriteriaScore(resolved));
    setNotes(ev.notes);
    setSigned(ev.signed);
    setSignatureMode(ev.signatureMode);
    setSignatureDataUrl(ev.signatureDataUrl);
  }, [safeExam, activeSlot]);

  const handleCriteriaChange = (key: keyof GuidanceCriteria, val: number) => {
    if (!isMySlot) return;
    const clamped = Math.max(0, Math.min(100, Number.isNaN(val) ? 0 : val));
    const next = { ...criteria, [key]: clamped };
    setCriteria(next);
    setScore(computeGuidanceCriteriaScore(next));
  };

  const handleSaveGuidance = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isMySlot) return;
    if (!signed || !signatureDataUrl) {
      showToast(
        'Tanda Tangan Belum Dipasang',
        'Silakan unggah gambar TTD atau gambar TTD pada canvas sebelum menyimpan nilai bimbingan.',
        'warning'
      );
      return;
    }

    saveGuidanceEvaluation(safeExam.id, activeSlot, {
      submitted: true,
      score,
      criteria,
      notes,
      signed,
      signatureMode,
      signatureDataUrl,
      submittedAt: null,
    });
  };

  if (!activeExam) {
    return (
      <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 shadow-xs text-center space-y-3">
        <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center mx-auto">
          <Clock className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-bold text-[#0F172A]">
          Belum Ada Mahasiswa Bimbingan yang Dijadwalkan untuk Anda
        </h2>
        <p className="text-base text-slate-600 max-w-2xl mx-auto">
          Pembimbing aktif: <strong>{currentPembimbing?.name ?? '-'}</strong> (NIP.{' '}
          <span className="font-mono-tabular">{currentPembimbing?.nip ?? '-'}</span>). Daftar mahasiswa bimbingan akan muncul otomatis setelah Panitera menjadwalkan ujian dan mem-plot Anda sebagai Pembimbing 1 atau Pembimbing 2.
        </p>
      </section>
    );
  }

  const guidanceAverage = computeGuidanceAverage(activeExam);
  const guidanceWeighted40 = computeWeightedGuidance(guidanceAverage);
  const guidanceGrade = convertScoreToGrade(guidanceAverage, activeExam.student.kelas);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredAssignedExams = assignedExams.filter((item) => {
    const itemKelas = (item.student.kelas || 'Reguler').trim();
    const matchesClass = classFilter === 'semua' ? true : itemKelas === classFilter;
    const matchesSearch =
      normalizedQuery === ''
        ? true
        : item.student.name.toLowerCase().includes(normalizedQuery) ||
          item.student.nim.toLowerCase().includes(normalizedQuery);
    return matchesClass && matchesSearch;
  });

  const showSection = (tab: 'mahasiswa' | 'penilaian' | 'dokumen') =>
    activeTab === 'all' || activeTab === tab;

  const myActiveRolesText =
    mySlots.map((s) => (s === 'pembimbing1' ? 'Pembimbing 1' : 'Pembimbing 2')).join(', ') || '-';
  const p1Saved =
    activeExam.guidanceScores.pembimbing1.submitted && activeExam.guidanceScores.pembimbing1.signed;
  const p2Saved =
    activeExam.guidanceScores.pembimbing2.submitted && activeExam.guidanceScores.pembimbing2.signed;

  return (
    <div className="space-y-4">
      {/* Ringkasan Status Mahasiswa Bimbingan Terpilih & Sub-Menu Ringkas */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-xs space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-bold text-[#0284C7]">
              <span>Bimbingan Aktif: {formatExamTypeLabel(activeExam.examType)}</span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-800">Peran Anda: {myActiveRolesText}</span>
              <span aria-hidden="true">·</span>
              <span className="text-slate-600 font-semibold">
                {formatIndonesianDate(activeExam.schedule.date)} · {activeExam.schedule.time}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-[#0F172A] truncate">
              {activeExam.student.name}{' '}
              <span className="font-mono-tabular text-sm font-semibold text-slate-600">
                ({activeExam.student.nim} · Kelas {activeExam.student.kelas})
              </span>
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="px-3 py-1.5 rounded-lg bg-sky-50 border border-sky-200 text-xs">
              <span className="text-slate-600">Rerata Bimbingan: </span>
              <strong className="font-mono-tabular text-sm text-[#0284C7]">
                {guidanceAverage ?? '-'}
              </strong>
              {guidanceGrade.lambang !== '-' && (
                <span className="ml-1 font-bold text-emerald-800">({guidanceGrade.lambang})</span>
              )}
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-[#F8FAFC] border border-slate-200 text-xs font-semibold text-slate-700">
              P1: <strong className={p1Saved ? 'text-emerald-800' : 'text-amber-800'}>{p1Saved ? activeExam.guidanceScores.pembimbing1.score : 'Belum'}</strong>{' '}
              · P2: <strong className={p2Saved ? 'text-emerald-800' : 'text-amber-800'}>{p2Saved ? activeExam.guidanceScores.pembimbing2.score : 'Belum'}</strong>
            </div>
            {assignedExams.length > 1 && (
              <div className="w-56">
                <SearchableSelect
                  id="pembimbing-quick-switch"
                  compact
                  showSelectedSublabel={false}
                  value={activeExam.id}
                  onChange={(val) => val && setSelectedExamId(val)}
                  allowClear={false}
                  options={assignedExams.map((item) => ({
                    value: item.id,
                    label: `${item.student.name} (${item.student.kelas})`,
                    sublabel: item.student.nim,
                    keywords: `${item.student.nim} ${item.student.kelas}`,
                  }))}
                />
              </div>
            )}
          </div>
        </div>

        {/* Sub-Menu / Navigasi Tab Ringkas Pembimbing */}
        <div
          role="tablist"
          aria-label="Sub-menu area kerja Pembimbing"
          className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-lg border border-slate-200"
        >
          {(
            [
              { id: 'mahasiswa', label: `Daftar Mahasiswa (${assignedExams.length})` },
              { id: 'penilaian', label: 'Penilaian Bimbingan & TTD' },
              { id: 'dokumen', label: 'Dokumen PDF & Konversi' },
              { id: 'all', label: 'Tampilkan Semua' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 min-h-[40px] rounded-md text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-[#0F172A] text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white hover:text-[#0F172A]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {/* Daftar Kartu Mahasiswa Bimbingan */}
      {showSection('mahasiswa') && (
        <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-xs space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-[#0F172A]">
                Daftar Mahasiswa Bimbingan Terdaftar Ujian
              </h2>
              <p className="text-sm text-slate-600">
                Mahasiswa bimbingan terjadwal untuk <strong>{currentPembimbing?.name ?? '-'}</strong>. Pilih mahasiswa lalu buka tab <strong>Penilaian Bimbingan &amp; TTD</strong>.
              </p>
            </div>
            {activeTab === 'mahasiswa' && (
              <button
                type="button"
                onClick={() => setActiveTab('penilaian')}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Buka Penilaian Mahasiswa Terpilih</span>
              </button>
            )}
          </div>

          {/* Pencarian Nama/NIM & Filter Kelas */}
          <div className="flex flex-col md:flex-row md:items-end gap-3 bg-[#F8FAFC] border border-slate-200 rounded-lg p-3">
            <div className="flex-1">
              <label
                htmlFor="pembimbing-search-student"
                className="block text-xs font-bold text-[#0F172A] mb-1"
              >
                Cari Mahasiswa
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="pembimbing-search-student"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari Nama atau NIM..."
                  className="w-full min-h-[42px] pl-9 pr-4 py-1.5 bg-white border border-slate-300 rounded-lg text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                />
              </div>
            </div>

            <div className="md:w-64">
              <label
                htmlFor="pembimbing-filter-kelas"
                className="block text-xs font-bold text-[#0F172A] mb-1"
              >
                Filter Kelas
              </label>
              <SearchableSelect
                id="pembimbing-filter-kelas"
                compact
                showSelectedSublabel={false}
                value={classFilter}
                onChange={setClassFilter}
                emptyOptionLabel={`Semua Kelas (${assignedExams.length})`}
                clearValue="semua"
                allowClear
                options={availableClasses.map((cls) => ({
                  value: cls,
                  label: `${cls} (${assignedExams.filter((item) => item.student.kelas === cls).length})`,
                  keywords: cls,
                }))}
              />
            </div>

            {(searchQuery !== '' || classFilter !== 'semua') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setClassFilter('semua');
                }}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[42px] rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-sm font-bold text-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span>Reset</span>
              </button>
            )}
          </div>

          {filteredAssignedExams.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-5 text-center space-y-2">
              <div className="text-base font-bold text-[#0F172A]">
                Tidak ada mahasiswa bimbingan yang cocok dengan pencarian atau filter kelas saat ini.
              </div>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setClassFilter('semua');
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-bold cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Tampilkan Semua</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {filteredAssignedExams.map((item) => {
                const isSelected = item.id === activeExam.id;
                const phase = getExamRealtimePhase(item, examTimers[item.id], nowMs);
                const fullyGraded = phase === 'completed';
                const inProgress = phase === 'ongoing';
                const p1Done =
                  item.guidanceScores.pembimbing1.submitted && item.guidanceScores.pembimbing1.signed;
                const p2Done =
                  item.guidanceScores.pembimbing2.submitted && item.guidanceScores.pembimbing2.signed;
                const myRoles = [
                  item.pembimbing1Id === activePembimbingId ? 'Pembimbing 1' : '',
                  item.pembimbing2Id === activePembimbingId ? 'Pembimbing 2' : '',
                ]
                  .filter(Boolean)
                  .join(', ');

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedExamId(item.id)}
                    className={`text-left rounded-xl border p-3.5 transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-sky-50 border-[#0284C7] ring-2 ring-[#0284C7]/20'
                        : fullyGraded
                          ? 'bg-emerald-50/60 border-emerald-300 hover:bg-emerald-50'
                          : inProgress
                            ? 'bg-sky-50/40 border-sky-300 hover:bg-sky-50'
                            : 'bg-[#F8FAFC] border-amber-300/80 hover:bg-amber-50/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-mono-tabular text-xs font-bold text-[#0284C7]">
                        {item.student.nim}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                          fullyGraded
                            ? 'bg-emerald-100 border-emerald-300 text-emerald-900'
                            : inProgress
                              ? 'bg-sky-100 border-sky-300 text-[#0369A1]'
                              : 'bg-amber-100 border-amber-300 text-amber-900'
                        }`}
                      >
                        {fullyGraded ? (
                          <CheckCircle2 className="w-3 h-3 shrink-0" />
                        ) : (
                          <Clock className="w-3 h-3 shrink-0" />
                        )}
                        <span>
                          {fullyGraded
                            ? 'Sudah Selesai'
                            : inProgress
                              ? 'Sedang Berjalan'
                              : 'Akan Dimulai'}
                        </span>
                      </span>
                    </div>
                    <div className="text-xs font-bold text-slate-600">
                      {formatExamTypeLabel(item.examType)} · {item.student.kelas}
                    </div>
                    <div className="text-base font-bold text-[#0F172A] mt-0.5">{item.student.name}</div>
                    <div className="text-xs font-bold text-emerald-800 mt-0.5">
                      Peran Anda: {myRoles}
                    </div>
                    <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                      {item.student.thesisTitle}
                    </p>

                    <div className="mt-2.5 pt-2 border-t border-slate-200 space-y-1 text-xs">
                      <div className="text-slate-700 truncate">
                        <strong>Jadwal:</strong>{' '}
                        {`${formatIndonesianDate(item.schedule.date)} · ${item.schedule.time}`}
                      </div>
                      <div className="flex items-center justify-between">
                        <span className={p1Done ? 'font-bold text-emerald-800' : 'text-slate-600'}>
                          P1: {p1Done ? `${item.guidanceScores.pembimbing1.score}` : 'Belum'}
                        </span>
                        <span className={p2Done ? 'font-bold text-emerald-800' : 'text-slate-600'}>
                          P2: {p2Done ? `${item.guidanceScores.pembimbing2.score}` : 'Belum'}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Form Input Nilai Bimbingan */}
      {showSection('penilaian') && (
        <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-3 border-b border-slate-200">
            <div>
              <h3 className="text-lg sm:text-xl font-bold text-[#0F172A]">
                Penilaian Proses Bimbingan &amp; Sikap: {activeExam.student.name}
              </h3>
              <p className="text-sm text-slate-600">
                {formatExamTypeLabel(activeExam.examType)} · Kelas <strong>{activeExam.student.kelas}</strong> ·{' '}
                {activeExam.student.semester} (TA {activeExam.student.academicYear}) ·{' '}
                {`${formatIndonesianDate(activeExam.schedule.date)} · ${activeExam.schedule.time}`}
              </p>
            </div>

            <div className="bg-sky-50 border border-sky-200 rounded-lg px-3.5 py-2 text-sm space-y-0.5 shrink-0">
              <div>
                <span className="text-slate-700">Rata-rata Nilai Bimbingan: </span>
                <span className="font-mono-tabular font-bold text-lg text-[#0284C7]">
                  {guidanceAverage ?? '-'}
                </span>
                {guidanceGrade.lambang !== '-' && (
                  <span className="ml-1.5 text-xs font-bold text-emerald-800">
                    ({guidanceGrade.lambang} · {guidanceGrade.angkaMutu})
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-700">
                Kontribusi Nilai Akhir (40%):{' '}
                <strong className="font-mono-tabular text-[#0F172A]">
                  {guidanceWeighted40 ?? '-'}
                </strong>
              </div>
            </div>
          </div>

          {/* Pilih Peran Pembimbing 1 vs Pembimbing 2 */}
          <div>
            <div className="text-sm font-bold text-[#0F172A] mb-1.5">
              Panel Penilaian Tim Pembimbing (Slot Anda Dapat Diisi · Slot Lain Hanya Lihat):
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-1.5 bg-slate-100 rounded-xl border border-slate-200">
              {(['pembimbing1', 'pembimbing2'] as const).map((slot, index) => {
                const lecId =
                  slot === 'pembimbing1' ? activeExam.pembimbing1Id : activeExam.pembimbing2Id;
                const lec = findLecturer(lecturers, lecId);
                const done =
                  activeExam.guidanceScores[slot].submitted &&
                  activeExam.guidanceScores[slot].signed;
                const isActive = activeSlot === slot;
                const ownsSlot = mySlots.includes(slot);

                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setActiveSlot(slot)}
                    className={`flex items-center justify-between gap-3 px-3.5 py-2.5 min-h-[56px] rounded-lg text-left transition-all cursor-pointer ${
                      isActive
                        ? 'bg-[#0F172A] text-white shadow-xs'
                        : 'bg-transparent text-[#0F172A] hover:bg-white'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold truncate">
                        Pembimbing {index + 1}: {lec?.name ?? 'Belum Di-plot'}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span
                          className={`font-mono-tabular text-xs ${
                            isActive ? 'text-slate-300' : 'text-slate-600'
                          }`}
                        >
                          {lec ? `NIP. ${lec.nip}` : 'Belum di-plot'}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-bold ${
                            ownsSlot
                              ? isActive
                                ? 'text-emerald-300'
                                : 'text-emerald-700'
                              : isActive
                                ? 'text-slate-300'
                                : 'text-slate-500'
                          }`}
                        >
                          {ownsSlot ? (
                            <span>· Slot Anda</span>
                          ) : (
                            <>
                              <span>·</span>
                              <Eye className="w-3 h-3 shrink-0" />
                              <span>Hanya Lihat</span>
                            </>
                          )}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-xs sm:text-sm font-bold shrink-0 ${
                        done
                          ? isActive
                            ? 'text-emerald-300'
                            : 'text-emerald-800'
                          : isActive
                            ? 'text-amber-300'
                            : 'text-amber-800'
                      }`}
                    >
                      {done ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>Nilai: {activeExam.guidanceScores[slot].score}</span>
                        </>
                      ) : (
                        <>
                          <Clock className="w-4 h-4 shrink-0" />
                          <span>Belum Dinilai</span>
                        </>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            {!isMySlot && (
              <div className="mt-2.5 flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950">
                <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="text-xs sm:text-sm leading-relaxed">
                  <strong>Mode Hanya Lihat (Read-Only):</strong> Anda sedang melihat penilaian milik{' '}
                  <strong>
                    {slotLabel} ({slotLecturerName})
                  </strong>
                  . Anda hanya dapat mengisi dan mengubah nilai serta catatan bimbingan pada posisi Anda sendiri.
                </div>
              </div>
            )}
          </div>

          <form onSubmit={handleSaveGuidance} className="space-y-4">
            <GuidanceScoringFields
              student={activeExam.student}
              slotLabel={slotLabel}
              criteria={criteria}
              score={score}
              notes={notes}
              disabled={!isMySlot}
              idPrefix="guid"
              onCriteriaChange={handleCriteriaChange}
              onNotesChange={setNotes}
            />

            <SignaturePad
              formKey={`${activeExam.id}-${activeSlot}`}
              signerName={slotLecturerName}
              signerNip={slotLecturerNip}
              signed={signed}
              signatureMode={signatureMode}
              signatureDataUrl={signatureDataUrl}
              readOnly={!isMySlot}
              onChange={({ signed: s, signatureMode: m, signatureDataUrl: u }) => {
                setSigned(s);
                setSignatureMode(m);
                setSignatureDataUrl(u);
              }}
            />

            {/* Ringkasan Penilaian Tim Pembimbing (Hanya Lihat) */}
            <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                <Eye className="w-4 h-4 text-[#0284C7] shrink-0" />
                <span>Ringkasan Nilai &amp; Catatan Tim Pembimbing (Hanya Lihat)</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {(['pembimbing1', 'pembimbing2'] as const).map((slot, idx) => {
                  const lecId =
                    slot === 'pembimbing1' ? activeExam.pembimbing1Id : activeExam.pembimbing2Id;
                  const lec = findLecturer(lecturers, lecId);
                  const ev = activeExam.guidanceScores[slot];
                  const owns = mySlots.includes(slot);
                  return (
                    <div
                      key={slot}
                      className={`rounded-lg border p-3 text-sm space-y-1 ${
                        owns ? 'bg-sky-50/70 border-sky-300' : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#0F172A] text-xs sm:text-sm">
                          Pembimbing {idx + 1} ({lec?.name ?? 'Belum Di-plot'})
                        </span>
                        <span className="font-mono-tabular text-xs font-bold text-[#0284C7]">
                          {ev.submitted ? `Nilai: ${ev.score}` : 'Belum Dinilai'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600">
                        {owns ? 'Slot Anda' : 'Hanya Lihat'} ·{' '}
                        {ev.signed ? 'Sudah TTD' : 'Belum TTD'}
                      </div>
                      <p className="text-xs text-slate-700 bg-[#F8FAFC] border border-slate-200 rounded p-2 min-h-[40px]">
                        {ev.notes || 'Belum ada catatan bimbingan.'}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {isMySlot ? (
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2.5 px-6 py-3.5 min-h-[48px] rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-base font-bold transition-colors cursor-pointer"
              >
                <Save className="w-5 h-5 shrink-0" />
                <span>Simpan Nilai &amp; TTD {slotLabel}</span>
              </button>
            ) : (
              <div className="w-full inline-flex items-center justify-center gap-2.5 px-6 py-3.5 min-h-[48px] rounded-lg bg-slate-200 text-slate-700 text-base font-bold border border-slate-300">
                <Lock className="w-5 h-5 shrink-0" />
                <span>Mode Hanya Lihat — Penilaian Milik {slotLabel}</span>
              </div>
            )}

            {currentSlotEval.submitted && (
              <div className="flex items-center gap-2 text-sm font-bold text-emerald-800">
                <Users className="w-4 h-4 shrink-0" />
                <span>
                  Tersimpan pada {currentSlotEval.submittedAt} — Nilai telah terkirim ke Penguji &amp; Panitera.
                </span>
              </div>
            )}
          </form>
        </section>
      )}

      {/* Dokumen PDF & Agenda/Konversi Nilai */}
      {showSection('dokumen') && (
        <div className="space-y-4">
          <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-xs space-y-3">
            <div>
              <h3 className="text-lg font-bold text-[#0F172A]">
                Dokumen Resmi &amp; Pratinjau PDF Bimbingan
              </h3>
              <p className="text-sm text-slate-600">
                Pratinjau dan unduh dokumen PDF resmi bimbingan dan penilaian tugas akhir untuk{' '}
                <strong>{activeExam.student.name}</strong>.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => openDocumentPreview('form_bimbingan', activeExam.id)}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[46px] rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-[#0F172A] text-sm font-bold transition-colors cursor-pointer"
              >
                <FileText className="w-4 h-4 text-[#0284C7] shrink-0" />
                <span>Pratinjau Form Penilaian Proses Bimbingan</span>
              </button>
              <button
                type="button"
                onClick={() => openDocumentPreview('lembar_revisi', activeExam.id)}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[46px] rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-[#0F172A] text-sm font-bold transition-colors cursor-pointer"
              >
                <FileText className="w-4 h-4 text-[#0284C7] shrink-0" />
                <span>Pratinjau Lembar Revisi &amp; Perbaikan</span>
              </button>
              {activeExam.examType !== 'Proposal' && (
                <button
                  type="button"
                  onClick={() => openDocumentPreview('integrasi_nilai', activeExam.id)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[46px] rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-[#0F172A] text-sm font-bold transition-colors cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-[#0284C7] shrink-0" />
                  <span>Pratinjau Form Penilaian Tugas Akhir</span>
                </button>
              )}
            </div>
          </section>

          {/* Agenda Rapat Dewan Penguji & Tabel Konversi Nilai — Khusus Sidang Hasil */}
          {activeExam.examType !== 'Proposal' && (
            <AgendaAndConversionPanel
              examId={activeExam.id}
              highlightScore={guidanceAverage}
              highlightLabel="Rata-rata Bimbingan"
              studentClass={activeExam.student.kelas}
            />
          )}
        </div>
      )}
    </div>
  );
}
