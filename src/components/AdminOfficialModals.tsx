import { useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, Download, FileSpreadsheet, Filter, X } from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  INSTITUTION_LOGO_PATH,
  OFFICIAL_JURUSAN,
  SPECIAL_PRODI,
  SYSTEM_TITLE,
} from '../data/initialData';
import { useExam } from '../context/ExamContext';
import {
  downloadElementAsPdf,
  downloadMixedPdfSections,
  findLecturer,
  formatExamTypeLabel,
  formatIndonesianDate,
  formatIndonesianDateRanges,
  formatIndonesianDateSpan,
  formatOfficialOutcomeLabel,
  formatTimerClock,
  isBeritaAcaraReady,
  isExamFullyGraded,
} from '../utils/pdfUtils';
import {
  buildRecapScopeOptions,
  computeRecapAnalytics,
  RecapScopeValue,
} from '../utils/recapAnalytics';

function AdminKopSurat({ landscape = false }: { landscape?: boolean }) {
  return (
    <div
      className={`a4-kop border-b-4 border-double border-[#0F172A] flex items-center ${
        landscape ? 'pb-3.5 mb-4 gap-5' : 'pb-4 mb-5 gap-4'
      }`}
    >
      <div
        className={`a4-kop-logo shrink-0 flex items-center justify-center bg-white ${
          landscape ? 'w-20 h-20' : 'w-20 h-20'
        }`}
      >
        <img
          src={INSTITUTION_LOGO_PATH}
          alt="Logo Kemenkes Poltekkes Semarang"
          className="w-full h-full object-contain"
        />
      </div>
      <div className="flex-1 text-center">
        <div
          className={`font-bold tracking-wide text-[#0F172A] ${
            landscape ? 'text-sm' : 'text-xs'
          }`}
        >
          KEMENTERIAN KESEHATAN REPUBLIK INDONESIA
        </div>
        <div className={`font-bold text-[#0F172A] ${landscape ? 'text-sm' : 'text-xs'}`}>
          DIREKTORAT JENDERAL SUMBER DAYA MANUSIA KESEHATAN
        </div>
        <div
          className={`font-extrabold text-[#0F172A] leading-tight mt-0.5 ${
            landscape ? 'text-xl' : 'text-base sm:text-lg'
          }`}
        >
          POLITEKNIK KESEHATAN KEMENKES SEMARANG
        </div>
        <div
          className={`font-bold text-[#0284C7] ${
            landscape ? 'text-base sm:text-lg' : 'text-sm sm:text-base'
          }`}
        >
          JURUSAN {OFFICIAL_JURUSAN.toUpperCase()}
        </div>
        <div className={`font-bold text-[#0F172A] ${landscape ? 'text-sm' : 'text-xs'}`}>
          {SPECIAL_PRODI}
        </div>
        <div className={`mt-0.5 ${landscape ? 'text-sm text-[#0F172A]' : 'text-xs text-slate-700'}`}>
          Jl. Tirto Agung, Pedalangan, Banyumanik, Semarang 50268 · Telp. (024) 7460274
        </div>
      </div>
    </div>
  );
}

type DateFilterMode = 'all' | 'single' | 'multi' | 'range';

