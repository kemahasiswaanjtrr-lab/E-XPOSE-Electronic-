import { useEffect, useRef, useState } from 'react';
import { Download, X } from 'lucide-react';
import {
  GRADE_CONVERSION_REGULER,
  GRADE_CONVERSION_RPL,
  GUIDANCE_RUBRIC_ITEMS,
  INSTITUTION_LOGO_PATH,
  OFFICIAL_JURUSAN,
  SKRIPSI_RUBRIC_LABELS,
  SPECIAL_PRODI,
  SYSTEM_TITLE,
} from '../data/initialData';
import { useExam } from '../context/ExamContext';
import { ExaminerSlot, SupervisorSlot } from '../types/exam';
import {
  buildDynamicExamAgenda,
  computeExaminerAverage,
  computeGuidanceAverage,
  computeGuidanceCriteriaScore,
  computeSkripsiFinalScore,
  computeSkripsiRubricBreakdown,
  computeWeightedExaminer,
  computeWeightedGuidance,
  convertScoreToGrade,
  detectGradeScaleType,
  downloadElementAsPdf,
  findLecturer,
  formatExamTypeLabel,
  formatIndonesianDate,
  formatIndonesianDateParts,
  resolveExaminerRubric,
  resolveGuidanceCriteria,
} from '../utils/pdfUtils';

function dayNumberToIndonesianWords(dayStr: string): string {
  const n = Number(dayStr);
  if (!Number.isFinite(n) || n < 1 || n > 31) return '............';
  const units = [
    '',
    'satu',
    'dua',
    'tiga',
    'empat',
    'lima',
    'enam',
    'tujuh',
    'delapan',
    'sembilan',
    'sepuluh',
    'sebelas',
  ];
  if (n < 12) return units[n];
  if (n < 20) return `${units[n - 10]} belas`;
  if (n === 20) return 'dua puluh';
  if (n < 30) return `dua puluh ${units[n - 20]}`;
  if (n === 30) return 'tiga puluh';
  return 'tiga puluh satu';
}

function QrVerificationCode({ seed }: { seed: string }) {
  const size = 21;
  const cells: boolean[][] = [];
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const isFinderZone = (r: number, c: number) =>
    (r < 7 && c < 7) || (r < 7 && c >= size - 7) || (r >= size - 7 && c < 7);

  const isFinderFilled = (r: number, c: number) => {
    const lr = r >= size - 7 ? r - (size - 7) : r;
    const lc = c >= size - 7 ? c - (size - 7) : c;
    if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
    if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true;
    return false;
  };

  for (let r = 0; r < size; r++) {
    const row: boolean[] = [];
    for (let c = 0; c < size; c++) {
      if (isFinderZone(r, c)) {
        row.push(isFinderFilled(r, c));
      } else {
        hash = Math.imul(hash ^ (r * 31 + c * 17), 16777619);
        row.push((hash >>> 24) % 2 === 0);
      }
    }
    cells.push(row);
  }

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="a4-qr-code w-24 h-24 border border-slate-300 p-1 bg-white"
      aria-label="QR Code Pengesahan Digital"
    >
      {cells.map((row, r) =>
        row.map((filled, c) =>
          filled ? <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#0F172A" /> : null
        )
      )}
    </svg>
  );
}

function KopSuratResmi() {
  return (
    <div className="a4-kop border-b-4 border-double border-[#0F172A] pb-4 mb-6 flex items-center gap-4">
      <div className="a4-kop-logo w-20 h-20 shrink-0 flex items-center justify-center bg-white">
        <img
          src={INSTITUTION_LOGO_PATH}
          alt="Logo Kemenkes Poltekkes Semarang"
          className="w-full h-full object-contain"
        />
      </div>
      <div className="flex-1 text-center">
        <div className="text-xs font-bold tracking-wide text-[#0F172A]">
          KEMENTERIAN KESEHATAN REPUBLIK INDONESIA
        </div>
        <div className="text-xs font-bold text-[#0F172A]">
          DIREKTORAT JENDERAL SUMBER DAYA MANUSIA KESEHATAN
        </div>
        <div className="text-base sm:text-lg font-extrabold text-[#0F172A] leading-tight mt-0.5">
          POLITEKNIK KESEHATAN KEMENKES SEMARANG
        </div>
        <div className="text-sm sm:text-base font-bold text-[#0284C7]">
          JURUSAN {OFFICIAL_JURUSAN.toUpperCase()}
        </div>
        <div className="text-xs font-bold text-[#0F172A]">{SPECIAL_PRODI}</div>
        <div className="text-xs text-slate-700 mt-0.5">
          Jl. Tirto Agung, Pedalangan, Banyumanik, Semarang 50268 · Telp. (024) 7460274
        </div>
      </div>
    </div>
  );
}