export function AdminInvitationModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { exams, lecturers, paniteras, kaprodiConfig, userSignatures, showToast } = useExam();
  const coverSheetRef = useRef<HTMLDivElement | null>(null);
  const appendixSheetRef = useRef<HTMLDivElement | null>(null);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

  const scheduledExams = useMemo(
    () =>
      exams
        .filter((e) => e.schedule.isScheduled)
        .sort((a, b) => a.schedule.date.localeCompare(b.schedule.date)),
    [exams]
  );

  const uniqueDates = useMemo(
    () =>
      Array.from(
        new Set(scheduledExams.map((e) => e.schedule.date).filter(Boolean))
      ).sort(),
    [scheduledExams]
  );

  const [filterMode, setFilterMode] = useState<DateFilterMode>('all');
  const [singleDate, setSingleDate] = useState<string>(uniqueDates[0] || '');
  const [multiDates, setMultiDates] = useState<string[]>(() => uniqueDates);
  const [rangeStart, setRangeStart] = useState<string>(uniqueDates[0] || '');
  const [rangeEnd, setRangeEnd] = useState<string>(
    uniqueDates[uniqueDates.length - 1] || ''
  );
  const [letterDate, setLetterDate] = useState<string>(
    new Date().toISOString().slice(0, 10)
  );

  if (!open) return null;

  const effectiveSingleDate = singleDate || uniqueDates[0] || '';
  const effectiveRangeStart = rangeStart || uniqueDates[0] || '';
  const effectiveRangeEnd = rangeEnd || uniqueDates[uniqueDates.length - 1] || '';

  const filteredSchedules = scheduledExams.filter((ex) => {
    if (filterMode === 'all') return true;
    const d = ex.schedule.date;
    if (filterMode === 'single') {
      return effectiveSingleDate ? d === effectiveSingleDate : true;
    }
    if (filterMode === 'multi') {
      return multiDates.length > 0 ? multiDates.includes(d) : false;
    }
    if (effectiveRangeStart && d < effectiveRangeStart) return false;
    if (effectiveRangeEnd && d > effectiveRangeEnd) return false;
    return true;
  });

  const toggleMultiDate = (d: string) => {
    setMultiDates((prev) =>
      prev.includes(d) ? prev.filter((item) => item !== d) : [...prev, d].sort()
    );
  };

  const kaprodiSigUrl = kaprodiConfig.nip
    ? userSignatures[kaprodiConfig.nip]?.signatureDataUrl ?? null
    : null;

  const handleDownloadPdf = async () => {
    if (!coverSheetRef.current || !appendixSheetRef.current || isDownloadingPdf) return;
    if (filteredSchedules.length === 0) {
      showToast(
        'Belum Ada Jadwal pada Tanggal Dipilih',
        'Pilih tanggal yang memiliki jadwal ujian terploting terlebih dahulu.',
        'warning'
      );
      return;
    }
    setIsDownloadingPdf(true);
    try {
      const suffix =
        filterMode === 'all'
          ? 'Semua_Jadwal'
          : filterMode === 'single'
            ? effectiveSingleDate || 'Semua'
            : filterMode === 'range'
              ? `${effectiveRangeStart}_sd_${effectiveRangeEnd}`
              : 'MultiTanggal';
      await downloadMixedPdfSections(
        [
          { element: coverSheetRef.current, multiPage: false, orientation: 'portrait' },
          { element: appendixSheetRef.current, multiPage: true, orientation: 'landscape' },
        ],
        `Undangan_Dosen_Penguji_${suffix}.pdf`
      );
      showToast(
        'Undangan Dosen Penguji Diunduh',
        'File PDF resmi (Halaman 1 A4 Portrait & Lampiran Jadwal A4 Landscape) beserta TTD Kaprodi berhasil diunduh.'
      );
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'Kendala teknis penyusunan PDF.';
      showToast('Gagal Mengunduh PDF', detail, 'warning');
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const activeDates = Array.from(
    new Set(filteredSchedules.map((ex) => ex.schedule.date).filter(Boolean))
  ).sort();

  const scopeSummaryLabel =
    filterMode === 'all'
      ? formatIndonesianDateRanges(activeDates)
      : filterMode === 'single'
        ? effectiveSingleDate
          ? formatIndonesianDate(effectiveSingleDate)
          : 'Belum ada jadwal'
        : filterMode === 'range'
          ? effectiveRangeStart && effectiveRangeEnd
            ? formatIndonesianDateSpan(effectiveRangeStart, effectiveRangeEnd)
            : 'Belum ada jadwal'
          : multiDates.length > 0
            ? formatIndonesianDateRanges(activeDates.length > 0 ? activeDates : multiDates)
            : 'Belum ada tanggal dipilih';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/75 overflow-y-auto p-3 sm:p-6 flex justify-center items-start"
      role="dialog"
      aria-modal="true"
      aria-label="Undangan Dosen Penguji (Jadwal Lengkap & TTD Kaprodi)"
    >
      <div className="bg-slate-100 rounded-xl max-w-6xl w-full shadow-2xl border border-slate-300 overflow-hidden my-4">
        {/* Toolbar Modal */}
        <div className="no-print bg-[#0F172A] text-white px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold">
              Undangan Dosen Penguji (Halaman 1 Portrait · Lampiran A4 Landscape)
            </h3>
            <p className="text-sm text-slate-300">
              Halaman surat pengantar berorientasi A4 Portrait dan lampiran jadwal lengkap berorientasi A4 Landscape berhuruf besar yang nyaman dibaca
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isDownloadingPdf || filteredSchedules.length === 0}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-600 text-white text-sm font-bold cursor-pointer disabled:cursor-not-allowed"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>{isDownloadingPdf ? 'Menyiapkan PDF...' : 'Unduh PDF'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[44px] rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-sm font-bold cursor-pointer"
            >
              <X className="w-4 h-4 shrink-0" />
              <span>Tutup</span>
            </button>
          </div>
        </div>

        {/* Kontrol Filter Tanggal & Tanggal Terbit Surat */}
        <div className="no-print bg-white border-b border-slate-300 p-5 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-[#0F172A] mr-2">Mode Pemilihan Tanggal:</span>
            {(
              [
                { id: 'all', label: 'Semua Tanggal' },
                { id: 'single', label: 'Satu Tanggal' },
                { id: 'multi', label: 'Beberapa Tanggal' },
                { id: 'range', label: 'Rentang Tanggal' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilterMode(opt.id)}
                className={`px-3.5 py-2 rounded-lg text-sm font-bold border cursor-pointer transition-colors ${
                  filterMode === opt.id
                    ? 'bg-[#0284C7] text-white border-[#0369A1]'
                    : 'bg-[#F8FAFC] text-[#0F172A] border-slate-300 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            {filterMode === 'single' && (
              <div>
                <label className="block text-xs font-bold text-[#0F172A] mb-1">
                  Pilih Tanggal Sidang
                </label>
                <div className="flex gap-2">
                  <input
                    type="date"
                    value={effectiveSingleDate}
                    onChange={(e) => setSingleDate(e.target.value)}
                    className="flex-1 min-h-[42px] px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-sm font-mono-tabular"
                  />
                </div>
              </div>
            )}

            {filterMode === 'range' && (
              <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#0F172A] mb-1">
                    Dari Tanggal
                  </label>
                  <input
                    type="date"
                    value={effectiveRangeStart}
                    onChange={(e) => setRangeStart(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#0F172A] mb-1">
                    Sampai Tanggal
                  </label>
                  <input
                    type="date"
                    value={effectiveRangeEnd}
                    onChange={(e) => setRangeEnd(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-sm font-mono-tabular"
                  />
                </div>
              </div>
            )}

            {filterMode === 'multi' && (
              <div className="md:col-span-2">
                <div className="text-xs font-bold text-[#0F172A] mb-1.5">
                  Pilih Satu atau Beberapa Tanggal Terjadwal ({multiDates.length} dipilih):
                </div>
                {uniqueDates.length === 0 ? (
                  <div className="text-sm text-slate-600">Belum ada tanggal terjadwal.</div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {uniqueDates.map((d) => {
                      const active = multiDates.includes(d);
                      return (
                        <label
                          key={d}
                          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                            active
                              ? 'bg-sky-50 border-[#0284C7] text-[#0369A1]'
                              : 'bg-white border-slate-300 text-slate-700'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() => toggleMultiDate(d)}
                            className="accent-[#0284C7]"
                          />
                          <span>{formatIndonesianDate(d)}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-[#0F172A] mb-1">
                Tanggal Diterbitkan Surat
              </label>
              <input
                type="date"
                value={letterDate}
                onChange={(e) => setLetterDate(e.target.value)}
                className="w-full min-h-[42px] px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-sm font-mono-tabular"
              />
            </div>
          </div>
        </div>

        {/* Pratinjau Halaman 1 (A4 Portrait) & Lampiran Halaman 2+ (A4 Landscape) */}
        <div className="p-4 sm:p-6 overflow-x-auto flex flex-col items-center gap-6">
          {/* Halaman 1: Surat Pengantar Undangan & TTD Kaprodi (A4 Portrait) */}
          <div
            ref={coverSheetRef}
            id="printable-document-sheet"
            className="a4-cover-letter bg-white text-[#0F172A] w-full max-w-[794px] p-7 sm:p-9 border border-slate-300 shadow-sm"
          >
            <AdminKopSurat />

            <div className="a4-doc-body space-y-5 text-[14.5px] text-[#0F172A]">
              <div className="a4-letter-meta flex flex-row justify-between gap-6 items-start">
                <div className="space-y-1.5 leading-snug">
                  <div>
                    <span className="inline-block w-24 font-medium">Lampiran</span>:{' '}
                    1 (Satu) Berkas Lampiran Jadwal Sidang Lengkap
                  </div>
                  <div>
                    <span className="inline-block w-24 font-medium">Hal</span>:{' '}
                    <strong>Undangan Menguji &amp; Jadwal Sidang Tugas Akhir / Skripsi</strong>
                  </div>
                </div>
                <div className="text-right font-medium shrink-0">
                  Semarang, {formatIndonesianDate(letterDate)}
                </div>
              </div>

              <div className="a4-letter-recipient space-y-0.5 font-medium">
                <p>Yth. Bapak/Ibu Tim Dewan Penguji, Pembimbing &amp; Panitera</p>
                <p>{SPECIAL_PRODI}</p>
                <p>Politeknik Kesehatan Kemenkes Semarang</p>
              </div>

              <p className="leading-relaxed">
                Dengan hormat, mengharap kehadiran Bapak/Ibu Dosen Penguji, Pembimbing, dan Panitera pada pelaksanaan Seminar Proposal / Ujian Hasil Skripsi mahasiswa {SPECIAL_PRODI} sesuai rincian jadwal lengkap terlampir pada halaman berikut:
              </p>

              <div className="bg-[#F8FAFC] border border-slate-300 rounded-lg px-4 py-3.5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 text-[14.5px]">
                <div className="flex-1 min-w-0 leading-relaxed">
                  <span className="font-bold">Cakupan Jadwal:</span> {scopeSummaryLabel}
                </div>
                <div className="shrink-0 whitespace-nowrap font-medium">
                  <span className="font-bold">Total Sesi Sidang:</span>{' '}
                  <span className="font-mono-tabular font-extrabold text-[#0284C7]">
                    {filteredSchedules.length} Peserta
                  </span>
                </div>
              </div>

              <p className="leading-relaxed">
                Demikian surat undangan resmi ini disampaikan. Atas perhatian, kesediaan waktu, dan kehadiran Bapak/Ibu diucapkan terima kasih.
              </p>

              {/* Blok TTD Kaprodi */}
              <div className="a4-keep-together pt-4 flex justify-end">
                <div className="a4-sig-card w-88 text-center space-y-1 text-[14.5px]">
                  <div>Semarang, {formatIndonesianDate(letterDate)}</div>
                  <div className="font-bold leading-snug">
                    Ketua Program Studi Teknologi Radiologi Pencitraan
                    <br />
                    Program Sarjana Terapan
                  </div>
                  <div className="a4-sig-spacer h-16 flex items-center justify-center my-2">
                    {kaprodiSigUrl ? (
                      <img
                        src={kaprodiSigUrl}
                        alt={`TTD Kaprodi ${kaprodiConfig.name}`}
                        className="a4-sig-img max-h-14 mx-auto object-contain"
                      />
                    ) : (
                      <div className="a4-sig-spacer h-14" aria-hidden="true" />
                    )}
                  </div>
                  <div className="font-bold underline">{kaprodiConfig.name || '................................'}</div>
                  <div className="font-mono-tabular text-sm font-semibold">
                    NIP. {kaprodiConfig.nip || '-'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Halaman 2+: Lampiran Jadwal Lengkap (A4 Landscape Font Besar) */}
          <div
            ref={appendixSheetRef}
            id="printable-appendix-sheet"
            className="bg-white text-[#0F172A] w-[1123px] min-w-[960px] max-w-[1123px] p-8 border border-slate-300 shadow-sm space-y-4"
          >
            <div className="a4-doc-body space-y-4 text-[#0F172A]">
              <div className="flex flex-wrap items-baseline justify-between gap-4 border-b-2 border-[#0F172A] pb-2.5">
                <div className="flex-1 min-w-0">
                  <h2 className="text-[22px] font-extrabold uppercase tracking-tight text-[#0F172A]">
                    LAMPIRAN JADWAL SIDANG TUGAS AKHIR / SKRIPSI
                  </h2>
                  <p className="text-[14.5px] font-semibold text-[#0F172A] mt-0.5 leading-snug">
                    {SPECIAL_PRODI} · {scopeSummaryLabel} · {filteredSchedules.length} Sesi Terjadwal
                  </p>
                </div>
                <div className="text-sm font-semibold text-[#0F172A] shrink-0">
                  Diterbitkan: {formatIndonesianDate(letterDate)}
                </div>
              </div>

              {filteredSchedules.length === 0 ? (
                <div className="p-6 border border-slate-300 rounded bg-slate-50 text-center text-base text-[#0F172A]">
                  Tidak ada jadwal ujian pada pilihan tanggal yang dipilih.
                </div>
              ) : (
                <table className="w-full border border-slate-400 text-[14px] text-[#0F172A]">
                  <thead>
                    <tr className="bg-slate-100 border-b-2 border-slate-400 text-left text-[14.5px]">
                      <th className="py-3 px-2.5 w-12 text-center font-extrabold">No</th>
                      <th className="py-3 px-3 w-[19%] font-extrabold">Hari / Tanggal &amp; Ruang</th>
                      <th className="py-3 px-3 w-[22%] font-extrabold">Peserta / NIM / Kelas</th>
                      <th className="py-3 px-3 w-[13%] font-extrabold">Jenis Sidang</th>
                      <th className="py-3 px-3 w-[31%] font-extrabold">Dewan Penguji &amp; Pembimbing</th>
                      <th className="py-3 px-3 w-[15%] font-extrabold">Panitera</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSchedules.map((ex, idx) => {
                      const ketua = findLecturer(lecturers, ex.ketuaPengujiId);
                      const peng1 = findLecturer(lecturers, ex.penguji1Id);
                      const peng2 = findLecturer(lecturers, ex.penguji2Id);
                      const pem1 = findLecturer(lecturers, ex.pembimbing1Id);
                      const pem2 = findLecturer(lecturers, ex.pembimbing2Id);
                      const pan = paniteras.find((p) => p.id === ex.schedule.paniteraId);

                      return (
                        <tr
                          key={ex.id}
                          className="border-b border-slate-300 align-top break-inside-avoid"
                        >
                          <td className="py-3 px-2.5 text-center font-mono-tabular font-bold text-[14.5px]">
                            {idx + 1}.
                          </td>
                          <td className="py-3 px-3 leading-relaxed">
                            <div className="font-bold text-[#0F172A]">
                              {formatIndonesianDate(ex.schedule.date)}
                            </div>
                            <div className="font-mono-tabular font-semibold text-[#0F172A]">
                              {ex.schedule.time}
                            </div>
                            <div className="font-medium text-[#0F172A]">{ex.schedule.room}</div>
                          </td>
                          <td className="py-3 px-3 leading-relaxed">
                            <div className="font-bold text-[#0F172A]">{ex.student.name}</div>
                            <div className="font-mono-tabular text-[#0F172A]">
                              NIM. {ex.student.nim}
                            </div>
                            <div className="font-medium text-[#0F172A]">
                              Kelas {ex.student.kelas}
                            </div>
                          </td>
                          <td className="py-3 px-3 font-bold text-[#0369A1] leading-relaxed">
                            {formatExamTypeLabel(ex.examType)}
                          </td>
                          <td className="py-3 px-3 space-y-1 leading-relaxed">
                            <div>
                              <strong>Ketua:</strong> {ketua?.name ?? 'Belum Di-plot'}
                            </div>
                            <div>
                              <strong>Penguji 1:</strong> {peng1?.name ?? 'Belum Di-plot'}
                            </div>
                            <div>
                              <strong>Penguji 2:</strong> {peng2?.name ?? 'Belum Di-plot'}
                            </div>
                            <div>
                              <strong>Pembimbing:</strong> {pem1?.name ?? '-'} / {pem2?.name ?? '-'}
                            </div>
                          </td>
                          <td className="py-3 px-3 font-bold text-[#0F172A] leading-relaxed">
                            {pan?.name ?? 'Belum Di-plot'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AdminRecapModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { exams, lecturers, paniteras, kaprodiConfig, userSignatures, examTimers, showToast } =
    useExam();
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [selectedScope, setSelectedScope] = useState<RecapScopeValue>('gabungan');

  const scopeOptions = useMemo(() => buildRecapScopeOptions(exams), [exams]);

  const activeScopeOption = useMemo(
    () => scopeOptions.find((o) => o.value === selectedScope) ?? scopeOptions[0],
    [scopeOptions, selectedScope]
  );

  useEffect(() => {
    if (!scopeOptions.some((o) => o.value === selectedScope)) {
      setSelectedScope('gabungan');
    }
  }, [scopeOptions, selectedScope]);

  const hasAnyRunningDuration = useMemo(
    () => exams.some((ex) => examTimers[ex.id]?.actualDuration?.status === 'running'),
    [exams, examTimers]
  );

  useEffect(() => {
    if (!open || !hasAnyRunningDuration) {
      setNowMs(Date.now());
      return;
    }
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [open, hasAnyRunningDuration]);

  const summary = useMemo(
    () =>
      computeRecapAnalytics({
        exams,
        lecturers,
        paniteras,
        examTimers,
        scope: activeScopeOption?.value ?? 'gabungan',
        scopeLabel: activeScopeOption?.label ?? 'Gabungan (Reguler & Seluruh RPL)',
        nowMs,
      }),
    [exams, lecturers, paniteras, examTimers, activeScopeOption, nowMs]
  );

  if (!open) return null;

  const kaprodiSigUrl = kaprodiConfig.nip
    ? userSignatures[kaprodiConfig.nip]?.signatureDataUrl ?? null
    : null;
  const todayIso = new Date().toISOString().slice(0, 10);
  const scopeSlug = (activeScopeOption?.shortLabel || 'Gabungan')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '');

  const handleDownloadExcel = () => {
    const wb = XLSX.utils.book_new();

    const wsSummary = XLSX.utils.aoa_to_sheet([
      ['LAPORAN REKAPITULASI & ANALITIK PELAKSANAAN SIDANG - E-XPOSE'],
      [SPECIAL_PRODI],
      ['Cakupan Data', summary.scopeLabel],
      ['Tanggal Ekspor', formatIndonesianDate(todayIso)],
      [],
      ['Indikator Rekapitulasi', 'Nilai / Jumlah'],
      ['Mahasiswa Terdaftar', summary.terdaftar],
      ['Sudah Terjadwal', summary.terjadwal],
      ['Sedang Berjalan (Aktif)', summary.sedangBerjalan],
      ['Belum Terjadwal', summary.belumTerjadwal],
      ['Sudah Teruji (Selesai Penilaian)', summary.sudahTeruji],
      ['Belum Teruji', summary.belumTeruji],
      ['Sidang dengan Durasi Terkunci', summary.durationStats.lockedCount],
      ['Rata-rata Lama Sidang Aktual', summary.durationStats.avgLabel],
      [
        'Sidang Terlama',
        summary.durationStats.longest
          ? `${summary.durationStats.longest.label} (${summary.durationStats.longest.studentName})`
          : '-',
      ],
      [
        'Sidang Tercepat',
        summary.durationStats.fastest
          ? `${summary.durationStats.fastest.label} (${summary.durationStats.fastest.studentName})`
          : '-',
      ],
      [
        'Nilai Akhir Tertinggi',
        summary.scoreStats.highestFinal
          ? `${summary.scoreStats.highestFinal.score} (${summary.scoreStats.highestFinal.grade} · ${summary.scoreStats.highestFinal.studentName})`
          : '-',
      ],
      [
        'Nilai Akhir Terendah',
        summary.scoreStats.lowestFinal
          ? `${summary.scoreStats.lowestFinal.score} (${summary.scoreStats.lowestFinal.grade} · ${summary.scoreStats.lowestFinal.studentName})`
          : '-',
      ],
      ['Rata-rata Nilai Akhir', summary.scoreStats.avgFinal ?? '-'],
      ['Rata-rata Selisih Nilai Antar Penguji', summary.scoreStats.avgSpread ?? '-'],
      [
        'Selisih Nilai Antar Penguji Terbesar',
        summary.scoreStats.maxSpread
          ? `${summary.scoreStats.maxSpread.spread} poin (${summary.scoreStats.maxSpread.studentName})`
          : '-',
      ],
    ]);
    wsSummary['!cols'] = [{ wch: 42 }, { wch: 42 }];
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan');

    const wsKelas = XLSX.utils.aoa_to_sheet([
      [
        'No',
        'Nama Kelas',
        'Skala Nilai',
        'Terdaftar',
        'Terjadwal',
        'Sedang Berjalan',
        'Belum Terjadwal',
        'Proposal',
        'Hasil',
        'Sudah Teruji',
        'Belum Teruji',
        'Rerata Lama Sidang',
      ],
      ...summary.classStats.map((c, idx) => [
        idx + 1,
        c.kelasName,
        c.scaleType,
        c.terdaftar,
        c.terjadwal,
        c.sedangBerjalan,
        c.belumTerjadwal,
        c.proposalCount,
        c.skripsiCount,
        c.sudahTeruji,
        c.belumTeruji,
        c.avgDurationLabel,
      ]),
      [
        '',
        'TOTAL KESELURUHAN',
        '-',
        summary.terdaftar,
        summary.terjadwal,
        summary.sedangBerjalan,
        summary.belumTerjadwal,
        summary.proposalCount,
        summary.skripsiCount,
        summary.sudahTeruji,
        summary.belumTeruji,
        summary.durationStats.avgLabel,
      ],
    ]);
    wsKelas['!cols'] = [
      { wch: 6 },
      { wch: 22 },
      { wch: 12 },
      { wch: 11 },
      { wch: 11 },
      { wch: 15 },
      { wch: 15 },
      { wch: 11 },
      { wch: 11 },
      { wch: 13 },
      { wch: 13 },
      { wch: 24 },
    ];
    XLSX.utils.book_append_sheet(wb, wsKelas, 'Rekap Per Kelas');

    const wsDosen = XLSX.utils.aoa_to_sheet([
      [
        'No',
        'Nama Dosen',
        'NIP',
        'Ketua Penguji',
        'Penguji 1',
        'Penguji 2',
        'Total Diuji',
        'Pembimbing 1',
        'Pembimbing 2',
        'Total Bimbingan',
        'Total Beban',
        'Sudah Teruji',
      ],
      ...summary.dosenStats.map((d, idx) => [
        idx + 1,
        d.lec.name,
        d.lec.nip,
        d.ketuaCount,
        d.penguji1Count,
        d.penguji2Count,
        d.totalDiuji,
        d.pembimbing1Count,
        d.pembimbing2Count,
        d.totalBimbingan,
        d.totalBeban,
        d.selesaiCount,
      ]),
    ]);
    wsDosen['!cols'] = [
      { wch: 6 },
      { wch: 36 },
      { wch: 22 },
      { wch: 14 },
      { wch: 12 },
      { wch: 12 },
      { wch: 13 },
      { wch: 14 },
      { wch: 14 },
      { wch: 16 },
      { wch: 14 },
      { wch: 14 },
    ];
    XLSX.utils.book_append_sheet(wb, wsDosen, 'Rekap Beban Dosen');

    const wsPanitera = XLSX.utils.aoa_to_sheet([
      [
        'No',
        'Nama Panitera',
        'NIP / ID',
        'Unit',
        'Total Jadwal Ditangani',
        'Sedang Berjalan',
        'Sudah Teruji',
      ],
      ...summary.paniteraStats.map((p, idx) => [
        idx + 1,
        p.pan.name,
        p.pan.nip,
        p.pan.unit,
        p.total,
        p.berjalan,
        p.selesai,
      ]),
    ]);
    wsPanitera['!cols'] = [
      { wch: 6 },
      { wch: 34 },
      { wch: 22 },
      { wch: 36 },
      { wch: 22 },
      { wch: 16 },
      { wch: 15 },
    ];
    XLSX.utils.book_append_sheet(wb, wsPanitera, 'Rekap Panitera');

    const wsNilai = XLSX.utils.aoa_to_sheet([
      [
        'No',
        'Nama Mahasiswa',
        'NIM',
        'Kelas',
        'Skala Nilai',
        'Ketua Penguji',
        'Penguji 1',
        'Penguji 2',
        'Rerata Penguji',
        'Selisih Antar Penguji',
        'Rerata Bimbingan',
        'Nilai Akhir (40%+60%)',
        'Huruf Mutu',
        'Status Nilai',
      ],
      ...summary.scoreRecords.map((r, idx) => [
        idx + 1,
        r.exam.student.name,
        r.exam.student.nim,
        r.exam.student.kelas,
        r.scaleType,
        r.ketuaScore ?? '-',
        r.penguji1Score ?? '-',
        r.penguji2Score ?? '-',
        r.examinerAvg ?? '-',
        r.examinerSpread ?? '-',
        r.guidanceAvg ?? '-',
        r.finalScore ?? '-',
        r.gradeLambang,
        r.isComplete ? 'Lengkap (Final)' : 'Berjalan (Parsial)',
      ]),
    ]);
    wsNilai['!cols'] = [
      { wch: 6 },
      { wch: 28 },
      { wch: 18 },
      { wch: 16 },
      { wch: 12 },
      { wch: 14 },
      { wch: 12 },
      { wch: 12 },
      { wch: 15 },
      { wch: 20 },
      { wch: 16 },
      { wch: 20 },
      { wch: 12 },
      { wch: 18 },
    ];
    XLSX.utils.book_append_sheet(wb, wsNilai, 'Statistik & Rincian Nilai');

    const wsDurasi = XLSX.utils.aoa_to_sheet([
      [
        'No',
        'Nama Mahasiswa',
        'NIM',
        'Kelas',
        'Jenis Sidang',
        'Tanggal Sidang',
        'Ruangan',
        'Mulai Presentasi',
        'Selesai / Terkunci',
        'Durasi Aktual (MM:SS)',
        'Durasi Aktual (Menit)',
        'Target Agenda (Menit)',
        'Status Pencatatan',
      ],
      ...summary.durationRecords.map((rec, idx) => [
        idx + 1,
        rec.exam.student.name,
        rec.exam.student.nim,
        rec.exam.student.kelas,
        formatExamTypeLabel(rec.exam.examType),
        rec.exam.schedule.isScheduled ? formatIndonesianDate(rec.exam.schedule.date) : '-',
        rec.exam.schedule.isScheduled ? rec.exam.schedule.room : '-',
        rec.startLabel,
        rec.endLabel,
        rec.isRecorded ? formatTimerClock(rec.elapsedSec) : '-',
        rec.isRecorded ? Number((rec.elapsedSec / 60).toFixed(1)) : '-',
        rec.agendaMinutes,
        rec.durationStateLabel,
      ]),
    ]);
    wsDurasi['!cols'] = [
      { wch: 6 },
      { wch: 28 },
      { wch: 18 },
      { wch: 16 },
      { wch: 16 },
      { wch: 22 },
      { wch: 20 },
      { wch: 16 },
      { wch: 16 },
      { wch: 20 },
      { wch: 20 },
      { wch: 20 },
      { wch: 28 },
    ];
    XLSX.utils.book_append_sheet(wb, wsDurasi, 'Rekap Durasi Sidang');

    const filename = `Laporan_Rekapitulasi_${scopeSlug}_E-XPOSE_${todayIso}.xlsx`;
    XLSX.writeFile(wb, filename);
    showToast(
      'Laporan Excel Diunduh',
      `File ${filename} berisi ringkasan, rekap per kelas, beban dosen, panitera, statistik nilai, dan durasi sidang telah diunduh.`
    );
  };

  const handleDownloadPdf = async () => {
    if (!sheetRef.current || isDownloadingPdf) return;
    setIsDownloadingPdf(true);
    try {
      await downloadElementAsPdf(
        sheetRef.current,
        `Laporan_Rekapitulasi_${scopeSlug}_E-XPOSE_${todayIso}.pdf`,
        { multiPage: true }
      );
      showToast(
        'Laporan PDF Diunduh',
        `Laporan Rekapitulasi (${summary.scopeLabel}) berformat PDF multi-halaman telah diunduh.`
      );
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'Kendala teknis penyusunan PDF.';
      showToast('Gagal Mengunduh PDF', detail, 'warning');
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  // --- Data Ringkas untuk Grafik & Tabel Tanpa Duplikasi ---
  const totalExams = summary.filteredExams.length;
  const scheduledPct = totalExams > 0 ? Math.round((summary.terjadwal / totalExams) * 100) : 0;
  const completedPct = totalExams > 0 ? Math.round((summary.sudahTeruji / totalExams) * 100) : 0;

  // 1. Distribusi Status Tahapan Mahasiswa (GRAFIK SAJA)
  const stageCounts = [
    {
      key: 'mengajukan',
      label: 'Mengajukan Proposal',
      count: summary.filteredExams.filter(
        (ex) => ex.examType === 'Proposal' && !ex.schedule.isScheduled
      ).length,
      color: '#D97706',
    },
    {
      key: 'ujian_proposal',
      label: 'Ujian Proposal',
      count: summary.filteredExams.filter(
        (ex) =>
          ex.examType === 'Proposal' && ex.schedule.isScheduled && !isExamFullyGraded(ex)
      ).length,
      color: '#0284C7',
    },
    {
      key: 'sidang_hasil',
      label: 'Sidang Hasil',
      count: summary.filteredExams.filter(
        (ex) => ex.examType === 'Skripsi' && !isExamFullyGraded(ex)
      ).length,
      color: '#0EA5E9',
    },
    {
      key: 'selesai',
      label: 'Selesai / Lulus',
      count: summary.filteredExams.filter((ex) => isExamFullyGraded(ex)).length,
      color: '#059669',
    },
  ];
  const stageTotal = Math.max(1, totalExams);
  const donutRadius = 50;
  const donutCirc = 2 * Math.PI * donutRadius;
  let runningOffset = 0;
  const donutSegments = stageCounts.map((s) => {
    const dash = totalExams > 0 ? (s.count / stageTotal) * donutCirc : 0;
    const seg = { ...s, dash, offset: -runningOffset };
    runningOffset += dash;
    return seg;
  });

  // 2. Sebaran Peserta per Kelas (GRAFIK SAJA)
  const maxClassCount = Math.max(1, ...summary.classStats.map((c) => c.terdaftar));
  const sortedClassesDesc = [...summary.classStats].sort((a, b) => b.terdaftar - a.terdaftar);
  const largestClass = sortedClassesDesc[0];
  const smallestClass = sortedClassesDesc[sortedClassesDesc.length - 1];

  // 3. Distribusi Predikat / Rentang Nilai Akhir (GRAFIK SAJA)
  const gradeDist = summary.scoreStats.gradeDistribution;
  const maxGradeCount = Math.max(1, ...gradeDist.map((g) => g.count));
  const topGradeBucket = [...gradeDist].sort((a, b) => b.count - a.count)[0];

  // 4. Analisis Beban Dosen (TABEL SAJA)
  const dosenTotalList = summary.dosenStats.map((d) => d.totalBeban);
  const minDosenBeban = dosenTotalList.length > 0 ? Math.min(...dosenTotalList) : 0;
  const maxDosenBeban = dosenTotalList.length > 0 ? Math.max(...dosenTotalList) : 0;
  const avgDosenBeban =
    dosenTotalList.length > 0
      ? (dosenTotalList.reduce((acc, v) => acc + v, 0) / dosenTotalList.length).toFixed(1)
      : '0';

  // 5. Rekap Panitera & Status Berita Acara (TABEL SAJA)
  const paniteraBaRows = paniteras.map((pan) => {
    const assigned = summary.filteredExams.filter((ex) => ex.schedule.paniteraId === pan.id);
    const baSelesai = assigned.filter(
      (ex) => isBeritaAcaraReady(ex) && Boolean(ex.schedule.beritaAcaraNumber?.trim())
    ).length;
    return {
      pan,
      total: assigned.length,
      baSelesai,
      tertunda: Math.max(0, assigned.length - baSelesai),
    };
  });
  const totalPanAssigned = paniteraBaRows.reduce((s, r) => s + r.total, 0);
  const totalBaSelesai = paniteraBaRows.reduce((s, r) => s + r.baSelesai, 0);
  const baPct = totalPanAssigned > 0 ? Math.round((totalBaSelesai / totalPanAssigned) * 100) : 0;

  // 6. Ringkasan Hasil Sidang / Status Revisi (TABEL SAJA)
  const scoreByExamId = new Map(summary.scoreRecords.map((r) => [r.exam.id, r]));
  const resultRows = summary.filteredExams.map((ex) => {
    const ketuaEval =
      ex.examType === 'Proposal'
        ? ex.examinerEvaluations.ketuaPenguji.proposal
        : ex.examinerEvaluations.ketuaPenguji.skripsi;
    const scoreRec = scoreByExamId.get(ex.id);
    const outcomeText =
      ex.examType === 'Skripsi' && scoreRec?.isComplete && scoreRec.finalScore !== null
        ? `${scoreRec.finalScore} (${scoreRec.gradeLambang})`
        : ketuaEval.status
          ? formatOfficialOutcomeLabel(ketuaEval.status)
          : isExamFullyGraded(ex)
            ? 'Selesai'
            : 'Proses / Menunggu';
    return {
      exam: ex,
      outcomeText,
      revisionDays: ketuaEval.revisionDays,
      isSubmittedKetua: ketuaEval.submitted,
    };
  });

  const decidedCount = resultRows.filter((r) => r.isSubmittedKetua).length;
  const stageLead = [...stageCounts].sort((a, b) => b.count - a.count)[0];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/75 overflow-y-auto p-3 sm:p-6 flex justify-center items-start"
      role="dialog"
      aria-modal="true"
      aria-label="Laporan Rekapitulasi Admin"
    >
      <div className="bg-slate-100 rounded-xl max-w-5xl w-full shadow-2xl border border-slate-300 overflow-hidden my-4">
        <div className="no-print nusantara-header-accent text-white px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-emerald-300 shrink-0" />
              <h3 className="text-lg font-bold">
                Laporan Rekapitulasi &amp; Analitik Sidang (Admin)
              </h3>
            </div>
            <p className="text-sm text-slate-200 mt-0.5">
              Ringkasan eksekutif, grafik distribusi proporsional, dan tabel rekapitulasi resmi dengan narasi analisis singkat siap cetak PDF A4.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadExcel}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-sm font-bold cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>Unduh Excel</span>
            </button>
            <button
              type="button"
              disabled={isDownloadingPdf}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-bold cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>{isDownloadingPdf ? 'Menyiapkan PDF...' : 'Unduh PDF'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[44px] rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-sm font-bold cursor-pointer"
            >
              <X className="w-4 h-4 shrink-0" />
              <span>Tutup</span>
            </button>
          </div>
        </div>
        <div className="no-print nusantara-border-ribbon w-full" aria-hidden="true" />

        {/* Kontrol Pilihan Cakupan Kelas / Sub-Kelas RPL */}
        <div className="no-print bg-white border-b border-slate-300 px-5 py-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#0F172A]">
              <Filter className="w-4 h-4 text-[#0284C7] shrink-0" />
              <span>Pilih Cakupan Kelas Laporan Rekapitulasi:</span>
            </div>
            <span className="text-xs font-semibold text-slate-600">
              Menampilkan{' '}
              <strong className="font-mono-tabular text-[#0284C7]">{summary.terdaftar}</strong>{' '}
              mahasiswa ({summary.scopeLabel})
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Cakupan Kelas Laporan">
            {scopeOptions.map((opt) => {
              const active = activeScopeOption?.value === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setSelectedScope(opt.value)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0284C7] border-[#0369A1] text-white shadow-xs'
                      : 'bg-[#F8FAFC] border-slate-300 text-[#0F172A] hover:bg-slate-100'
                  }`}
                >
                  <span>{opt.label}</span>
                  <span
                    className={`font-mono-tabular px-1.5 py-0.5 rounded text-[10px] ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-800'
                    }`}
                  >
                    {opt.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-4 sm:p-8 flex justify-center">
          <div
            ref={sheetRef}
            id="printable-document-sheet"
            className="bg-white text-[#0F172A] w-full max-w-[794px] p-6 sm:p-9 border border-slate-300 shadow-sm"
          >
            <AdminKopSurat />

            <div className="a4-doc-body space-y-6 text-sm">
              {/* Judul Dokumen Formal */}
              <div className="text-center border-b border-slate-300 pb-3">
                <h2 className="text-lg font-extrabold tracking-tight text-[#0F172A]">
                  LAPORAN REKAPITULASI &amp; ANALITIK PELAKSANAAN SIDANG
                </h2>
                <p className="text-xs text-slate-700 mt-1 font-semibold">
                  Cakupan Data: <span className="text-[#0369A1]">{summary.scopeLabel}</span> ·{' '}
                  {summary.terdaftar} Mahasiswa
                </p>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  {SYSTEM_TITLE} ({SPECIAL_PRODI}) · Tanggal Cetak: {formatIndonesianDate(todayIso)}
                </p>
              </div>

              {/* RINGKASAN EKSEKUTIF (HALAMAN PERTAMA) */}
              <section className="a4-keep-together space-y-3">
                <h3 className="text-sm font-bold text-[#0F172A]">
                  Ringkasan Eksekutif
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="border border-slate-300 rounded-lg p-3 bg-slate-50">
                    <div className="text-[10.5px] font-semibold text-slate-600">
                      Total Mahasiswa
                    </div>
                    <div className="font-mono-tabular text-2xl font-extrabold text-[#0F172A] mt-0.5">
                      {summary.terdaftar}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">
                      {summary.proposalCount} Proposal · {summary.skripsiCount} Hasil
                    </div>
                  </div>
                  <div className="border border-sky-200 rounded-lg p-3 bg-sky-50/70">
                    <div className="text-[10.5px] font-semibold text-[#0369A1]">Terjadwal</div>
                    <div className="font-mono-tabular text-2xl font-extrabold text-[#0284C7] mt-0.5">
                      {summary.terjadwal}
                    </div>
                    <div className="text-[10px] text-slate-600 mt-0.5">
                      {scheduledPct}% dari total peserta
                    </div>
                  </div>
                  <div className="border border-emerald-200 rounded-lg p-3 bg-emerald-50/70">
                    <div className="text-[10.5px] font-semibold text-emerald-800">
                      Selesai / Lulus
                    </div>
                    <div className="font-mono-tabular text-2xl font-extrabold text-[#059669] mt-0.5">
                      {summary.sudahTeruji}
                    </div>
                    <div className="text-[10px] text-slate-600 mt-0.5">
                      {completedPct}% tuntas dinilai
                    </div>
                  </div>
                  <div className="border border-slate-300 rounded-lg p-3 bg-white">
                    <div className="text-[10.5px] font-semibold text-slate-600">
                      Rata-rata Nilai
                    </div>
                    <div className="font-mono-tabular text-2xl font-extrabold text-[#0F172A] mt-0.5">
                      {summary.scoreStats.avgFinal ?? '-'}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">
                      {summary.scoreStats.gradedCount} nilai akhir lengkap
                    </div>
                  </div>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed bg-slate-50 border border-slate-200 rounded-lg p-3">
                  Pada cakupan <strong>{summary.scopeLabel}</strong> tercatat sebanyak{' '}
                  <strong>{summary.terdaftar} mahasiswa</strong> dengan{' '}
                  <strong>{summary.terjadwal} peserta ({scheduledPct}%)</strong> telah memiliki
                  jadwal sidang aktif dan <strong>{summary.belumTerjadwal} peserta</strong> masih
                  menunggu penjadwalan. Hingga tanggal laporan ini dicetak,{' '}
                  <strong>{summary.sudahTeruji} peserta ({completedPct}%)</strong> telah menyelesaikan
                  seluruh rangkaian penilaian
                  {summary.scoreStats.avgFinal !== null
                    ? ` dengan rata-rata nilai akhir ${summary.scoreStats.avgFinal}.`
                    : ', sementara rekap nilai akhir akan otomatis terisi setelah sidang hasil selesai dinilai oleh tim penguji.'}
                </p>
              </section>

              {/* BAGIAN 1: DISTRIBUSI STATUS TAHAPAN MAHASISWA (GRAFIK SAJA) */}
              <section className="a4-keep-together border border-slate-300 rounded-lg p-4 space-y-3">
                <h3 className="text-sm font-bold text-[#0F172A]">
                  1. Distribusi Status Tahapan Mahasiswa
                </h3>
                {totalExams === 0 ? (
                  <p className="text-xs text-slate-600 py-2">
                    Belum ada data mahasiswa pada cakupan ini.
                  </p>
                ) : (
                  <div className="flex flex-col sm:flex-row items-center gap-6">
                    <div className="shrink-0">
                      <svg
                        width="132"
                        height="132"
                        viewBox="0 0 132 132"
                        role="img"
                        aria-label="Grafik donat distribusi status tahapan mahasiswa"
                      >
                        <circle
                          cx="66"
                          cy="66"
                          r={donutRadius}
                          fill="none"
                          stroke="#E2E8F0"
                          strokeWidth="18"
                        />
                        <g transform="rotate(-90 66 66)">
                          {donutSegments.map(
                            (seg) =>
                              seg.count > 0 && (
                                <circle
                                  key={seg.key}
                                  cx="66"
                                  cy="66"
                                  r={donutRadius}
                                  fill="none"
                                  stroke={seg.color}
                                  strokeWidth="18"
                                  strokeDasharray={`${seg.dash} ${donutCirc}`}
                                  strokeDashoffset={seg.offset}
                                />
                              )
                          )}
                        </g>
                        <text
                          x="66"
                          y="63"
                          textAnchor="middle"
                          fontSize="20"
                          fontWeight="800"
                          fill="#0F172A"
                        >
                          {totalExams}
                        </text>
                        <text
                          x="66"
                          y="78"
                          textAnchor="middle"
                          fontSize="9.5"
                          fontWeight="600"
                          fill="#475569"
                        >
                          Mahasiswa
                        </text>
                      </svg>
                    </div>
                    <div className="flex-1 w-full space-y-2">
                      {stageCounts.map((s) => {
                        const pct = totalExams > 0 ? Math.round((s.count / totalExams) * 100) : 0;
                        return (
                          <div key={s.key} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-[#0F172A]">{s.label}</span>
                              <span className="font-mono-tabular font-bold text-slate-700">
                                {s.count} peserta ({pct}%)
                              </span>
                            </div>
                            <div className="w-full h-2.5 bg-slate-100 rounded overflow-hidden border border-slate-200">
                              <div
                                style={{
                                  width: `${totalExams > 0 ? (s.count / totalExams) * 100 : 0}%`,
                                  backgroundColor: s.color,
                                }}
                                className="h-full"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
                <p className="text-xs text-slate-600 leading-relaxed pt-1 border-t border-slate-200">
                  {totalExams === 0
                    ? 'Distribusi tahapan akan tampil otomatis setelah data mahasiswa ditambahkan.'
                    : `Tahapan dengan jumlah peserta terbanyak saat ini adalah ${stageLead.label} sebanyak ${stageLead.count} mahasiswa (${Math.round((stageLead.count / totalExams) * 100)}%). Visualisasi ini memudahkan pemantauan percepatan peserta dari pengajuan proposal hingga tuntas sidang.`}
                </p>
              </section>

              {/* BAGIAN 2: SEBARAN PESERTA PER KELAS (GRAFIK SAJA) */}
              <section className="a4-keep-together border border-slate-300 rounded-lg p-4 space-y-3">
                <h3 className="text-sm font-bold text-[#0F172A]">
                  2. Sebaran Peserta per Kelas
                </h3>
                {summary.classStats.length === 0 ? (
                  <p className="text-xs text-slate-600 py-2">
                    Belum ada sebaran kelas pada cakupan ini.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {summary.classStats.map((cls) => {
                      const barPct = Math.max(2, (cls.terdaftar / maxClassCount) * 100);
                      const sharePct =
                        totalExams > 0 ? Math.round((cls.terdaftar / totalExams) * 100) : 0;
                      return (
                        <div key={cls.kelasName} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-[#0F172A]">
                              {cls.kelasName}{' '}
                              <span className="font-normal text-slate-500">({cls.scaleType})</span>
                            </span>
                            <span className="font-mono-tabular font-bold text-[#0369A1]">
                              {cls.terdaftar} mahasiswa ({sharePct}%)
                            </span>
                          </div>
                          <div className="w-full h-4 bg-slate-100 rounded overflow-hidden border border-slate-200">
                            <div
                              style={{ width: `${barPct}%` }}
                              className="h-full bg-[#0284C7]"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                <p className="text-xs text-slate-600 leading-relaxed pt-1 border-t border-slate-200">
                  {summary.classStats.length === 0
                    ? 'Sebaran peserta per kelas akan muncul otomatis sesuai data aktif.'
                    : summary.classStats.length === 1
                      ? `Seluruh peserta pada cakupan ini berasal dari kelas ${largestClass.kelasName} sebanyak ${largestClass.terdaftar} mahasiswa.`
                      : `Proporsi peserta terbesar berasal dari kelas ${largestClass.kelasName} (${largestClass.terdaftar} mahasiswa) dan terkecil pada kelas ${smallestClass.kelasName} (${smallestClass.terdaftar} mahasiswa). Perbandingan ini membantu penyesuaian kuota ruangan dan jadwal sidang tiap angkatan.`}
                </p>
              </section>

              {/* BAGIAN 3: DISTRIBUSI PREDIKAT / RENTANG NILAI AKHIR (GRAFIK SAJA) */}
              <section className="a4-keep-together border border-slate-300 rounded-lg p-4 space-y-3">
                <h3 className="text-sm font-bold text-[#0F172A]">
                  3. Ringkasan Distribusi Predikat / Rentang Nilai Akhir
                </h3>
                {gradeDist.length === 0 ? (
                  <p className="text-xs text-slate-600 py-3 text-center bg-slate-50 border border-slate-200 rounded">
                    Belum ada nilai akhir Sidang Hasil yang selesai dinilai untuk ditampilkan dalam histogram.
                  </p>
                ) : (
                  <div className="pt-2">
                    <div className="grid gap-3 items-end h-36 px-2 border-b border-slate-400" style={{ gridTemplateColumns: `repeat(${gradeDist.length}, minmax(0, 1fr))` }}>
                      {gradeDist.map((gd) => {
                        const heightPct = Math.max(8, (gd.count / maxGradeCount) * 100);
                        return (
                          <div key={gd.label} className="flex flex-col items-center justify-end h-full">
                            <span className="font-mono-tabular text-[11px] font-bold text-[#0F172A] mb-1">
                              {gd.count}
                            </span>
                            <div
                              style={{ height: `${heightPct}%` }}
                              className="w-full max-w-[56px] rounded-t bg-[#059669] border border-emerald-700/20"
                            />
                          </div>
                        );
                      })}
                    </div>
                    <div className="grid gap-3 px-2 pt-1.5" style={{ gridTemplateColumns: `repeat(${gradeDist.length}, minmax(0, 1fr))` }}>
                      {gradeDist.map((gd) => (
                        <div
                          key={gd.label}
                          className="text-center text-[11px] font-bold text-slate-700 truncate"
                        >
                          {gd.label}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <p className="text-xs text-slate-600 leading-relaxed pt-1 border-t border-slate-200">
                  {summary.scoreStats.gradedCount === 0
                    ? 'Rata-rata dan sebaran predikat nilai akhir akan dihitung secara otomatis setelah seluruh penguji dan pembimbing menyimpan nilai Sidang Hasil.'
                    : `Dari ${summary.scoreStats.gradedCount} mahasiswa dengan nilai akhir lengkap, rata-rata nilai tercatat ${summary.scoreStats.avgFinal} (tertinggi ${summary.scoreStats.highestFinal?.score ?? '-'} / ${summary.scoreStats.highestFinal?.grade ?? '-'}, terendah ${summary.scoreStats.lowestFinal?.score ?? '-'} / ${summary.scoreStats.lowestFinal?.grade ?? '-'}). Predikat terbanyak berada pada kelompok ${topGradeBucket?.label ?? '-'} sebanyak ${topGradeBucket?.count ?? 0} mahasiswa.`}
                </p>
              </section>

              {/* BAGIAN 4: REKAPITULASI BEBAN MENGUJI & MEMBIMBING DOSEN (TABEL SAJA) */}
              <section className="space-y-2.5">
                <h3 className="text-sm font-bold text-[#0F172A]">
                  4. Rekapitulasi Beban Menguji &amp; Membimbing Dosen
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {summary.dosenStats.length === 0
                    ? 'Belum ada data dosen yang terdaftar untuk dievaluasi beban sesinya.'
                    : `Rata-rata total penugasan tiap dosen tercatat ${avgDosenBeban} sesi (rentang ${minDosenBeban} hingga ${maxDosenBeban} sesi). Tabel berikut merangkum distribusi peran Ketua Penguji, Penguji 1, Penguji 2, dan Pembimbing untuk evaluasi pemerataan beban kerja.`}
                </p>
                <table className="w-full border border-slate-300 text-[11px]">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-300 text-left">
                      <th className="py-2 px-2.5">Nama Dosen</th>
                      <th className="py-2 px-2 text-center w-16">Ketua</th>
                      <th className="py-2 px-2 text-center w-20">Penguji 1</th>
                      <th className="py-2 px-2 text-center w-20">Penguji 2</th>
                      <th className="py-2 px-2 text-center w-24">Pembimbing</th>
                      <th className="py-2 px-2 text-center w-20">Total Sesi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.dosenStats.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-3 px-2 text-center text-slate-500">
                          Belum ada data beban dosen.
                        </td>
                      </tr>
                    ) : (
                      summary.dosenStats.map((d) => (
                        <tr key={d.lec.id} className="border-b border-slate-200 break-inside-avoid">
                          <td className="py-1.5 px-2.5 font-semibold text-[#0F172A]">
                            {d.lec.name}
                          </td>
                          <td className="py-1.5 px-2 text-center font-mono-tabular">
                            {d.ketuaCount}
                          </td>
                          <td className="py-1.5 px-2 text-center font-mono-tabular">
                            {d.penguji1Count}
                          </td>
                          <td className="py-1.5 px-2 text-center font-mono-tabular">
                            {d.penguji2Count}
                          </td>
                          <td className="py-1.5 px-2 text-center font-mono-tabular">
                            {d.totalBimbingan}
                          </td>
                          <td className="py-1.5 px-2 text-center font-mono-tabular font-bold text-[#0369A1]">
                            {d.totalBeban}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </section>

              {/* BAGIAN 5: REKAPITULASI SESI PER PANITERA & STATUS BERITA ACARA (TABEL SAJA) */}
              <section className="space-y-2.5">
                <h3 className="text-sm font-bold text-[#0F172A]">
                  5. Rekapitulasi Sesi per Panitera &amp; Status Berita Acara
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {totalPanAssigned === 0
                    ? 'Belum ada sesi sidang yang di-plot kepada Panitera pada cakupan ini.'
                    : `Dari ${totalPanAssigned} sesi sidang yang telah di-plot ke Panitera, sebanyak ${totalBaSelesai} Berita Acara (${baPct}%) telah selesai bernomor resmi dan ${totalPanAssigned - totalBaSelesai} sesi masih tertunda penyelesaiannya.`}
                </p>
                <table className="w-full border border-slate-300 text-[11px]">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-300 text-left">
                      <th className="py-2 px-2.5">Nama Panitera</th>
                      <th className="py-2 px-2 text-center w-28">Jumlah Sesi</th>
                      <th className="py-2 px-2 text-center w-36">Berita Acara Selesai</th>
                      <th className="py-2 px-2 text-center w-28">Tertunda</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paniteraBaRows.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-3 px-2 text-center text-slate-500">
                          Belum ada data Panitera.
                        </td>
                      </tr>
                    ) : (
                      paniteraBaRows.map((row) => (
                        <tr key={row.pan.id} className="border-b border-slate-200 break-inside-avoid">
                          <td className="py-1.5 px-2.5 font-semibold text-[#0F172A]">
                            {row.pan.name}
                          </td>
                          <td className="py-1.5 px-2 text-center font-mono-tabular font-bold">
                            {row.total}
                          </td>
                          <td className="py-1.5 px-2 text-center font-mono-tabular font-bold text-[#059669]">
                            {row.baSelesai}
                          </td>
                          <td className="py-1.5 px-2 text-center font-mono-tabular text-amber-800 font-semibold">
                            {row.tertunda}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </section>

              {/* BAGIAN 6: RINGKASAN HASIL SIDANG / STATUS REVISI (TABEL SAJA) */}
              <section className="space-y-2.5">
                <h3 className="text-sm font-bold text-[#0F172A]">
                  6. Ringkasan Hasil Sidang &amp; Status Revisi
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {resultRows.length === 0
                    ? 'Belum ada data hasil sidang maupun batas waktu revisi pada cakupan ini.'
                    : `Sebanyak ${decidedCount} dari ${resultRows.length} peserta telah memperoleh keputusan resmi Ketua Penguji beserta penetapan batas waktu revisi (hari kalender). Kolom batas revisi disinkronkan langsung dari input Ketua Penguji pada setiap sidang.`}
                </p>
                <table className="w-full border border-slate-300 text-[10.5px]">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-300 text-left">
                      <th className="py-2 px-2 w-28">NIM</th>
                      <th className="py-2 px-2">Nama</th>
                      <th className="py-2 px-2 w-24">Kelas</th>
                      <th className="py-2 px-2 w-28">Jenis Sidang</th>
                      <th className="py-2 px-2">Nilai / Keputusan</th>
                      <th className="py-2 px-2 text-center w-28">Batas Revisi (Hari)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {resultRows.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-3 px-2 text-center text-slate-500">
                          Belum ada peserta pada cakupan ini.
                        </td>
                      </tr>
                    ) : (
                      resultRows.map((row) => (
                        <tr
                          key={row.exam.id}
                          className="border-b border-slate-200 break-inside-avoid align-top"
                        >
                          <td className="py-1.5 px-2 font-mono-tabular text-slate-700">
                            {row.exam.student.nim}
                          </td>
                          <td className="py-1.5 px-2 font-semibold text-[#0F172A]">
                            {row.exam.student.name}
                          </td>
                          <td className="py-1.5 px-2 text-slate-700">
                            {row.exam.student.kelas}
                          </td>
                          <td className="py-1.5 px-2 text-slate-700">
                            {row.exam.examType === 'Proposal' ? 'Seminar Proposal' : 'Sidang Hasil'}
                          </td>
                          <td className="py-1.5 px-2 font-semibold text-[#0369A1]">
                            {row.outcomeText}
                          </td>
                          <td className="py-1.5 px-2 text-center font-mono-tabular font-bold text-[#0F172A]">
                            {row.isSubmittedKetua ? `${row.revisionDays} hari` : '-'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </section>

              {/* Pengesahan Kaprodi */}
              <div className="a4-keep-together pt-3 flex justify-end">
                <div className="a4-sig-card w-80 text-center space-y-1">
                  <div>Semarang, {formatIndonesianDate(todayIso)}</div>
                  <div className="font-bold leading-snug">
                    Mengetahui,
                    <br />
                    Ketua Program Studi Teknologi Radiologi Pencitraan
                  </div>
                  <div className="a4-sig-spacer h-14 flex items-center justify-center my-1">
                    {kaprodiSigUrl ? (
                      <img
                        src={kaprodiSigUrl}
                        alt={`TTD Kaprodi ${kaprodiConfig.name}`}
                        className="a4-sig-img max-h-12 mx-auto object-contain"
                      />
                    ) : (
                      <div className="a4-sig-spacer h-12" aria-hidden="true" />
                    )}
                  </div>
                  <div className="font-bold underline">{kaprodiConfig.name || '................................'}</div>
                  <div className="font-mono-tabular text-xs">NIP. {kaprodiConfig.nip || '-'}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AdminPlottingScheduleModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { exams, lecturers, paniteras, kaprodiConfig, userSignatures, showToast } = useExam();
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'scheduled' | 'all'>('scheduled');
  const [classFilter, setClassFilter] = useState<string>('semua');

  const availableClasses = useMemo(
    () =>
      Array.from(
        new Set(exams.map((e) => (e.student.kelas || 'Reguler').trim() || 'Reguler'))
      ).sort((a, b) => a.localeCompare(b, 'id')),
    [exams]
  );

  const filteredList = useMemo(() => {
    return exams
      .filter((e) => (statusFilter === 'scheduled' ? e.schedule.isScheduled : true))
      .filter((e) =>
        classFilter === 'semua'
          ? true
          : ((e.student.kelas || 'Reguler').trim() || 'Reguler') === classFilter
      )
      .sort((a, b) => {
        if (a.schedule.isScheduled && !b.schedule.isScheduled) return -1;
        if (!a.schedule.isScheduled && b.schedule.isScheduled) return 1;
        const dc = (a.schedule.date || '').localeCompare(b.schedule.date || '');
        if (dc !== 0) return dc;
        return a.student.name.localeCompare(b.student.name, 'id');
      });
  }, [exams, statusFilter, classFilter]);

  if (!open) return null;

  const kaprodiSigUrl = kaprodiConfig.nip
    ? userSignatures[kaprodiConfig.nip]?.signatureDataUrl ?? null
    : null;
  const todayIso = new Date().toISOString().slice(0, 10);

  const handleDownloadExcel = () => {
    const wb = XLSX.utils.book_new();
    const rows = filteredList.map((ex, idx) => {
      const ketua = findLecturer(lecturers, ex.ketuaPengujiId);
      const p1 = findLecturer(lecturers, ex.penguji1Id);
      const p2 = findLecturer(lecturers, ex.penguji2Id);
      const pem1 = findLecturer(lecturers, ex.pembimbing1Id);
      const pem2 = findLecturer(lecturers, ex.pembimbing2Id);
      const pan = paniteras.find((p) => p.id === ex.schedule.paniteraId);
      const statusLabel = !ex.schedule.isScheduled
        ? 'Belum Terjadwal'
        : isExamFullyGraded(ex)
          ? 'Sudah Teruji'
          : 'Terjadwal';
      return [
        idx + 1,
        ex.student.name,
        ex.student.nim,
        ex.student.kelas,
        formatExamTypeLabel(ex.examType),
        ex.schedule.isScheduled ? formatIndonesianDate(ex.schedule.date) : 'Belum Dijadwalkan',
        ex.schedule.isScheduled ? ex.schedule.time : '-',
        ex.schedule.isScheduled ? ex.schedule.room : '-',
        pem1?.name ?? 'Belum Di-plot',
        pem2?.name ?? 'Belum Di-plot',
        ketua?.name ?? 'Belum Di-plot',
        p1?.name ?? 'Belum Di-plot',
        p2?.name ?? 'Belum Di-plot',
        pan?.name ?? 'Belum Di-plot',
        statusLabel,
      ];
    });

    const ws = XLSX.utils.aoa_to_sheet([
      [
        'No',
        'Nama Mahasiswa',
        'NIM',
        'Kelas',
        'Jenis Sidang',
        'Tanggal Sidang',
        'Jam',
        'Ruangan',
        'Pembimbing 1',
        'Pembimbing 2',
        'Ketua Penguji',
        'Penguji 1',
        'Penguji 2',
        'Panitera',
        'Status',
      ],
      ...rows,
    ]);
    ws['!cols'] = [
      { wch: 5 },
      { wch: 28 },
      { wch: 18 },
      { wch: 16 },
      { wch: 16 },
      { wch: 24 },
      { wch: 18 },
      { wch: 22 },
      { wch: 28 },
      { wch: 28 },
      { wch: 28 },
      { wch: 28 },
      { wch: 28 },
      { wch: 26 },
      { wch: 16 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, 'Hasil Plotting Jadwal');
    const filename = `Hasil_Plotting_Jadwal_E-XPOSE_${todayIso}.xlsx`;
    XLSX.writeFile(wb, filename);
    showToast(
      'Hasil Plotting Excel Diunduh',
      `File ${filename} berisi daftar lengkap hasil plotting jadwal ujian telah diunduh.`
    );
  };

  const handleDownloadPdf = async () => {
    if (!sheetRef.current || isDownloadingPdf) return;
    if (filteredList.length === 0) {
      showToast(
        'Belum Ada Data Plotting',
        'Tidak ada peserta yang sesuai dengan filter untuk diunduh.',
        'warning'
      );
      return;
    }
    setIsDownloadingPdf(true);
    try {
      await downloadElementAsPdf(
        sheetRef.current,
        `Hasil_Plotting_Jadwal_E-XPOSE_${todayIso}.pdf`,
        { multiPage: true, orientation: 'landscape' }
      );
      showToast(
        'PDF Hasil Plotting Jadwal Diunduh',
        'Dokumen Hasil Plotting Jadwal resmi berformat PDF A4 Landscape multi-halaman berhasil diunduh.'
      );
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'Kendala teknis penyusunan PDF.';
      showToast('Gagal Mengunduh PDF', detail, 'warning');
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/75 overflow-y-auto p-3 sm:p-6 flex justify-center items-start"
      role="dialog"
      aria-modal="true"
      aria-label="Hasil Plotting Jadwal Sidang Ujian"
    >
      <div className="bg-slate-100 rounded-xl max-w-6xl w-full shadow-2xl border border-slate-300 overflow-hidden my-4">
        <div className="no-print bg-[#0F172A] text-white px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold">
              Hasil Plotting Jadwal Sidang Ujian (A4 Landscape)
            </h3>
            <p className="text-sm text-slate-300">
              Dokumen daftar jadwal ujian, pembimbing, dewan penguji, dan panitera bertugas berhuruf besar (A4 Landscape multi-halaman)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadExcel}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>Unduh Excel</span>
            </button>
            <button
              type="button"
              disabled={isDownloadingPdf || filteredList.length === 0}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] rounded-lg bg-[#0284C7] hover:bg-[#0369A1] disabled:bg-slate-600 text-white text-sm font-bold cursor-pointer disabled:cursor-not-allowed"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>{isDownloadingPdf ? 'Menyiapkan PDF...' : 'Unduh PDF'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[44px] rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-sm font-bold cursor-pointer"
            >
              <X className="w-4 h-4 shrink-0" />
              <span>Tutup</span>
            </button>
          </div>
        </div>

        <div className="no-print bg-white border-b border-slate-300 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-[#0F172A]">Tampilkan Peserta:</span>
            <button
              type="button"
              onClick={() => setStatusFilter('scheduled')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                statusFilter === 'scheduled'
                  ? 'bg-[#0284C7] border-[#0369A1] text-white'
                  : 'bg-[#F8FAFC] border-slate-300 text-[#0F172A]'
              }`}
            >
              Sudah Terjadwal ({exams.filter((e) => e.schedule.isScheduled).length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                statusFilter === 'all'
                  ? 'bg-[#0284C7] border-[#0369A1] text-white'
                  : 'bg-[#F8FAFC] border-slate-300 text-[#0F172A]'
              }`}
            >
              Semua Peserta ({exams.length})
            </button>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="plotting-modal-kelas" className="text-xs font-bold text-[#0F172A]">
              Kelas:
            </label>
            <select
              id="plotting-modal-kelas"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="min-h-[36px] px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-[#0F172A]"
            >
              <option value="semua">Semua Kelas</option>
              {availableClasses.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="p-4 sm:p-6 overflow-x-auto flex justify-center">
          <div
            ref={sheetRef}
            id="printable-document-sheet"
            className="bg-white text-[#0F172A] w-[1123px] min-w-[960px] max-w-[1123px] p-8 border border-slate-300 shadow-sm"
          >
            <AdminKopSurat landscape />

            <div className="a4-doc-body space-y-4 text-[14.5px] text-[#0F172A]">
              <div className="text-center">
                <h2 className="text-xl font-extrabold underline text-[#0F172A]">
                  DAFTAR HASIL PLOTTING JADWAL SIDANG TUGAS AKHIR
                </h2>
                <p className="text-sm font-semibold text-[#0F172A] mt-1">
                  {SPECIAL_PRODI} · {classFilter === 'semua' ? 'Semua Kelas' : `Kelas ${classFilter}`} ·{' '}
                  {statusFilter === 'scheduled' ? 'Peserta Sudah Terjadwal' : 'Semua Peserta'} ·{' '}
                  {filteredList.length} Peserta
                </p>
              </div>

              {filteredList.length === 0 ? (
                <div className="p-6 border border-slate-300 rounded bg-slate-50 text-center text-base text-[#0F172A]">
                  Belum ada jadwal plotting peserta yang sesuai filter.
                </div>
              ) : (
                <table className="w-full border border-slate-400 text-[13px] text-[#0F172A]">
                  <thead>
                    <tr className="bg-slate-100 border-b-2 border-slate-400 text-left">
                      <th className="py-2.5 px-2.5 w-12 text-center font-extrabold">No</th>
                      <th className="py-2.5 px-3 w-[18%] font-extrabold">Jadwal &amp; Ruang</th>
                      <th className="py-2.5 px-3 w-[21%] font-extrabold">Peserta / NIM / Kelas</th>
                      <th className="py-2.5 px-3 w-[13%] font-extrabold">Sidang</th>
                      <th className="py-2.5 px-3 w-[32%] font-extrabold">
                        Pembimbing &amp; Dewan Penguji
                      </th>
                      <th className="py-2.5 px-3 w-[16%] font-extrabold">Panitera &amp; Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredList.map((ex, idx) => {
                      const ketua = findLecturer(lecturers, ex.ketuaPengujiId);
                      const p1 = findLecturer(lecturers, ex.penguji1Id);
                      const p2 = findLecturer(lecturers, ex.penguji2Id);
                      const pem1 = findLecturer(lecturers, ex.pembimbing1Id);
                      const pem2 = findLecturer(lecturers, ex.pembimbing2Id);
                      const pan = paniteras.find((p) => p.id === ex.schedule.paniteraId);
                      const statusText = !ex.schedule.isScheduled
                        ? 'Belum Terjadwal'
                        : isExamFullyGraded(ex)
                          ? 'Sudah Teruji'
                          : 'Terjadwal';

                      return (
                        <tr
                          key={ex.id}
                          className="border-b border-slate-300 align-top break-inside-avoid"
                        >
                          <td className="py-2.5 px-2.5 text-center font-mono-tabular font-bold text-sm">
                            {idx + 1}.
                          </td>
                          <td className="py-2.5 px-3 leading-relaxed">
                            {ex.schedule.isScheduled ? (
                              <>
                                <div className="font-bold text-[#0F172A]">
                                  {formatIndonesianDate(ex.schedule.date)}
                                </div>
                                <div className="font-mono-tabular font-semibold text-[#0F172A]">
                                  {ex.schedule.time}
                                </div>
                                <div className="font-medium text-[#0F172A]">
                                  {ex.schedule.room}
                                </div>
                              </>
                            ) : (
                              <span className="italic font-medium text-slate-700">
                                Belum Dijadwalkan
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 leading-relaxed">
                            <div className="font-bold text-[#0F172A]">{ex.student.name}</div>
                            <div className="font-mono-tabular text-[#0F172A]">
                              NIM. {ex.student.nim}
                            </div>
                            <div className="font-medium text-[#0F172A]">
                              Kelas {ex.student.kelas}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-bold text-[#0369A1] leading-relaxed">
                            {formatExamTypeLabel(ex.examType)}
                          </td>
                          <td className="py-2.5 px-3 space-y-1 leading-relaxed">
                            <div>
                              <strong>Ketua:</strong> {ketua?.name ?? 'Belum Di-plot'}
                            </div>
                            <div>
                              <strong>Penguji 1:</strong> {p1?.name ?? 'Belum Di-plot'}
                            </div>
                            <div>
                              <strong>Penguji 2:</strong> {p2?.name ?? 'Belum Di-plot'}
                            </div>
                            <div>
                              <strong>Pembimbing:</strong> {pem1?.name ?? '-'} / {pem2?.name ?? '-'}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 leading-relaxed">
                            <div className="font-bold text-[#0F172A]">
                              {pan?.name ?? 'Belum Di-plot'}
                            </div>
                            <div className="text-xs font-extrabold text-[#0369A1] mt-1">
                              {statusText}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}

              <div className="a4-keep-together pt-4 flex justify-end">
                <div className="a4-sig-card w-96 text-center space-y-1 text-[14.5px]">
                  <div>Semarang, {formatIndonesianDate(todayIso)}</div>
                  <div className="font-bold leading-snug">
                    Mengetahui,
                    <br />
                    Ketua Program Studi Teknologi Radiologi Pencitraan
                  </div>
                  <div className="a4-sig-spacer h-16 flex items-center justify-center my-2">
                    {kaprodiSigUrl ? (
                      <img
                        src={kaprodiSigUrl}
                        alt={`TTD Kaprodi ${kaprodiConfig.name}`}
                        className="a4-sig-img max-h-14 mx-auto object-contain"
                      />
                    ) : (
                      <div className="a4-sig-spacer h-14" aria-hidden="true" />
                    )}
                  </div>
                  <div className="font-bold underline">{kaprodiConfig.name || '................................'}</div>
                  <div className="font-mono-tabular text-sm font-semibold">
                    NIP. {kaprodiConfig.nip || '-'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