export function DocumentPreviewModal() {
  const {
    previewDoc,
    closeDocumentPreview,
    exams,
    lecturers,
    paniteras,
    activePanitera,
    userSignatures,
    examTimers,
    showToast,
  } = useExam();
  const [photoError, setPhotoError] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [selectedExaminerFilter, setSelectedExaminerFilter] = useState<'all' | ExaminerSlot>('all');
  const [selectedSupervisorFilter, setSelectedSupervisorFilter] = useState<'all' | SupervisorSlot>(
    'all'
  );

  const exam = previewDoc ? exams.find((e) => e.id === previewDoc.examId) : undefined;

  useEffect(() => {
    setPhotoError(false);
    setSelectedExaminerFilter('all');
    setSelectedSupervisorFilter('all');
  }, [exam?.student.photoUrl, previewDoc?.type]);

  if (!previewDoc || !exam) return null;

  const isProposal = exam.examType === 'Proposal';
  const isBeritaAcara = previewDoc.type === 'berita_acara';
  const examTypeLabel = formatExamTypeLabel(exam.examType);
  const dateParts = formatIndonesianDateParts(exam.schedule.date);
  const dynamicAgenda = buildDynamicExamAgenda(examTimers[exam.id]);

  const p1 = findLecturer(lecturers, exam.pembimbing1Id);
  const p2 = findLecturer(lecturers, exam.pembimbing2Id);
  const ketua = findLecturer(lecturers, exam.ketuaPengujiId);
  const penguji1 = findLecturer(lecturers, exam.penguji1Id);
  const penguji2 = findLecturer(lecturers, exam.penguji2Id);

  const guidanceAvg = computeGuidanceAverage(exam);
  const guidanceWeighted40 = computeWeightedGuidance(guidanceAvg);
  const examinerAvg = computeExaminerAverage(exam);
  const examinerWeighted60 = computeWeightedExaminer(examinerAvg);
  const finalScore = computeSkripsiFinalScore(exam);
  const finalGrade = convertScoreToGrade(finalScore, exam.student.kelas);

  const ketuaEval = isProposal
    ? exam.examinerEvaluations.ketuaPenguji.proposal
    : exam.examinerEvaluations.ketuaPenguji.skripsi;

  const examinerSlots: { slot: ExaminerSlot; label: string; lecturer: typeof ketua }[] = [
    { slot: 'ketuaPenguji', label: 'Ketua Penguji', lecturer: ketua },
    { slot: 'penguji1', label: 'Penguji 1', lecturer: penguji1 },
    { slot: 'penguji2', label: 'Penguji 2', lecturer: penguji2 },
  ];

  const assignedPanitera =
    (exam.schedule.paniteraId
      ? paniteras.find((p) => p.id === exam.schedule.paniteraId)
      : undefined) ?? activePanitera;

  const kartuSigners = [
    {
      key: 'ketua',
      roleLabel: 'Ketua Penguji',
      name: ketua?.name ?? 'Belum Di-plot',
      nip: ketua?.nip ?? '',
      signatureDataUrl: ketua?.nip
        ? (userSignatures[ketua.nip]?.signatureDataUrl ?? null)
        : null,
    },
    {
      key: 'penguji1',
      roleLabel: 'Penguji 1',
      name: penguji1?.name ?? 'Belum Di-plot',
      nip: penguji1?.nip ?? '',
      signatureDataUrl: penguji1?.nip
        ? (userSignatures[penguji1.nip]?.signatureDataUrl ?? null)
        : null,
    },
    {
      key: 'penguji2',
      roleLabel: 'Penguji 2',
      name: penguji2?.name ?? 'Belum Di-plot',
      nip: penguji2?.nip ?? '',
      signatureDataUrl: penguji2?.nip
        ? (userSignatures[penguji2.nip]?.signatureDataUrl ?? null)
        : null,
    },
  ];

  const displayedExaminerSlots =
    selectedExaminerFilter === 'all'
      ? examinerSlots
      : examinerSlots.filter((s) => s.slot === selectedExaminerFilter);

  const supervisorSlots: { slot: SupervisorSlot; label: string; lecturer: typeof p1 }[] = [
    { slot: 'pembimbing1', label: 'Pembimbing 1', lecturer: p1 },
    { slot: 'pembimbing2', label: 'Pembimbing 2', lecturer: p2 },
  ];

  const displayedSupervisorSlots =
    selectedSupervisorFilter === 'all'
      ? supervisorSlots
      : supervisorSlots.filter((s) => s.slot === selectedSupervisorFilter);

  const getDocBaseName = () => {
    switch (previewDoc.type) {
      case 'undangan':
        return 'Surat_Undangan_Menguji';
      case 'kartu':
        return 'Kartu_Peserta_Sidang';
      case 'berita_acara':
        return isProposal
          ? 'Berita_Acara_Seminar_Proposal'
          : 'Berita_Acara_Ujian_Skripsi';
      case 'form_penilaian':
        return 'Form_Penilaian_Ujian_Skripsi';
      case 'form_bimbingan':
        return 'Form_Penilaian_Proses_Bimbingan';
      case 'lembar_revisi':
        return 'Lembar_Revisi_dan_Matriks_Perbaikan';
      case 'integrasi_nilai':
        return 'Form_Penilaian_Tugas_Akhir';
      case 'agenda_konversi':
        return 'Agenda_Ujian_dan_Konversi_Nilai';
    }
  };

  const handleDownloadPdf = async () => {
    if (
      previewDoc.type === 'berita_acara' &&
      !exam.schedule.beritaAcaraNumber?.trim()
    ) {
      showToast(
        'Nomor Berita Acara Wajib Diisi oleh Panitera',
        'Nomor Berita Acara wajib diisi pada akun Panitera terlebih dahulu sebelum mengunduh PDF resmi.',
        'warning'
      );
      return;
    }

    if (!sheetRef.current || isDownloadingPdf) return;
    const docLabel = getDocBaseName();
    const filename = `${docLabel}_${exam.student.nim}.pdf`;

    setIsDownloadingPdf(true);
    try {
      await downloadElementAsPdf(sheetRef.current, filename);
      showToast(
        'File PDF Resmi Diunduh',
        `Dokumen ${filename} telah diunduh sesuai tampilan pratinjau sistem.`
      );
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'Terjadi kendala saat menyusun file PDF.';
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
      aria-label="Pratinjau Dokumen Resmi"
    >
      <div className="bg-slate-100 rounded-xl max-w-4xl w-full shadow-2xl border border-slate-300 overflow-hidden my-4">
        {/* Toolbar Modal (No Print) */}
        <div className="no-print bg-[#0F172A] text-white px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold">
              {previewDoc.type === 'undangan' && 'Pratinjau Surat Undangan Menguji'}
              {previewDoc.type === 'kartu' && 'Pratinjau Kartu Peserta Sidang'}
              {previewDoc.type === 'berita_acara' &&
                (isProposal
                  ? 'Pratinjau Berita Acara Seminar Proposal'
                  : 'Pratinjau Berita Acara Ujian Skripsi')}
              {previewDoc.type === 'form_penilaian' && 'Pratinjau Form Penilaian Ujian Skripsi'}
              {previewDoc.type === 'form_bimbingan' && 'Pratinjau Form Penilaian Proses Bimbingan'}
              {previewDoc.type === 'lembar_revisi' &&
                'Pratinjau Lembar Revisi & Matriks Perbaikan'}
              {previewDoc.type === 'integrasi_nilai' &&
                'Pratinjau Form Penilaian Tugas Akhir'}
              {previewDoc.type === 'agenda_konversi' &&
                'Pratinjau Agenda Ujian & Konversi Nilai'}
            </h3>
            <p className="text-sm text-slate-300">
              {exam.student.name} · NIM {exam.student.nim} · Kelas {exam.student.kelas}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isDownloadingPdf}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:bg-emerald-900/70 text-white text-sm font-bold transition-colors cursor-pointer disabled:cursor-wait"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>{isDownloadingPdf ? 'Menyiapkan PDF...' : 'Unduh PDF'}</span>
            </button>

            <button
              type="button"
              onClick={closeDocumentPreview}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[44px] rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-sm font-bold transition-colors cursor-pointer"
            >
              <X className="w-4 h-4 shrink-0" />
              <span>Tutup</span>
            </button>
          </div>
        </div>

        {/* Filter Penguji Khusus Form Penilaian */}
        {previewDoc.type === 'form_penilaian' && (
          <div className="no-print bg-white border-b border-slate-300 px-5 py-3 flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-[#0F172A] mr-2">Tampilkan Penguji:</span>
            {(
              [
                { id: 'all', label: 'Semua 3 Penguji (1 Hal. A4 / Penguji)' },
                { id: 'ketuaPenguji', label: 'Ketua Penguji' },
                { id: 'penguji1', label: 'Penguji 1' },
                { id: 'penguji2', label: 'Penguji 2' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSelectedExaminerFilter(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-sm font-bold border cursor-pointer transition-colors ${
                  selectedExaminerFilter === opt.id
                    ? 'bg-[#0284C7] text-white border-[#0369A1]'
                    : 'bg-[#F8FAFC] text-[#0F172A] border-slate-300 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        {/* Filter Pembimbing Khusus Form Penilaian Proses Bimbingan */}
        {previewDoc.type === 'form_bimbingan' && (
          <div className="no-print bg-white border-b border-slate-300 px-5 py-3 flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-[#0F172A] mr-2">Tampilkan Pembimbing:</span>
            {(
              [
                { id: 'all', label: 'Semua (Pembimbing 1 & 2)' },
                { id: 'pembimbing1', label: 'Pembimbing 1' },
                { id: 'pembimbing2', label: 'Pembimbing 2' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSelectedSupervisorFilter(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-sm font-bold border cursor-pointer transition-colors ${
                  selectedSupervisorFilter === opt.id
                    ? 'bg-[#0284C7] text-white border-[#0369A1]'
                    : 'bg-[#F8FAFC] text-[#0F172A] border-slate-300 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        {/* Lembar Dokumen Resmi */}
        <div className="p-4 sm:p-8 flex justify-center">
          <div
            ref={sheetRef}
            id="printable-document-sheet"
            className={`bg-white text-[#0F172A] w-full max-w-[794px] p-6 sm:p-10 border border-slate-300 shadow-sm ${
              isBeritaAcara ? 'a4-berita-acara' : ''
            }`}
          >
            <KopSuratResmi />

            {/* 1. SURAT UNDANGAN MENGUJI */}
            {previewDoc.type === 'undangan' && (
              <div className="a4-doc-body space-y-5 text-base leading-relaxed">
                <div className="flex flex-col sm:flex-row sm:justify-between gap-2 text-sm">
                  <div>
                    <div>
                      Hal : <strong>Undangan Menguji {examTypeLabel} Skripsi</strong>
                    </div>
                  </div>
                  <div className="sm:text-right">
                    Semarang, {formatIndonesianDate(exam.schedule.date)}
                  </div>
                </div>

                <div>
                  <p>Yth. Bapak/Ibu Tim Pembimbing &amp; Dewan Penguji</p>
                  <p>Jurusan {OFFICIAL_JURUSAN}</p>
                  <p>Poltekkes Kemenkes Semarang</p>
                </div>

                <p>
                  Dengan hormat, mengharap kehadiran Bapak/Ibu selaku Tim Pembimbing dan Dewan Penguji pada pelaksanaan <strong>{examTypeLabel}</strong> mahasiswa berikut:
                </p>

                <table className="w-full border border-slate-300 text-sm sm:text-base">
                  <tbody>
                    <tr className="border-b border-slate-300">
                      <td className="py-2 px-3 bg-slate-50 font-bold w-44">Nama / NIM</td>
                      <td className="py-2 px-3">
                        <strong>{exam.student.name}</strong> (
                        <span className="font-mono-tabular">{exam.student.nim}</span>)
                      </td>
                    </tr>
                    <tr className="border-b border-slate-300">
                      <td className="py-2 px-3 bg-slate-50 font-bold">Program Studi</td>
                      <td className="py-2 px-3">{SPECIAL_PRODI}</td>
                    </tr>
                    <tr className="border-b border-slate-300">
                      <td className="py-2 px-3 bg-slate-50 font-bold">Kelas / Semester / TA</td>
                      <td className="py-2 px-3">
                        Kelas {exam.student.kelas} · {exam.student.semester} · TA{' '}
                        {exam.student.academicYear}
                      </td>
                    </tr>
                    <tr className="border-b border-slate-300">
                      <td className="py-2 px-3 bg-slate-50 font-bold">Judul Skripsi</td>
                      <td className="py-2 px-3 font-semibold">{exam.student.thesisTitle}</td>
                    </tr>
                    <tr className="border-b border-slate-300">
                      <td className="py-2 px-3 bg-slate-50 font-bold">Hari / Tanggal</td>
                      <td className="py-2 px-3 font-bold">
                        {formatIndonesianDate(exam.schedule.date)}
                      </td>
                    </tr>
                    <tr className="border-b border-slate-300">
                      <td className="py-2 px-3 bg-slate-50 font-bold">Waktu</td>
                      <td className="py-2 px-3 font-mono-tabular font-bold">{exam.schedule.time}</td>
                    </tr>
                    <tr className="border-b border-slate-300">
                      <td className="py-2 px-3 bg-slate-50 font-bold">Ruangan</td>
                      <td className="py-2 px-3 font-bold">{exam.schedule.room}</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 bg-slate-50 font-bold">Tautan Zoom</td>
                      <td className="py-2 px-3 break-all">
                        {exam.schedule.zoomLink || 'Pelaksanaan Luring Penuh di Kampus'}
                      </td>
                    </tr>
                  </tbody>
                </table>

                <div className="space-y-4">
                  <div>
                    <p className="font-bold mb-1.5 text-sm">A. Tim Dosen Pembimbing:</p>
                    <table className="w-full border border-slate-300 text-sm">
                      <thead>
                        <tr className="bg-slate-100 border-b border-slate-300 text-left">
                          <th className="py-2 px-3 w-40">Peran</th>
                          <th className="py-2 px-3">Nama Dosen</th>
                          <th className="py-2 px-3 w-48">NIP</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="border-b border-slate-200">
                          <td className="py-2 px-3 font-semibold">Pembimbing 1</td>
                          <td className="py-2 px-3">{p1?.name ?? '-'}</td>
                          <td className="py-2 px-3 font-mono-tabular">{p1?.nip ?? '-'}</td>
                        </tr>
                        <tr>
                          <td className="py-2 px-3 font-semibold">Pembimbing 2</td>
                          <td className="py-2 px-3">{p2?.name ?? '-'}</td>
                          <td className="py-2 px-3 font-mono-tabular">{p2?.nip ?? '-'}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <div>
                    <p className="font-bold mb-1.5 text-sm">B. Tim Dewan Penguji:</p>
                    <table className="w-full border border-slate-300 text-sm">
                      <thead>
                        <tr className="bg-slate-100 border-b border-slate-300 text-left">
                          <th className="py-2 px-3 w-40">Peran</th>
                          <th className="py-2 px-3">Nama Dosen</th>
                          <th className="py-2 px-3 w-48">NIP</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="border-b border-slate-200">
                          <td className="py-2 px-3 font-semibold">Ketua Penguji</td>
                          <td className="py-2 px-3">{ketua?.name ?? '-'}</td>
                          <td className="py-2 px-3 font-mono-tabular">{ketua?.nip ?? '-'}</td>
                        </tr>
                        <tr className="border-b border-slate-200">
                          <td className="py-2 px-3 font-semibold">Penguji 1</td>
                          <td className="py-2 px-3">{penguji1?.name ?? '-'}</td>
                          <td className="py-2 px-3 font-mono-tabular">{penguji1?.nip ?? '-'}</td>
                        </tr>
                        <tr>
                          <td className="py-2 px-3 font-semibold">Penguji 2</td>
                          <td className="py-2 px-3">{penguji2?.name ?? '-'}</td>
                          <td className="py-2 px-3 font-mono-tabular">{penguji2?.nip ?? '-'}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="a4-keep-together pt-4 flex justify-between items-end">
                  <div className="flex items-center gap-3">
                    <QrVerificationCode seed={`UNDANGAN-${exam.id}-${exam.schedule.date}`} />
                    <div className="text-xs text-slate-600 max-w-[180px]">
                      Surat undangan diterbitkan secara resmi melalui {SYSTEM_TITLE}.
                    </div>
                  </div>
                  <div className="text-sm text-center">
                    <p>Panitera Akademik JTRR</p>
                    <div className="a4-sig-spacer h-14 flex items-center justify-center italic text-slate-500 text-xs">
                      (Tertanda Secara Elektronik)
                    </div>
                    <p className="font-bold underline">{assignedPanitera?.name ?? 'Belum Di-plot'}</p>
                    <p className="font-mono-tabular text-xs">NIP. {assignedPanitera?.nip ?? '-'}</p>
                  </div>
                </div>
              </div>
            )}

            {/* 2. KARTU PESERTA SIDANG */}
            {previewDoc.type === 'kartu' && (
              <div className="a4-doc-body space-y-6 text-base">
                <div className="text-center">
                  <h2 className="text-xl font-extrabold underline">
                    KARTU PESERTA {examTypeLabel.toUpperCase()} SKRIPSI
                  </h2>
                  <p className="text-sm text-slate-700 mt-1">
                    Tahun Akademik {exam.student.academicYear} · {SPECIAL_PRODI}
                  </p>
                </div>

                <div className="a4-box a4-keep-together flex flex-col sm:flex-row gap-6 border border-slate-300 rounded-lg p-5 bg-[#F8FAFC]">
                  <div className="a4-student-photo w-32 h-40 border-2 border-slate-400 rounded bg-white overflow-hidden shrink-0 flex items-center justify-center mx-auto sm:mx-0">
                    {!photoError ? (
                      <img
                        src={exam.student.photoUrl}
                        alt={`Foto ${exam.student.name}`}
                        referrerPolicy="no-referrer"
                        onError={() => setPhotoError(true)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-2xl font-bold text-[#0F172A]">
                        {exam.student.name.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                  </div>

                  <div className="flex-1 space-y-2 text-sm sm:text-base">
                    <div className="grid grid-cols-3 gap-2">
                      <span className="font-bold">Nama Peserta</span>
                      <span className="col-span-2 font-bold">: {exam.student.name}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <span className="font-bold">NIM</span>
                      <span className="col-span-2 font-mono-tabular font-bold">
                        : {exam.student.nim}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <span className="font-bold">Program Studi</span>
                      <span className="col-span-2">: {SPECIAL_PRODI}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <span className="font-bold">Kelas / Semester</span>
                      <span className="col-span-2">
                        : Kelas {exam.student.kelas} · {exam.student.semester}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <span className="font-bold">Judul Skripsi</span>
                      <span className="col-span-2">: {exam.student.thesisTitle}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <span className="font-bold">Berkas Naskah</span>
                      <span className="col-span-2 font-bold text-emerald-800">
                        : Terverifikasi ({exam.manuscript.fileName || 'Belum diunggah'})
                      </span>
                    </div>
                  </div>
                </div>

                <table className="w-full border border-slate-300 text-sm sm:text-base">
                  <tbody>
                    <tr className="border-b border-slate-300">
                      <td className="py-2.5 px-3 bg-slate-50 font-bold w-48">Hari / Tanggal Sidang</td>
                      <td className="py-2.5 px-3 font-bold">
                        {formatIndonesianDate(exam.schedule.date)}
                      </td>
                    </tr>
                    <tr className="border-b border-slate-300">
                      <td className="py-2.5 px-3 bg-slate-50 font-bold">Waktu &amp; Ruangan</td>
                      <td className="py-2.5 px-3">
                        <span className="font-mono-tabular font-bold">{exam.schedule.time}</span> ·{' '}
                        {exam.schedule.room}
                      </td>
                    </tr>
                    <tr className="border-b border-slate-300">
                      <td className="py-2.5 px-3 bg-slate-50 font-bold">Tim Pembimbing</td>
                      <td className="py-2.5 px-3">
                        <strong>Pembimbing 1:</strong> {p1?.name ?? 'Belum Di-plot'} <br />
                        <strong>Pembimbing 2:</strong> {p2?.name ?? 'Belum Di-plot'}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 px-3 bg-slate-50 font-bold">Dewan Penguji</td>
                      <td className="py-2.5 px-3">
                        <strong>Ketua Penguji:</strong> {ketua?.name ?? 'Belum Di-plot'} <br />
                        <strong>Penguji 1:</strong> {penguji1?.name ?? 'Belum Di-plot'} <br />
                        <strong>Penguji 2:</strong> {penguji2?.name ?? 'Belum Di-plot'}
                      </td>
                    </tr>
                  </tbody>
                </table>

                <div className="a4-keep-together space-y-4 pt-3 break-inside-avoid">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {kartuSigners.map((signer) => (
                      <div
                        key={signer.key}
                        className="a4-sig-card border border-slate-300 rounded-lg p-3.5 bg-white flex flex-col justify-between text-center min-h-[152px]"
                      >
                        <div className="text-xs font-bold text-[#0F172A] tracking-wide">
                          {signer.roleLabel}
                        </div>

                        <div className="a4-sig-spacer h-16 my-2 flex items-center justify-center">
                          {signer.signatureDataUrl ? (
                            <img
                              src={signer.signatureDataUrl}
                              alt={`TTD ${signer.roleLabel} ${signer.name}`}
                              className="a4-sig-img max-h-14 max-w-full object-contain mx-auto"
                            />
                          ) : (
                            <div className="a4-sig-spacer h-14" aria-hidden="true" />
                          )}
                        </div>

                        <div className="border-t border-slate-400 pt-1.5">
                          <div className="text-xs font-bold text-[#0F172A] leading-snug">
                            {signer.name}
                          </div>
                          {signer.nip && (
                            <div className="text-[11px] font-mono-tabular text-slate-600 mt-0.5">
                              NIP. {signer.nip}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2.5 border-t border-slate-200">
                    <div className="flex items-center gap-3 min-w-0">
                      <QrVerificationCode seed={`KARTU-${exam.id}-${exam.student.nim}`} />
                      <div className="text-xs text-slate-600 leading-relaxed">
                        <div className="font-bold text-[#0F172A]">
                          Verifikasi Kartu Peserta {examTypeLabel}
                        </div>
                        <div>
                          Pindai QR untuk verifikasi keabsahan peserta sidang. Tanda tangan/paraf penguji otomatis tampil jika akun penguji terkait telah menyimpan TTD digital.
                        </div>
                      </div>
                    </div>

                    <div className="text-xs sm:text-right text-[#0F172A] shrink-0">
                      <span className="font-semibold text-slate-600">Panitera: </span>
                      <span className="font-bold">
                        {assignedPanitera?.name ?? 'Belum Di-plot'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 3. BERITA ACARA SEMINAR PROPOSAL (SERIF KLASIK 1 HALAMAN A4) */}
            {previewDoc.type === 'berita_acara' && isProposal && (() => {
              const studentSigUrl = userSignatures[exam.student.nim]?.signatureDataUrl ?? null;
              const proposalExaminers = [
                { no: 1, label: 'Ketua Penguji', lecturer: ketua, slot: 'ketuaPenguji' as const },
                { no: 2, label: 'Penguji 1', lecturer: penguji1, slot: 'penguji1' as const },
                { no: 3, label: 'Penguji 2', lecturer: penguji2, slot: 'penguji2' as const },
              ].map((item) => {
                const ev = exam.examinerEvaluations[item.slot].proposal;
                const sig =
                  ev.signatureDataUrl ||
                  (item.lecturer?.nip ? userSignatures[item.lecturer.nip]?.signatureDataUrl ?? null : null);
                return { ...item, sig };
              });
              const ketuaPropSig = proposalExaminers[0].sig;

              return (
                <div className="a4-doc-body text-black">
                  <div className="text-center mb-3.5">
                    <h2 className="ba-title font-bold underline uppercase tracking-wide">
                      BERITA ACARA SEMINAR PROPOSAL
                    </h2>
                    <p className="mt-0.5">
                      Nomor : {exam.schedule.beritaAcaraNumber?.trim() || '.........................'}
                    </p>
                  </div>

                  <p className="text-justify mb-2.5">
                    Berdasarkan Keputusan Rapat Dewan Penguji pada hari{' '}
                    {exam.schedule.date ? dateParts.hari : '......'} tanggal{' '}
                    {exam.schedule.date ? dateParts.tanggal : '.....'} (
                    {exam.schedule.date
                      ? dayNumberToIndonesianWords(dateParts.tanggal)
                      : '............'}
                    ) bulan {exam.schedule.date ? dateParts.bulan : '.....'} tahun{' '}
                    {exam.schedule.date ? dateParts.tahun : '......'} di Semarang, ditetapkan bahwa :
                  </p>

                  <table className="ba-meta-table mb-1">
                    <tbody>
                      <tr>
                        <td className="w-32 align-top">Nama</td>
                        <td className="w-4 text-center align-top">:</td>
                        <td className="font-bold align-top">{exam.student.name}</td>
                      </tr>
                      <tr>
                        <td className="align-top">No Ujian</td>
                        <td className="text-center align-top">:</td>
                        <td className="align-top">
                          {exam.schedule.invitationNumber
                            ? `${exam.schedule.invitationNumber} (NIM. ${exam.student.nim})`
                            : exam.student.nim}
                        </td>
                      </tr>
                      <tr>
                        <td className="align-top">Judul Proposal</td>
                        <td className="text-center align-top">:</td>
                        <td className="align-top" />
                      </tr>
                    </tbody>
                  </table>

                  <div className="border border-black px-3.5 py-2.5 min-h-[54px] flex items-center mb-3">
                    <p className="font-bold text-justify w-full">{exam.student.thesisTitle}</p>
                  </div>

                  <p className="mb-1.5">Dinyatakan :</p>

                  <div className="text-center font-bold text-[15.5px] my-2.5 tracking-wide">
                    {ketuaEval.status === 'Diterima (Dapat Diteruskan)' ? (
                      <>
                        DAPAT / <span className="line-through font-normal">TIDAK DAPAT</span>{' '}
                        DITERUSKAN *)
                      </>
                    ) : ketuaEval.status === 'Ditolak (Tidak Dapat Diteruskan)' ? (
                      <>
                        <span className="line-through font-normal">DAPAT</span> / TIDAK DAPAT
                        DITERUSKAN *)
                      </>
                    ) : (
                      <>DAPAT / TIDAK DAPAT DITERUSKAN *)</>
                    )}
                  </div>

                  <p className="text-justify mb-4">
                    Ke tahap penelitian selanjutnya dalam rangka penyusunan skripsi pada Program
                    Studi Teknologi Radiologi Pencitraan, Program Sarjana Terapan. Selanjutnya
                    peneliti diwajibkan memperbaiki proposal sesuai dengan saran-saran Penguji.
                    Apabila hasil penelitian Penguji menyatakan bahwa proposal skripsi ini dianggap
                    tidak sah, maka keputusan ini dapat ditinjau kembali.
                  </p>

                  <div className="a4-keep-together mb-4">
                    <div className="text-right mb-1">
                      Semarang, {exam.schedule.date ? dateParts.fullDate : '..............'}
                    </div>
                    <div className="grid grid-cols-2 gap-8 text-center">
                      <div>
                        <div>Mahasiswa</div>
                        <div className="ba-sig-spacer h-13 flex items-center justify-center my-1">
                          {studentSigUrl ? (
                            <img
                              src={studentSigUrl}
                              alt={`TTD ${exam.student.name}`}
                              className="ba-sig-img max-h-11 mx-auto object-contain"
                            />
                          ) : null}
                        </div>
                        <div className="font-bold underline">{exam.student.name}</div>
                        <div>NIM. {exam.student.nim}</div>
                      </div>

                      <div>
                        <div>Ketua Penguji</div>
                        <div className="ba-sig-spacer h-13 flex items-center justify-center my-1">
                          {ketuaPropSig ? (
                            <img
                              src={ketuaPropSig}
                              alt={`TTD ${ketua?.name ?? 'Ketua Penguji'}`}
                              className="ba-sig-img max-h-11 mx-auto object-contain"
                            />
                          ) : null}
                        </div>
                        <div className="font-bold underline">
                          {ketua?.name ?? '..............................'}
                        </div>
                        <div>NIP. {ketua?.nip ?? '..............................'}</div>
                      </div>
                    </div>
                  </div>

                  <div className="a4-keep-together">
                    <table className="ba-grid-table">
                      <thead>
                        <tr>
                          <th className="w-12 text-center font-bold">NO</th>
                          <th className="text-center font-bold">PENGUJI</th>
                          <th className="w-52 text-center font-bold">TANDA TANGAN</th>
                        </tr>
                      </thead>
                      <tbody>
                        {proposalExaminers.map((item) => (
                          <tr key={item.slot}>
                            <td className="text-center font-bold">{item.no}.</td>
                            <td>
                              <span className="font-bold">{item.label}</span> :{' '}
                              {item.lecturer?.name ?? '-'}
                            </td>
                            <td className="text-center">
                              {item.sig ? (
                                <img
                                  src={item.sig}
                                  alt={`TTD ${item.label}`}
                                  className="ba-table-sig-img h-9 mx-auto object-contain"
                                />
                              ) : (
                                <div className="h-7" aria-hidden="true" />
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <div className="text-xs mt-1.5 italic">*) Coret yang tidak perlu</div>
                  </div>
                </div>
              );
            })()}

            {/* 3B. BERITA ACARA UJIAN (SKRIPSI / LAPORAN KASUS) [SIDANG HASIL — SERIF KLASIK 1 HALAMAN A4] */}
            {previewDoc.type === 'berita_acara' && !isProposal && (() => {
              const studentSigUrl = userSignatures[exam.student.nim]?.signatureDataUrl ?? null;
              const skripsiExaminers = [
                { no: 1, label: 'Ketua Penguji', lecturer: ketua, slot: 'ketuaPenguji' as const },
                { no: 2, label: 'Penguji I', lecturer: penguji1, slot: 'penguji1' as const },
                { no: 3, label: 'Penguji II', lecturer: penguji2, slot: 'penguji2' as const },
              ].map((item) => {
                const ev = exam.examinerEvaluations[item.slot].skripsi;
                const sig =
                  ev.signatureDataUrl ||
                  (item.lecturer?.nip ? userSignatures[item.lecturer.nip]?.signatureDataUrl ?? null : null);
                return { ...item, sig };
              });
              const ketuaSkripsiSig = skripsiExaminers[0].sig;

              return (
                <div className="a4-doc-body text-black">
                  <div className="text-center mb-3.5">
                    <h2 className="ba-title font-bold uppercase tracking-wide">
                      BERITA ACARA UJIAN
                    </h2>
                    <div className="ba-title font-bold uppercase">(SKRIPSI/ LAPORAN KASUS)</div>
                  </div>

                  <p className="text-justify mb-2.5">
                    Berdasarkan Keputusan Rapat Dewan Penguji pada hari{' '}
                    {exam.schedule.date ? dateParts.hari : '...'}, tanggal{' '}
                    {exam.schedule.date ? dateParts.tanggal : '...'} bulan{' '}
                    {exam.schedule.date ? dateParts.bulan : '...'} tahun{' '}
                    {exam.schedule.date ? dateParts.tahun : '...'} di Semarang, ditetapkan bahwa :
                  </p>

                  <table className="ba-meta-table mb-2">
                    <tbody>
                      <tr>
                        <td className="w-28 align-top">Nama</td>
                        <td className="w-4 text-center align-top">:</td>
                        <td className="font-bold align-top">{exam.student.name}</td>
                      </tr>
                      <tr>
                        <td className="align-top">NIM</td>
                        <td className="text-center align-top">:</td>
                        <td className="align-top">{exam.student.nim}</td>
                      </tr>
                      <tr>
                        <td className="align-top">Prodi</td>
                        <td className="text-center align-top">:</td>
                        <td className="align-top">Program Studi Teknologi Radiologi Pencitraan</td>
                      </tr>
                      <tr>
                        <td className="align-top">Jurusan</td>
                        <td className="text-center align-top">:</td>
                        <td className="align-top">{OFFICIAL_JURUSAN}</td>
                      </tr>
                    </tbody>
                  </table>

                  <p className="mb-1.5">Dengan Judul skripsi/ Laporan Kasus *) :</p>

                  <div className="border border-black px-3.5 py-2.5 min-h-[54px] flex items-center mb-3">
                    <p className="font-bold text-justify w-full">{exam.student.thesisTitle}</p>
                  </div>

                  <div className="text-center font-bold text-[15.5px] my-2.5 tracking-wide">
                    {ketuaEval.status === 'Tidak Lulus' ? 'TIDAK LULUS*)' : 'LULUS*)'}
                  </div>

                  <p className="mb-2">
                    Dalam Ujian skripsi/ Laporan Kasus*) dengan nilai{' '}
                    {finalScore !== null ? (
                      <strong>
                        {finalScore} ({finalGrade.lambang} / {finalGrade.predicate})
                      </strong>
                    ) : (
                      '............ (.............)'
                    )}
                    .
                  </p>

                  <p className="text-justify mb-4">
                    Mahasiswa diwajibkan untuk melakukan perbaikan sesuai saran-saran dari Tim
                    Penguji. Apabila berdasar hasil penelitian dari Tim Penguji, skripsi/ Laporan
                    Kasus *) dianggap tidak sah maka keputusan ini akan ditinjau kembali.
                  </p>

                  <div className="a4-keep-together mb-4">
                    <div className="text-right mb-1">
                      Semarang , {exam.schedule.date ? dateParts.fullDate : '...'}
                    </div>
                    <div className="grid grid-cols-2 gap-8 text-center">
                      <div>
                        <div>Mahasiswa,</div>
                        <div className="ba-sig-spacer h-13 flex items-center justify-center my-1">
                          {studentSigUrl ? (
                            <img
                              src={studentSigUrl}
                              alt={`TTD ${exam.student.name}`}
                              className="ba-sig-img max-h-11 mx-auto object-contain"
                            />
                          ) : null}
                        </div>
                        <div className="font-bold underline">{exam.student.name}</div>
                        <div>NIM. {exam.student.nim}</div>
                      </div>

                      <div>
                        <div>Ketua Penguji,</div>
                        <div className="ba-sig-spacer h-13 flex items-center justify-center my-1">
                          {ketuaSkripsiSig ? (
                            <img
                              src={ketuaSkripsiSig}
                              alt={`TTD ${ketua?.name ?? 'Ketua Penguji'}`}
                              className="ba-sig-img max-h-11 mx-auto object-contain"
                            />
                          ) : null}
                        </div>
                        <div className="font-bold underline">
                          {ketua?.name ?? '..............................'}
                        </div>
                        <div>NIP. {ketua?.nip ?? '..............................'}</div>
                      </div>
                    </div>
                  </div>

                  <div className="a4-keep-together">
                    <div className="font-bold mb-1">TIM PENGUJI :</div>
                    <table className="ba-grid-table">
                      <thead>
                        <tr>
                          <th className="w-11 text-center font-bold">NO</th>
                          <th className="w-36 text-left font-bold">Jabatan</th>
                          <th className="text-left font-bold">Nama</th>
                          <th className="w-44 text-center font-bold">Tanda Tangan</th>
                        </tr>
                      </thead>
                      <tbody>
                        {skripsiExaminers.map((item) => (
                          <tr key={item.slot}>
                            <td className="text-center font-bold">{item.no}.</td>
                            <td>{item.label}</td>
                            <td>
                              <div className="font-bold">{item.lecturer?.name ?? '-'}</div>
                              <div className="text-xs">NIP. {item.lecturer?.nip ?? '-'}</div>
                            </td>
                            <td className="text-center">
                              {item.sig ? (
                                <img
                                  src={item.sig}
                                  alt={`TTD ${item.label}`}
                                  className="ba-table-sig-img h-9 mx-auto object-contain"
                                />
                              ) : (
                                <div className="h-7" aria-hidden="true" />
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <div className="text-xs mt-1.5 italic">*) Coret yang tidak perlu</div>
                  </div>
                </div>
              );
            })()}

            {/* 3B. FORM PENILAIAN PROSES BIMBINGAN (PEMBIMBING 1 & 2) */}
            {previewDoc.type === 'form_bimbingan' && (
              <div className="a4-doc-body space-y-6 text-sm">
                <div className="text-center">
                  <h2 className="text-xl font-extrabold underline">
                    FORM PENILAIAN PROSES BIMBINGAN
                  </h2>
                  <p className="text-xs text-slate-700 mt-1">
                    {SPECIAL_PRODI} · Jurusan {OFFICIAL_JURUSAN}
                  </p>
                </div>

                <table className="w-full border border-slate-300 text-sm">
                  <tbody>
                    <tr className="border-b border-slate-300">
                      <td className="py-2 px-3 bg-slate-50 font-bold w-40">Nama</td>
                      <td className="py-2 px-3 font-bold">{exam.student.name}</td>
                    </tr>
                    <tr className="border-b border-slate-300">
                      <td className="py-2 px-3 bg-slate-50 font-bold">NIM</td>
                      <td className="py-2 px-3 font-mono-tabular font-bold">
                        {exam.student.nim}
                      </td>
                    </tr>
                    <tr className="border-b border-slate-300">
                      <td className="py-2 px-3 bg-slate-50 font-bold">Program Studi</td>
                      <td className="py-2 px-3">{SPECIAL_PRODI}</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 bg-slate-50 font-bold">Judul Skripsi</td>
                      <td className="py-2 px-3 font-semibold">{exam.student.thesisTitle}</td>
                    </tr>
                  </tbody>
                </table>

                {displayedSupervisorSlots.map(({ slot, label, lecturer }) => {
                  const gv = exam.guidanceScores[slot];
                  const crit = resolveGuidanceCriteria(gv.criteria, gv.score);
                  const totalScore = gv.score ?? computeGuidanceCriteriaScore(crit);
                  const pbItems = GUIDANCE_RUBRIC_ITEMS.filter(
                    (i) => i.section === 'Proses Bimbingan'
                  );
                  const sikapItems = GUIDANCE_RUBRIC_ITEMS.filter((i) => i.section === 'Sikap');

                  return (
                    <div
                      key={slot}
                      className="a4-box a4-keep-together border border-slate-300 rounded-lg p-4 space-y-4 break-inside-avoid"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-300">
                        <div>
                          <span className="font-bold text-base text-[#0F172A]">{label}: </span>
                          <span className="font-semibold">{lecturer?.name ?? '-'}</span>
                          <span className="text-xs font-mono-tabular text-slate-600 ml-2">
                            (NIP. {lecturer?.nip ?? '-'})
                          </span>
                        </div>
                        <span className="font-mono-tabular font-bold text-[#0284C7]">
                          Nilai Total: {totalScore}
                        </span>
                      </div>

                      <table className="w-full border border-slate-300 text-xs sm:text-sm">
                        <thead>
                          <tr className="bg-slate-100 border-b border-slate-300 text-left">
                            <th className="py-2 px-2.5 w-10 text-center">No</th>
                            <th className="py-2 px-2.5">Aspek yang Dinilai</th>
                            <th className="py-2 px-2.5 w-16 text-center">Bobot</th>
                            <th className="py-2 px-2.5 w-20 text-right">SKOR</th>
                            <th className="py-2 px-2.5 w-20 text-right">NILAI</th>
                            <th className="py-2 px-2.5 w-32">KET</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          <tr className="bg-sky-50/70 font-bold">
                            <td className="py-1.5 px-2.5 text-center">1.</td>
                            <td className="py-1.5 px-2.5" colSpan={5}>
                              Proses Bimbingan
                            </td>
                          </tr>
                          {pbItems.map((item) => {
                            const skor = crit[item.key];
                            const nilai = (skor * item.weight).toFixed(2);
                            return (
                              <tr key={item.key}>
                                <td className="py-1.5 px-2.5 text-center font-semibold">
                                  {item.code}
                                </td>
                                <td className="py-1.5 px-2.5">{item.label}</td>
                                <td className="py-1.5 px-2.5 text-center font-mono-tabular">
                                  {item.weightPercent}
                                </td>
                                <td className="py-1.5 px-2.5 text-right font-mono-tabular">
                                  {skor}
                                </td>
                                <td className="py-1.5 px-2.5 text-right font-mono-tabular font-semibold">
                                  {nilai}
                                </td>
                                <td className="py-1.5 px-2.5 text-xs text-slate-600">-</td>
                              </tr>
                            );
                          })}
                          {sikapItems.map((item) => {
                            const skor = crit[item.key];
                            const nilai = (skor * item.weight).toFixed(2);
                            return (
                              <tr key={item.key} className="bg-sky-50/40">
                                <td className="py-1.5 px-2.5 text-center font-bold">2.</td>
                                <td className="py-1.5 px-2.5">
                                  <strong>Sikap:</strong> {item.label}
                                </td>
                                <td className="py-1.5 px-2.5 text-center font-mono-tabular">
                                  {item.weightPercent}
                                </td>
                                <td className="py-1.5 px-2.5 text-right font-mono-tabular">
                                  {skor}
                                </td>
                                <td className="py-1.5 px-2.5 text-right font-mono-tabular font-semibold">
                                  {nilai}
                                </td>
                                <td className="py-1.5 px-2.5 text-xs text-slate-700">
                                  {gv.notes || '-'}
                                </td>
                              </tr>
                            );
                          })}
                          <tr className="bg-[#0F172A] text-white font-bold">
                            <td colSpan={2} className="py-2 px-2.5 text-center">
                              JUMLAH
                            </td>
                            <td className="py-2 px-2.5 text-center font-mono-tabular">100</td>
                            <td className="py-2 px-2.5 text-right font-mono-tabular">-</td>
                            <td className="py-2 px-2.5 text-right font-mono-tabular text-sky-300">
                              {totalScore}
                            </td>
                            <td className="py-2 px-2.5 text-xs">
                              {gv.submitted ? 'Sah' : 'Draft'}
                            </td>
                          </tr>
                        </tbody>
                      </table>

                      <div className="a4-keep-together flex justify-end">
                        <div className="a4-sig-card border border-slate-300 rounded p-3 text-center w-64">
                          <div className="text-xs font-bold mb-1">
                            Semarang, {dateParts.fullDate}
                          </div>
                          <div className="text-xs font-semibold mb-2">{label}</div>
                          {gv.signatureDataUrl ? (
                            <img
                              src={gv.signatureDataUrl}
                              alt={`TTD ${label}`}
                              className="a4-sig-img h-12 mx-auto object-contain"
                            />
                          ) : (
                            <div className="a4-sig-spacer h-12 flex items-center justify-center text-xs text-slate-400">
                              Belum TTD
                            </div>
                          )}
                          <div className="text-xs font-bold underline mt-1">
                            {lecturer?.name ?? '-'}
                          </div>
                          <div className="text-[11px] font-mono-tabular">
                            NIP. {lecturer?.nip ?? '-'}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* 4. FORM PENILAIAN UJIAN SKRIPSI */}
            {previewDoc.type === 'form_penilaian' && (
              <div className="a4-doc-body space-y-6 text-sm">
                <div className="text-center">
                  <h2 className="text-xl font-extrabold underline">
                    FORM PENILAIAN UJIAN SKRIPSI
                  </h2>
                  <p className="text-xs text-slate-700 mt-1">
                    {SPECIAL_PRODI} · Jurusan {OFFICIAL_JURUSAN}
                  </p>
                </div>

                <table className="w-full border border-slate-300 text-sm">
                  <tbody>
                    <tr className="border-b border-slate-300">
                      <td className="py-1.5 px-3 bg-slate-50 font-bold w-44">Nama / NIM</td>
                      <td className="py-1.5 px-3">
                        <strong>{exam.student.name}</strong> ({exam.student.nim})
                      </td>
                    </tr>
                    <tr className="border-b border-slate-300">
                      <td className="py-1.5 px-3 bg-slate-50 font-bold">Kelas / Semester / TA</td>
                      <td className="py-1.5 px-3">
                        Kelas {exam.student.kelas} · {exam.student.semester} · TA{' '}
                        {exam.student.academicYear}
                      </td>
                    </tr>
                    <tr className="border-b border-slate-300">
                      <td className="py-1.5 px-3 bg-slate-50 font-bold">Judul Skripsi</td>
                      <td className="py-1.5 px-3 font-semibold">{exam.student.thesisTitle}</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-3 bg-slate-50 font-bold">Hari / Tanggal</td>
                      <td className="py-1.5 px-3">
                        {formatIndonesianDate(exam.schedule.date)} · {exam.schedule.time}
                      </td>
                    </tr>
                  </tbody>
                </table>

                {displayedExaminerSlots.map(({ slot, label, lecturer }, sIdx) => {
                  const sk = exam.examinerEvaluations[slot].skripsi;
                  const rubric = resolveExaminerRubric(sk.rubric, sk.examScore);
                  const bd = computeSkripsiRubricBreakdown(rubric);
                  const finalExScore = sk.examScore ?? bd.totalScore;
                  const gr = convertScoreToGrade(finalExScore, exam.student.kelas);

                  return (
                    <div
                      key={slot}
                      className={`a4-keep-together space-y-3 ${sIdx > 0 ? 'a4-page-break-before pt-6 border-t-2 border-dashed border-slate-300' : ''}`}
                    >
                      <div className="bg-slate-100 border border-slate-300 rounded px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <strong>{label}:</strong> {lecturer?.name ?? '-'}
                        </div>
                        <div className="font-mono-tabular text-xs font-bold">
                          NIP. {lecturer?.nip ?? '-'}
                        </div>
                      </div>

                      <table className="w-full border border-slate-300 text-xs sm:text-sm">
                        <thead>
                          <tr className="bg-slate-100 border-b border-slate-300 text-left">
                            <th className="py-2 px-2.5 w-12">No</th>
                            <th className="py-2 px-2.5">Komponen &amp; Butir Penilaian</th>
                            <th className="py-2 px-2.5 text-right w-20">Skor</th>
                            <th className="py-2 px-2.5 text-right w-24">Bobot</th>
                            <th className="py-2 px-2.5 text-right w-24">Terbobot</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          <tr className="bg-sky-50/70 font-bold">
                            <td className="py-1.5 px-2.5">A</td>
                            <td className="py-1.5 px-2.5">TATA PENULISAN (5 Butir)</td>
                            <td className="py-1.5 px-2.5 text-right font-mono-tabular">
                              {bd.tataPenulisanAvg}
                            </td>
                            <td className="py-1.5 px-2.5 text-right">10%</td>
                            <td className="py-1.5 px-2.5 text-right font-mono-tabular">
                              {bd.tataPenulisanWeighted}
                            </td>
                          </tr>
                          {SKRIPSI_RUBRIC_LABELS.tataPenulisan.map((lbl, idx) => (
                            <tr key={lbl}>
                              <td className="py-1 px-2.5 text-slate-600">A.{idx + 1}</td>
                              <td className="py-1 px-2.5">{lbl}</td>
                              <td className="py-1 px-2.5 text-right font-mono-tabular">
                                {rubric.tataPenulisan[idx]}
                              </td>
                              <td colSpan={2} className="py-1 px-2.5 text-right text-slate-400">
                                -
                              </td>
                            </tr>
                          ))}

                          <tr className="bg-sky-50/70 font-bold">
                            <td className="py-1.5 px-2.5">B</td>
                            <td className="py-1.5 px-2.5">ISI KARYA TULIS / SKRIPSI (Total 50%)</td>
                            <td className="py-1.5 px-2.5 text-right font-mono-tabular">-</td>
                            <td className="py-1.5 px-2.5 text-right">50%</td>
                            <td className="py-1.5 px-2.5 text-right font-mono-tabular">
                              {bd.isiWeightedTotal}
                            </td>
                          </tr>
                          {[
                            {
                              code: 'B.1',
                              name: 'Bagian Awal (Latar Belakang s/d Tinjauan Pustaka — 4 butir)',
                              avg: bd.bagianAwalAvg,
                              w: '10%',
                              val: bd.bagianAwalWeighted,
                            },
                            {
                              code: 'B.2',
                              name: 'Metodologi (3 butir)',
                              avg: bd.metodologiAvg,
                              w: '15%',
                              val: bd.metodologiWeighted,
                            },
                            {
                              code: 'B.3',
                              name: 'Hasil dan Bahasan (3 butir)',
                              avg: bd.hasilBahasanAvg,
                              w: '20%',
                              val: bd.hasilBahasanWeighted,
                            },
                            {
                              code: 'B.4',
                              name: 'Simpulan dan Saran (2 butir)',
                              avg: bd.simpulanSaranAvg,
                              w: '5%',
                              val: bd.simpulanSaranWeighted,
                            },
                          ].map((row) => (
                            <tr key={row.code}>
                              <td className="py-1 px-2.5 font-semibold">{row.code}</td>
                              <td className="py-1 px-2.5">{row.name}</td>
                              <td className="py-1 px-2.5 text-right font-mono-tabular">{row.avg}</td>
                              <td className="py-1 px-2.5 text-right">{row.w}</td>
                              <td className="py-1 px-2.5 text-right font-mono-tabular">{row.val}</td>
                            </tr>
                          ))}

                          <tr className="bg-sky-50/70 font-bold">
                            <td className="py-1.5 px-2.5">C</td>
                            <td className="py-1.5 px-2.5">PRESENTASI (7 Butir)</td>
                            <td className="py-1.5 px-2.5 text-right font-mono-tabular">
                              {bd.presentasiAvg}
                            </td>
                            <td className="py-1.5 px-2.5 text-right">40%</td>
                            <td className="py-1.5 px-2.5 text-right font-mono-tabular">
                              {bd.presentasiWeighted}
                            </td>
                          </tr>
                          {SKRIPSI_RUBRIC_LABELS.presentasi.map((lbl, idx) => (
                            <tr key={lbl}>
                              <td className="py-1 px-2.5 text-slate-600">C.{idx + 1}</td>
                              <td className="py-1 px-2.5">{lbl}</td>
                              <td className="py-1 px-2.5 text-right font-mono-tabular">
                                {rubric.presentasi[idx]}
                              </td>
                              <td colSpan={2} className="py-1 px-2.5 text-right text-slate-400">
                                -
                              </td>
                            </tr>
                          ))}

                          <tr className="bg-[#0F172A] text-white font-bold">
                            <td colSpan={3} className="py-2 px-2.5">
                              NILAI UJIAN SKRIPSI (A + B + C)
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono-tabular">
                              {gr.lambang} ({gr.angkaMutu})
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono-tabular text-sky-300">
                              {finalExScore}
                            </td>
                          </tr>
                        </tbody>
                      </table>

                      <div className="a4-keep-together flex justify-end">
                        <div className="a4-sig-card border border-slate-300 rounded p-3 text-center w-64">
                          <div className="text-xs font-bold mb-1">
                            Semarang, {formatIndonesianDate(exam.schedule.date)}
                          </div>
                          <div className="text-xs font-semibold mb-2">{label}</div>
                          {sk.signatureDataUrl ? (
                            <img
                              src={sk.signatureDataUrl}
                              alt={`TTD ${label}`}
                              className="a4-sig-img h-12 mx-auto object-contain"
                            />
                          ) : (
                            <div className="a4-sig-spacer h-12 flex items-center justify-center text-xs text-slate-400">
                              Belum TTD
                            </div>
                          )}
                          <div className="text-xs font-bold underline mt-1">
                            {lecturer?.name ?? '-'}
                          </div>
                          <div className="text-[11px] font-mono-tabular">
                            NIP. {lecturer?.nip ?? '-'}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* 5. LEMBAR REVISI & MATRIKS PERBAIKAN */}
            {previewDoc.type === 'lembar_revisi' && (
              <div className="a4-doc-body space-y-5 text-sm sm:text-base">
                <div className="text-center">
                  <h2 className="text-xl font-extrabold underline">
                    LEMBAR REVISI &amp; MATRIKS PERBAIKAN {examTypeLabel.toUpperCase()}
                  </h2>
                  <p className="text-xs text-slate-700 mt-1">{SPECIAL_PRODI}</p>
                </div>

                <table className="w-full border border-slate-300 text-sm">
                  <tbody>
                    <tr className="border-b border-slate-300">
                      <td className="py-2 px-3 bg-slate-50 font-bold w-48">Nama Mahasiswa</td>
                      <td className="py-2 px-3 font-bold">{exam.student.name}</td>
                    </tr>
                    <tr className="border-b border-slate-300">
                      <td className="py-2 px-3 bg-slate-50 font-bold">NIM</td>
                      <td className="py-2 px-3 font-mono-tabular font-bold">{exam.student.nim}</td>
                    </tr>
                    <tr className="border-b border-slate-300">
                      <td className="py-2 px-3 bg-slate-50 font-bold">Program Studi</td>
                      <td className="py-2 px-3">{SPECIAL_PRODI}</td>
                    </tr>
                    <tr className="border-b border-slate-300">
                      <td className="py-2 px-3 bg-slate-50 font-bold">Kelas / Semester / TA</td>
                      <td className="py-2 px-3">
                        Kelas {exam.student.kelas} · {exam.student.semester} · TA{' '}
                        {exam.student.academicYear}
                      </td>
                    </tr>
                    <tr className="border-b border-slate-300">
                      <td className="py-2 px-3 bg-slate-50 font-bold">Nomor Ujian</td>
                      <td className="py-2 px-3 font-mono-tabular font-semibold">
                        {exam.schedule.invitationNumber || '-'}
                      </td>
                    </tr>
                    <tr className="border-b border-slate-300">
                      <td className="py-2 px-3 bg-slate-50 font-bold">Judul Karya Ilmiah</td>
                      <td className="py-2 px-3 font-semibold">{exam.student.thesisTitle}</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 bg-slate-50 font-bold">Tanggal Sidang</td>
                      <td className="py-2 px-3">
                        {formatIndonesianDate(exam.schedule.date)} · {exam.schedule.time}
                      </td>
                    </tr>
                  </tbody>
                </table>

                <div>
                  <h4 className="font-bold text-[#0F172A] mb-2">
                    Matriks Saran / Masukan Perbaikan Dewan Penguji:
                  </h4>
                  <table className="w-full border border-slate-300 text-xs sm:text-sm">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-300 text-left">
                        <th className="py-2.5 px-3 w-44">Penguji</th>
                        <th className="py-2.5 px-3">Saran / Masukan Perbaikan</th>
                        <th className="py-2.5 px-3 w-24 text-center">Halaman</th>
                        <th className="py-2.5 px-3 w-36 text-center">TTD &amp; NIP</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {examinerSlots.map(({ slot, label, lecturer }) => {
                        const ev = isProposal
                          ? exam.examinerEvaluations[slot].proposal
                          : exam.examinerEvaluations[slot].skripsi;
                        return (
                          <tr key={slot}>
                            <td className="py-3 px-3 align-top">
                              <div className="font-bold text-[#0F172A]">{label}</div>
                              <div className="text-xs text-slate-700 mt-0.5">
                                {lecturer?.name ?? '-'}
                              </div>
                            </td>
                            <td className="py-3 px-3 align-top whitespace-pre-line">
                              {ev.revisionNotes || 'Belum ada catatan masukan / perbaikan.'}
                            </td>
                            <td className="py-3 px-3 align-top text-center font-mono-tabular font-semibold">
                              {ev.revisionPages || '-'}
                            </td>
                            <td className="py-3 px-3 align-top text-center">
                              {ev.signatureDataUrl ? (
                                <img
                                  src={ev.signatureDataUrl}
                                  alt={`TTD ${label}`}
                                  className="a4-table-sig-img h-11 mx-auto object-contain"
                                />
                              ) : (
                                <div className="a4-sig-spacer h-11 flex items-center justify-center text-xs text-slate-400">
                                  Belum TTD
                                </div>
                              )}
                              <div className="text-[11px] font-mono-tabular text-slate-700 mt-1">
                                NIP. {lecturer?.nip ?? '-'}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="a4-box a4-keep-together bg-sky-50 border border-sky-200 rounded p-3 text-sm">
                  <strong>Batas Waktu Perbaikan:</strong> Mahasiswa wajib menyerahkan naskah yang telah diperbaiki kepada Dewan Penguji paling lambat{' '}
                  <strong>{ketuaEval.revisionDays} hari kalender</strong> setelah tanggal sidang.
                </div>
              </div>
            )}

            {/* 6. FORM PENILAIAN TUGAS AKHIR (INTEGRASI NILAI) */}
            {previewDoc.type === 'integrasi_nilai' && (
              <div className="a4-doc-body space-y-5 text-sm sm:text-base">
                <div className="text-center">
                  <h2 className="text-xl font-extrabold underline">
                    FORM PENILAIAN TUGAS AKHIR
                  </h2>
                  <p className="text-xs text-slate-700 mt-1">
                    {SPECIAL_PRODI} · Kelas {exam.student.kelas}
                  </p>
                </div>

                <table className="w-full border border-slate-300 text-sm">
                  <tbody>
                    <tr className="border-b border-slate-300">
                      <td className="py-2 px-3 bg-slate-50 font-bold w-48">Nama</td>
                      <td className="py-2 px-3 font-bold">{exam.student.name}</td>
                    </tr>
                    <tr className="border-b border-slate-300">
                      <td className="py-2 px-3 bg-slate-50 font-bold">NIM</td>
                      <td className="py-2 px-3 font-mono-tabular font-bold">
                        {exam.student.nim}
                      </td>
                    </tr>
                    <tr className="border-b border-slate-300">
                      <td className="py-2 px-3 bg-slate-50 font-bold">Tanggal Ujian</td>
                      <td className="py-2 px-3">{formatIndonesianDate(exam.schedule.date)}</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 bg-slate-50 font-bold">
                        Judul Skripsi / Tugas Akhir
                      </td>
                      <td className="py-2 px-3 font-semibold">{exam.student.thesisTitle}</td>
                    </tr>
                  </tbody>
                </table>

                <div>
                  <h4 className="font-bold text-[#0F172A] mb-1.5">
                    A. Nilai Bimbingan (40%)
                  </h4>
                  <table className="w-full border border-slate-300 text-sm">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-300 text-left">
                        <th className="py-2 px-3">Komponen</th>
                        <th className="py-2 px-3">Nama Dosen</th>
                        <th className="py-2 px-3 text-right w-32">Nilai</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b border-slate-200">
                        <td className="py-2 px-3 font-semibold">Pembimbing 1</td>
                        <td className="py-2 px-3">{p1?.name ?? '-'}</td>
                        <td className="py-2 px-3 text-right font-mono-tabular font-bold">
                          {exam.guidanceScores.pembimbing1.score ?? '-'}
                        </td>
                      </tr>
                      <tr className="border-b border-slate-200">
                        <td className="py-2 px-3 font-semibold">Pembimbing 2</td>
                        <td className="py-2 px-3">{p2?.name ?? '-'}</td>
                        <td className="py-2 px-3 text-right font-mono-tabular font-bold">
                          {exam.guidanceScores.pembimbing2.score ?? '-'}
                        </td>
                      </tr>
                      <tr className="border-b border-slate-200 bg-slate-50 font-semibold">
                        <td colSpan={2} className="py-2 px-3">
                          Rerata Nilai Pembimbing
                        </td>
                        <td className="py-2 px-3 text-right font-mono-tabular font-bold">
                          {guidanceAvg ?? '-'}
                        </td>
                      </tr>
                      <tr className="bg-sky-50 font-bold">
                        <td colSpan={2} className="py-2 px-3">
                          Nilai Pembimbing (40% × Rerata Nilai Pembimbing)
                        </td>
                        <td className="py-2 px-3 text-right font-mono-tabular text-[#0284C7]">
                          {guidanceWeighted40 ?? '-'}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div>
                  <h4 className="font-bold text-[#0F172A] mb-1.5">
                    B. Nilai Ujian Skripsi (60%)
                  </h4>
                  <table className="w-full border border-slate-300 text-sm">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-300 text-left">
                        <th className="py-2 px-3">Komponen</th>
                        <th className="py-2 px-3">Nama Dosen</th>
                        <th className="py-2 px-3 text-right w-32">Nilai</th>
                      </tr>
                    </thead>
                    <tbody>
                      {examinerSlots.map(({ slot, label, lecturer }) => (
                        <tr key={slot} className="border-b border-slate-200">
                          <td className="py-2 px-3 font-semibold">{label}</td>
                          <td className="py-2 px-3">{lecturer?.name ?? '-'}</td>
                          <td className="py-2 px-3 text-right font-mono-tabular font-bold">
                            {exam.examinerEvaluations[slot].skripsi.examScore ?? '-'}
                          </td>
                        </tr>
                      ))}
                      <tr className="border-b border-slate-200 bg-slate-50 font-semibold">
                        <td colSpan={2} className="py-2 px-3">
                          Rerata Nilai Penguji
                        </td>
                        <td className="py-2 px-3 text-right font-mono-tabular font-bold">
                          {examinerAvg ?? '-'}
                        </td>
                      </tr>
                      <tr className="bg-sky-50 font-bold">
                        <td colSpan={2} className="py-2 px-3">
                          Nilai Penguji (60% × Rerata Nilai Penguji)
                        </td>
                        <td className="py-2 px-3 text-right font-mono-tabular text-[#0284C7]">
                          {examinerWeighted60 ?? '-'}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="a4-keep-together">
                  <h4 className="font-bold text-[#0F172A] mb-1.5">Nilai Integrasi</h4>
                  <div className="a4-final-banner bg-[#0F172A] text-white rounded-lg p-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-center">
                    <div>
                      <div className="text-xs text-sky-300 font-bold">
                        NILAI INTEGRASI — NILAI AKHIR
                      </div>
                      <div className="a4-final-score font-mono-tabular text-3xl font-extrabold mt-1">
                        {finalScore ?? '-'}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-sky-300 font-bold">NILAI ABSOLUT</div>
                      <div className="a4-final-score text-3xl font-extrabold text-amber-300 mt-1">
                        {finalGrade.lambang}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-sky-300 font-bold">NILAI MUTLAK</div>
                      <div className="a4-final-score font-mono-tabular text-3xl font-extrabold text-emerald-300 mt-1">
                        {finalGrade.angkaMutu}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="a4-keep-together grid grid-cols-2 gap-4 pt-2 text-center text-xs">
                  <div className="a4-sig-card border border-slate-300 rounded p-3 flex flex-col justify-between">
                    <div className="font-bold mb-8">Ketua Penguji</div>
                    <div>
                      <div className="font-bold underline">{ketua?.name}</div>
                      <div className="font-mono-tabular">NIP. {ketua?.nip}</div>
                    </div>
                  </div>
                  <div className="a4-sig-card border border-slate-300 rounded p-3 flex flex-col justify-between">
                    <div className="font-bold mb-8">Panitera Akademik JTRR</div>
                    <div>
                      <div className="font-bold underline">{assignedPanitera?.name ?? 'Belum Di-plot'}</div>
                      <div className="font-mono-tabular">NIP. {assignedPanitera?.nip ?? '-'}</div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 7. AGENDA UJIAN SKRIPSI & TABEL KONVERSI NILAI */}
            {previewDoc.type === 'agenda_konversi' && (
              <div className="a4-doc-body space-y-6 text-sm sm:text-base">
                <div className="text-center">
                  <h2 className="text-xl font-extrabold underline">
                    AGENDA UJIAN SKRIPSI &amp; KONVERSI NILAI
                  </h2>
                  <p className="text-xs text-slate-700 mt-1">{SPECIAL_PRODI}</p>
                </div>

                <div>
                  <h4 className="font-bold text-[#0F172A] mb-2">
                    A. Agenda Pelaksanaan Ujian Skripsi (Total {dynamicAgenda.totalMinutes} Menit)
                  </h4>
                  <table className="w-full border border-slate-300 text-sm">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-300 text-left">
                        <th className="py-2 px-3 w-12 text-center">No</th>
                        <th className="py-2 px-3">Kegiatan</th>
                        <th className="py-2 px-3 text-right w-32">Durasi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dynamicAgenda.rows.map((row) => (
                        <tr key={row.no} className="border-b border-slate-200">
                          <td className="py-2 px-3 text-center font-mono-tabular font-bold">
                            {row.no}
                          </td>
                          <td className="py-2 px-3">{row.kegiatan}</td>
                          <td className="py-2 px-3 text-right font-mono-tabular font-bold">
                            {row.durasi}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-sky-50 font-bold">
                        <td colSpan={2} className="py-2 px-3 text-right">
                          Total Alokasi Waktu Sidang
                        </td>
                        <td className="py-2 px-3 text-right font-mono-tabular text-[#0284C7]">
                          {dynamicAgenda.totalMinutes} menit
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div>
                    <h4 className="font-bold text-[#0F172A] mb-2">
                      B. Konversi Nilai — Kelas Reguler{' '}
                      {detectGradeScaleType(exam.student.kelas) === 'Reguler' &&
                        `(Aktif · ${exam.student.kelas})`}
                    </h4>
                    <table className="w-full border border-slate-300 text-xs sm:text-sm">
                      <thead>
                        <tr className="bg-slate-100 border-b border-slate-300 text-left">
                          <th className="py-2 px-2.5">Rentang</th>
                          <th className="py-2 px-2.5 text-center">Absolut</th>
                          <th className="py-2 px-2.5 text-center">Mutu</th>
                          <th className="py-2 px-2.5">Keterangan</th>
                        </tr>
                      </thead>
                      <tbody>
                        {GRADE_CONVERSION_REGULER.map((row) => (
                          <tr key={row.lambang} className="border-b border-slate-200">
                            <td className="py-1.5 px-2.5 font-mono-tabular font-semibold">
                              {row.range}
                            </td>
                            <td className="py-1.5 px-2.5 text-center font-mono-tabular font-extrabold">
                              {row.lambang}
                            </td>
                            <td className="py-1.5 px-2.5 text-center font-mono-tabular font-bold">
                              {row.angkaMutu}
                            </td>
                            <td className="py-1.5 px-2.5">{row.predicate}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div>
                    <h4 className="font-bold text-[#0F172A] mb-2">
                      C. Konversi Nilai — Kelas RPL{' '}
                      {detectGradeScaleType(exam.student.kelas) === 'RPL' &&
                        `(Aktif · ${exam.student.kelas})`}
                    </h4>
                    <table className="w-full border border-slate-300 text-xs sm:text-sm">
                      <thead>
                        <tr className="bg-slate-100 border-b border-slate-300 text-left">
                          <th className="py-2 px-2.5">Rentang</th>
                          <th className="py-2 px-2.5 text-center">Absolut</th>
                          <th className="py-2 px-2.5 text-center">Mutu</th>
                          <th className="py-2 px-2.5">Keterangan</th>
                        </tr>
                      </thead>
                      <tbody>
                        {GRADE_CONVERSION_RPL.map((row) => (
                          <tr key={row.lambang} className="border-b border-slate-200">
                            <td className="py-1.5 px-2.5 font-mono-tabular font-semibold">
                              {row.range}
                            </td>
                            <td className="py-1.5 px-2.5 text-center font-mono-tabular font-extrabold">
                              {row.lambang}
                            </td>
                            <td className="py-1.5 px-2.5 text-center font-mono-tabular font-bold">
                              {row.angkaMutu}
                            </td>
                            <td className="py-1.5 px-2.5">{row.predicate}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
