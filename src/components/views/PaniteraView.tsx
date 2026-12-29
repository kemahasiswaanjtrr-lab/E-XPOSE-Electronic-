import React, { useEffect, useState } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Copy,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  PenTool,
  Phone,
  Printer,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
  Video,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { useExam } from '../../context/ExamContext';
import {
  createDefaultGuidanceCriteria,
  createDefaultSkripsiRubric,
  OFFICIAL_JURUSAN,
  SPECIAL_PRODI,
} from '../../data/initialData';
import {
  ExaminerSlot,
  ExamOutcomeStatus,
  ExamRecord,
  GuidanceCriteria,
  PaniteraOfficer,
  SkripsiCriteria,
  SkripsiRubric,
  SupervisorSlot,
} from '../../types/exam';
import {
  arePembimbingComplete,
  arePengujiComplete,
  computeExaminerAverage,
  computeGuidanceAverage,
  computeGuidanceCriteriaScore,
  computeSkripsiFinalScore,
  computeSkripsiRubricBreakdown,
  computeWeightedExaminer,
  computeWeightedGuidance,
  convertScoreToGrade,
  findLecturer,
  formatExamTypeLabel,
  formatIndonesianDate,
  formatOfficialOutcomeLabel,
  isBeritaAcaraReady,
  isExamFullyGraded,
  isExamInProgress,
  resolveExaminerRubric,
  resolveGuidanceCriteria,
} from '../../utils/pdfUtils';
import { ExamTimerBanner } from '../ExamTimerBanner';
import { GuidanceScoringFields } from '../GuidanceScoringFields';
import { SearchableSelect } from '../SearchableSelect';
import { SignaturePad } from '../SignaturePad';
import { SkripsiScoringFields } from '../SkripsiScoringFields';

type StatusFilter = 'semua' | 'tugas_saya' | 'sedang_berjalan' | 'selesai_dinilai' | 'belum_terjadwal';
type AssistSlot = SupervisorSlot | ExaminerSlot;
type PageSizeOption = 5 | 15 | 30 | 50 | 100;

const PAGE_SIZE_OPTIONS: PageSizeOption[] = [5, 15, 30, 50, 100];

const ASSIST_SLOTS: {
  slot: AssistSlot;
  kind: 'supervisor' | 'examiner';
  label: string;
}[] = [
  { slot: 'pembimbing1', kind: 'supervisor', label: 'Pembimbing 1' },
  { slot: 'pembimbing2', kind: 'supervisor', label: 'Pembimbing 2' },
  { slot: 'ketuaPenguji', kind: 'examiner', label: 'Ketua Penguji' },
  { slot: 'penguji1', kind: 'examiner', label: 'Penguji 1' },
  { slot: 'penguji2', kind: 'examiner', label: 'Penguji 2' },
];

export function PaniteraView() {
  const { selectedExam, activePanitera } = useExam();
  if (!selectedExam || !activePanitera) return null;
  return <PaniteraViewInner selectedExam={selectedExam} activePanitera={activePanitera} />;
}

function PaniteraViewInner({
  selectedExam,
  activePanitera,
}: {
  selectedExam: ExamRecord;
  activePanitera: PaniteraOfficer;
}) {
  const {
    exams,
    lecturers,
    paniteras,
    activePaniteraId,
    userSignatures,
    clearUserSignature,
    activeSidangTab,
    setSelectedExamId,
    examTimers,
    issueInvitation,
    updateBeritaAcaraNumber,
    saveGuidanceEvaluation,
    saveProposalEvaluation,
    saveSkripsiEvaluation,
    openDocumentPreview,
    showToast,
  } = useExam();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('tugas_saya');
  const [classFilter, setClassFilter] = useState('semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [rowsPerPage, setRowsPerPage] = useState<PageSizeOption>(5);
  const [currentPage, setCurrentPage] = useState(1);
  const [baError, setBaError] = useState<string | null>(null);
  const [waCopied, setWaCopied] = useState(false);

  // Assist Scoring State (Sama Persis dengan Form Dosen Pembimbing & Penguji)
  const [assistSlot, setAssistSlot] = useState<AssistSlot>('ketuaPenguji');
  const [assistGuidanceCriteria, setAssistGuidanceCriteria] = useState<GuidanceCriteria>(() =>
    createDefaultGuidanceCriteria(85)
  );
  const [assistGuidanceScore, setAssistGuidanceScore] = useState<number>(85);
  const [assistSkripRubric, setAssistSkripRubric] = useState<SkripsiRubric>(() =>
    createDefaultSkripsiRubric(85)
  );
  const [assistSkripCriteria, setAssistSkripCriteria] = useState<SkripsiCriteria>({
    presentasi: 85,
    penguasaanMateri: 85,
    argumentasi: 85,
    tataTulis: 85,
  });
  const [assistSkripScore, setAssistSkripScore] = useState<number>(85);
  const [assistNotes, setAssistNotes] = useState<string>('');
  const [assistPages, setAssistPages] = useState<string>('');
  const [assistStatus, setAssistStatus] = useState<ExamOutcomeStatus>('');
  const [assistRevisionDays, setAssistRevisionDays] = useState<number>(14);

  const sidangExams = exams.filter((item) => item.examType === activeSidangTab);

  useEffect(() => {
    if (sidangExams.length > 0 && !sidangExams.some((item) => item.id === selectedExam.id)) {
      setSelectedExamId(sidangExams[0].id);
    }
  }, [sidangExams, selectedExam.id, setSelectedExamId]);

  useEffect(() => {
    setBaError(null);
    setWaCopied(false);
    if (selectedExam.examType === 'Proposal' && (assistSlot === 'pembimbing1' || assistSlot === 'pembimbing2')) {
      setAssistSlot('ketuaPenguji');
    }
  }, [selectedExam.id, selectedExam.examType, assistSlot]);

  // Sync assist editor fields whenever selectedExam or assistSlot changes
  useEffect(() => {
    if (assistSlot === 'pembimbing1' || assistSlot === 'pembimbing2') {
      const gEv = selectedExam.guidanceScores[assistSlot];
      const resolved = resolveGuidanceCriteria(gEv.criteria, gEv.score);
      setAssistGuidanceCriteria(resolved);
      setAssistGuidanceScore(gEv.score ?? computeGuidanceCriteriaScore(resolved));
      setAssistNotes(gEv.notes || '');
      setAssistPages('');
      setAssistStatus('');
      setAssistRevisionDays(14);
      return;
    }

    if (selectedExam.examType === 'Proposal') {
      const pEv = selectedExam.examinerEvaluations[assistSlot].proposal;
      setAssistNotes(pEv.revisionNotes || '');
      setAssistPages(pEv.revisionPages || '');
      setAssistStatus(pEv.status || '');
      setAssistRevisionDays(pEv.revisionDays ?? 14);
    } else {
      const sEv = selectedExam.examinerEvaluations[assistSlot].skripsi;
      const resolvedRubric = resolveExaminerRubric(sEv.rubric, sEv.examScore);
      const bd = computeSkripsiRubricBreakdown(resolvedRubric);
      setAssistSkripRubric(resolvedRubric);
      setAssistSkripCriteria(sEv.criteria);
      setAssistSkripScore(sEv.examScore ?? bd.totalScore);
      setAssistNotes(sEv.revisionNotes || '');
      setAssistPages(sEv.revisionPages || '');
      setAssistStatus(sEv.status || '');
      setAssistRevisionDays(sEv.revisionDays ?? 14);
    }
  }, [selectedExam, assistSlot]);

  const isProposal = selectedExam.examType === 'Proposal';
  const isAssistKetua = assistSlot === 'ketuaPenguji';
  const ketuaEvalForAssist = isProposal
    ? selectedExam.examinerEvaluations.ketuaPenguji.proposal
    : selectedExam.examinerEvaluations.ketuaPenguji.skripsi;
  const ketuaRevisionDays = ketuaEvalForAssist.revisionDays ?? 14;
  const assignedPanitera = selectedExam.schedule.paniteraId
    ? paniteras.find((p) => p.id === selectedExam.schedule.paniteraId)
    : undefined;
  const isAssignedToMe = selectedExam.schedule.paniteraId === activePaniteraId;

  const baReady = isBeritaAcaraReady(selectedExam);
  const pembimbingReady = arePembimbingComplete(selectedExam);
  const pengujiReady = arePengujiComplete(selectedExam);

  const guidanceAvg = computeGuidanceAverage(selectedExam);
  const guidanceWeighted40 = computeWeightedGuidance(guidanceAvg);
  const examinerAvg = computeExaminerAverage(selectedExam);
  const examinerWeighted60 = computeWeightedExaminer(examinerAvg);
  const finalScore = computeSkripsiFinalScore(selectedExam);
  const finalGrade = convertScoreToGrade(finalScore, selectedExam.student.kelas);

  const signerStatuses = isProposal
    ? [
        {
          label: 'Ketua Penguji',
          ok:
            selectedExam.examinerEvaluations.ketuaPenguji.proposal.submitted &&
            (selectedExam.examinerEvaluations.ketuaPenguji.proposal.signed ||
              Boolean(selectedExam.examinerEvaluations.ketuaPenguji.proposal.assistedByPanitera)),
        },
        {
          label: 'Penguji 1',
          ok:
            selectedExam.examinerEvaluations.penguji1.proposal.submitted &&
            (selectedExam.examinerEvaluations.penguji1.proposal.signed ||
              Boolean(selectedExam.examinerEvaluations.penguji1.proposal.assistedByPanitera)),
        },
        {
          label: 'Penguji 2',
          ok:
            selectedExam.examinerEvaluations.penguji2.proposal.submitted &&
            (selectedExam.examinerEvaluations.penguji2.proposal.signed ||
              Boolean(selectedExam.examinerEvaluations.penguji2.proposal.assistedByPanitera)),
        },
      ]
    : [
        {
          label: 'Pembimbing 1',
          ok:
            selectedExam.guidanceScores.pembimbing1.submitted &&
            (selectedExam.guidanceScores.pembimbing1.signed ||
              Boolean(selectedExam.guidanceScores.pembimbing1.assistedByPanitera)),
        },
        {
          label: 'Pembimbing 2',
          ok:
            selectedExam.guidanceScores.pembimbing2.submitted &&
            (selectedExam.guidanceScores.pembimbing2.signed ||
              Boolean(selectedExam.guidanceScores.pembimbing2.assistedByPanitera)),
        },
        {
          label: 'Ketua Penguji',
          ok:
            selectedExam.examinerEvaluations.ketuaPenguji.skripsi.submitted &&
            (selectedExam.examinerEvaluations.ketuaPenguji.skripsi.signed ||
              Boolean(selectedExam.examinerEvaluations.ketuaPenguji.skripsi.assistedByPanitera)),
        },
        {
          label: 'Penguji 1',
          ok:
            selectedExam.examinerEvaluations.penguji1.skripsi.submitted &&
            (selectedExam.examinerEvaluations.penguji1.skripsi.signed ||
              Boolean(selectedExam.examinerEvaluations.penguji1.skripsi.assistedByPanitera)),
        },
        {
          label: 'Penguji 2',
          ok:
            selectedExam.examinerEvaluations.penguji2.skripsi.submitted &&
            (selectedExam.examinerEvaluations.penguji2.skripsi.signed ||
              Boolean(selectedExam.examinerEvaluations.penguji2.skripsi.assistedByPanitera)),
        },
      ];
  const completedSignersCount = signerStatuses.filter((s) => s.ok).length;
  const requiredSignersTotal = signerStatuses.length;

  const clampAssistScore = (val: number) =>
    Math.max(0, Math.min(100, Number.isNaN(val) ? 0 : val));

  const handleAssistGuidanceCriteriaChange = (key: keyof GuidanceCriteria, val: number) => {
    if (!isAssignedToMe) return;
    const clamped = clampAssistScore(val);
    const next = { ...assistGuidanceCriteria, [key]: clamped };
    setAssistGuidanceCriteria(next);
    setAssistGuidanceScore(computeGuidanceCriteriaScore(next));
  };

  const applyAssistRubricUpdate = (nextRubric: SkripsiRubric) => {
    setAssistSkripRubric(nextRubric);
    const bd = computeSkripsiRubricBreakdown(nextRubric);
    setAssistSkripScore(bd.totalScore);
    setAssistSkripCriteria({
      tataTulis: Math.round(bd.tataPenulisanAvg),
      penguasaanMateri: Math.round((bd.bagianAwalAvg + bd.metodologiAvg + bd.hasilBahasanAvg) / 3),
      presentasi: Math.round(bd.presentasiAvg),
      argumentasi: Math.round(bd.presentasiAvg),
    });
  };

  const handleAssistTataPenulisanChange = (idx: number, val: number) => {
    if (!isAssignedToMe) return;
    const arr = [...assistSkripRubric.tataPenulisan] as SkripsiRubric['tataPenulisan'];
    arr[idx] = clampAssistScore(val);
    applyAssistRubricUpdate({ ...assistSkripRubric, tataPenulisan: arr });
  };

  const handleAssistIsiChange = (
    secKey: keyof SkripsiRubric['isiKaryaTulis'],
    idx: number,
    val: number
  ) => {
    if (!isAssignedToMe) return;
    const nextIsi = { ...assistSkripRubric.isiKaryaTulis };
    const updated = [...nextIsi[secKey]];
    updated[idx] = clampAssistScore(val);
    if (secKey === 'bagianAwal')
      nextIsi.bagianAwal = updated as SkripsiRubric['isiKaryaTulis']['bagianAwal'];
    if (secKey === 'metodologi')
      nextIsi.metodologi = updated as SkripsiRubric['isiKaryaTulis']['metodologi'];
    if (secKey === 'hasilBahasan')
      nextIsi.hasilBahasan = updated as SkripsiRubric['isiKaryaTulis']['hasilBahasan'];
    if (secKey === 'simpulanSaran')
      nextIsi.simpulanSaran = updated as SkripsiRubric['isiKaryaTulis']['simpulanSaran'];
    applyAssistRubricUpdate({ ...assistSkripRubric, isiKaryaTulis: nextIsi });
  };

  const handleAssistPresentasiChange = (idx: number, val: number) => {
    if (!isAssignedToMe) return;
    const arr = [...assistSkripRubric.presentasi] as SkripsiRubric['presentasi'];
    arr[idx] = clampAssistScore(val);
    applyAssistRubricUpdate({ ...assistSkripRubric, presentasi: arr });
  };

  const handleSaveAssistedScore = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAssignedToMe) {
      showToast(
        'Akses Terkunci',
        'Anda hanya dapat membantu mengisi nilai untuk peserta yang dijadwalkan pada tugas Panitera Anda.',
        'warning'
      );
      return;
    }

    if (assistSlot === 'pembimbing1' || assistSlot === 'pembimbing2') {
      const existing = selectedExam.guidanceScores[assistSlot];
      saveGuidanceEvaluation(selectedExam.id, assistSlot, {
        ...existing,
        submitted: true,
        score: assistGuidanceScore,
        criteria: assistGuidanceCriteria,
        notes: assistNotes.trim() || existing.notes,
        assistedByPanitera: true,
        submittedAt: null,
      });
      return;
    }

    if (selectedExam.examType === 'Proposal') {
      if (!assistStatus) {
        showToast(
          'Pilih Keputusan Sidang Proposal',
          'Silakan pilih keputusan Sidang Proposal sebelum menyimpan bantuan input.',
          'warning'
        );
        return;
      }
      const existing = selectedExam.examinerEvaluations[assistSlot].proposal;
      saveProposalEvaluation(selectedExam.id, assistSlot, {
        ...existing,
        submitted: true,
        revisionNotes: assistNotes.trim(),
        revisionPages: assistPages.trim(),
        status: assistStatus,
        revisionDays: isAssistKetua ? assistRevisionDays : ketuaRevisionDays,
        assistedByPanitera: true,
        submittedAt: null,
      });
      return;
    }

    if (!assistStatus) {
      showToast(
        'Pilih Status Kelulusan',
        'Silakan pilih status kelulusan Sidang Hasil sebelum menyimpan bantuan input.',
        'warning'
      );
      return;
    }
    const existing = selectedExam.examinerEvaluations[assistSlot].skripsi;
    saveSkripsiEvaluation(selectedExam.id, assistSlot, {
      ...existing,
      submitted: true,
      examScore: assistSkripScore,
      criteria: assistSkripCriteria,
      rubric: assistSkripRubric,
      revisionNotes: assistNotes.trim(),
      revisionPages: assistPages.trim(),
      status: assistStatus,
      revisionDays: isAssistKetua ? assistRevisionDays : ketuaRevisionDays,
      assistedByPanitera: true,
      submittedAt: null,
    });
  };

  const handlePrintBeritaAcara = () => {
    if (!isAssignedToMe) {
      showToast(
        'Akses Terkunci',
        'Hanya Panitera yang bertugas pada jadwal peserta ini yang dapat mengisi Nomor dan mencetak Berita Acara.',
        'warning'
      );
      return;
    }
    const baNum = selectedExam.schedule.beritaAcaraNumber.trim();
    if (!baNum) {
      setBaError(
        'Nomor Berita Acara wajib diisi terlebih dahulu sebelum mencetak Berita Acara resmi.'
      );
      showToast(
        'Nomor Berita Acara Wajib Diisi',
        'Masukkan Nomor Berita Acara pada kolom yang tersedia sebelum mencetak.',
        'warning'
      );
      return;
    }
    setBaError(null);
    openDocumentPreview('berita_acara', selectedExam.id);
  };

  const selectedP1 = findLecturer(lecturers, selectedExam.pembimbing1Id);
  const selectedP2 = findLecturer(lecturers, selectedExam.pembimbing2Id);
  const selectedKetua = findLecturer(lecturers, selectedExam.ketuaPengujiId);
  const selectedPenguji1 = findLecturer(lecturers, selectedExam.penguji1Id);
  const selectedPenguji2 = findLecturer(lecturers, selectedExam.penguji2Id);

  const whatsappInvitationText = [
    `*UNDANGAN ${formatExamTypeLabel(selectedExam.examType).toUpperCase()} SKRIPSI*`,
    SPECIAL_PRODI,
    `Jurusan ${OFFICIAL_JURUSAN}`,
    `Poltekkes Kemenkes Semarang`,
    ``,
    `Yth. Bapak/Ibu Tim Pembimbing & Dewan Penguji,`,
    `Dengan hormat, kami mengundang Bapak/Ibu untuk hadir pada pelaksanaan sidang mahasiswa berikut:`,
    ``,
    `*Data Mahasiswa:*`,
    `• Nama : ${selectedExam.student.name}`,
    `• NIM : ${selectedExam.student.nim}`,
    `• Program Studi : ${selectedExam.student.prodi}`,
    `• Kelas / Semester : ${selectedExam.student.kelas} / ${selectedExam.student.semester} (TA ${selectedExam.student.academicYear})`,
    `• Jenis Sidang : ${formatExamTypeLabel(selectedExam.examType)}`,
    `• Judul Skripsi : ${selectedExam.student.thesisTitle}`,
    ``,
    `*Jadwal & Lokasi:*`,
    `• Hari/Tanggal : ${selectedExam.schedule.isScheduled ? formatIndonesianDate(selectedExam.schedule.date) : 'Belum Dijadwalkan'}`,
    `• Jam : ${selectedExam.schedule.time || '-'}`,
    `• Ruang : ${selectedExam.schedule.room || '-'}`,
    `• Panitera Bertugas : ${assignedPanitera?.name ?? 'Belum Di-plot'}`,
    ...(selectedExam.schedule.zoomLink
      ? [`• Tautan Zoom : ${selectedExam.schedule.zoomLink}`]
      : []),
    ``,
    `*Susunan Dosen:*`,
    `• Ketua Penguji : ${selectedKetua?.name ?? 'Belum Di-plot'}`,
    `• Penguji 1 : ${selectedPenguji1?.name ?? 'Belum Di-plot'}`,
    `• Penguji 2 : ${selectedPenguji2?.name ?? 'Belum Di-plot'}`,
    `• Pembimbing 1 : ${selectedP1?.name ?? 'Belum Di-plot'}`,
    `• Pembimbing 2 : ${selectedP2?.name ?? 'Belum Di-plot'}`,
    ``,
    `Terima kasih atas perhatian dan kesediaan Bapak/Ibu.`,
  ].join('\n');

  const handleCopyWhatsappText = async () => {
    if (!selectedExam.schedule.isScheduled) return;
    let copied = false;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(whatsappInvitationText);
        copied = true;
      } catch {
        copied = false;
      }
    }
    if (!copied) {
      const textarea = document.createElement('textarea');
      textarea.value = whatsappInvitationText;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        copied = document.execCommand('copy');
      } finally {
        document.body.removeChild(textarea);
      }
    }
    if (copied) {
      setWaCopied(true);
      window.setTimeout(() => setWaCopied(false), 2500);
      showToast(
        'Undangan WhatsApp Disalin',
        'Teks undangan siap ditempel ke grup atau pesan WhatsApp.'
      );
    } else {
      showToast(
        'Gagal Menyalin Otomatis',
        'Silakan pilih dan salin teks dari kotak pratinjau di atas secara manual.',
        'warning'
      );
    }
  };

  const countSemua = sidangExams.length;
  const countTugasSaya = sidangExams.filter(
    (item) => item.schedule.paniteraId === activePaniteraId
  ).length;
  const countSedangBerjalan = sidangExams.filter((item) =>
    isExamInProgress(item, examTimers[item.id])
  ).length;
  const countSelesaiDinilai = sidangExams.filter((item) => isExamFullyGraded(item)).length;
  const countBelumTerjadwal = sidangExams.filter((item) => !item.schedule.isScheduled).length;

  const availableClasses = Array.from(
    new Set(sidangExams.map((item) => (item.student.kelas || 'Reguler').trim()).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b, 'id'));

  useEffect(() => {
    if (classFilter !== 'semua' && !availableClasses.includes(classFilter)) {
      setClassFilter('semua');
    }
  }, [classFilter, availableClasses]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredExams = sidangExams.filter((item) => {
    const matchesStatus =
      statusFilter === 'semua'
        ? true
        : statusFilter === 'tugas_saya'
          ? item.schedule.paniteraId === activePaniteraId
          : statusFilter === 'sedang_berjalan'
            ? isExamInProgress(item, examTimers[item.id])
            : statusFilter === 'selesai_dinilai'
              ? isExamFullyGraded(item)
              : !item.schedule.isScheduled;

    const matchesClass =
      classFilter === 'semua' ? true : item.student.kelas === classFilter;

    const matchesSearch =
      normalizedQuery === ''
        ? true
        : item.student.name.toLowerCase().includes(normalizedQuery) ||
          item.student.nim.toLowerCase().includes(normalizedQuery);

    const matchesDate =
      dateFilter === ''
        ? true
        : item.schedule.isScheduled && item.schedule.date === dateFilter;

    return matchesStatus && matchesClass && matchesSearch && matchesDate;
  });

  useEffect(() => {
    setCurrentPage(1);
  }, [activeSidangTab, statusFilter, classFilter, searchQuery, dateFilter, rowsPerPage]);

  const totalFilteredCount = filteredExams.length;
  const totalPages = Math.max(1, Math.ceil(totalFilteredCount / rowsPerPage));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const pageStartIndex = (safeCurrentPage - 1) * rowsPerPage;
  const pageEndIndex = Math.min(pageStartIndex + rowsPerPage, totalFilteredCount);
  const pagedExams = filteredExams.slice(pageStartIndex, pageStartIndex + rowsPerPage);

  const filterButtons: { id: StatusFilter; label: string; count: number }[] = [
    { id: 'semua', label: 'Semua Jadwal', count: countSemua },
    { id: 'tugas_saya', label: 'Tugas Saya', count: countTugasSaya },
    { id: 'sedang_berjalan', label: 'Sedang Berjalan', count: countSedangBerjalan },
    { id: 'selesai_dinilai', label: 'Sudah Selesai', count: countSelesaiDinilai },
    { id: 'belum_terjadwal', label: 'Belum Terjadwal', count: countBelumTerjadwal },
  ];

  const handleExportExcel = () => {
    const exportSource = filteredExams;
    if (exportSource.length === 0) {
      showToast(
        'Tidak Ada Data untuk Diekspor',
        `Belum ada data mahasiswa pada kelompok ${formatExamTypeLabel(activeSidangTab)} yang sesuai filter saat ini.`,
        'warning'
      );
      return;
    }

    const isProposalGroup = activeSidangTab === 'Proposal';
    const headers = isProposalGroup
      ? [
          'No',
          'Nama Mahasiswa',
          'NIM',
          'Program Studi',
          'Kelas',
          'Semester',
          'Tahun Akademik',
          'Judul Skripsi',
          'Status Jadwal',
          'Tanggal Sidang',
          'Jam Sidang',
          'Ruangan',
          'Panitera Bertugas',
          'Nomor Berita Acara',
          'Pembimbing 1',
          'Pembimbing 2',
          'Ketua Penguji',
          'Penguji 1',
          'Penguji 2',
          'Status Naskah Word',
          'Keputusan Sidang Proposal',
          'Batas Revisi (Hari)',
          'Status Evaluasi',
        ]
      : [
          'No',
          'Nama Mahasiswa',
          'NIM',
          'Program Studi',
          'Kelas',
          'Semester',
          'Tahun Akademik',
          'Judul Skripsi',
          'Status Jadwal',
          'Tanggal Sidang',
          'Jam Sidang',
          'Ruangan',
          'Panitera Bertugas',
          'Nomor Berita Acara',
          'Pembimbing 1',
          'Nilai Pembimbing 1',
          'Pembimbing 2',
          'Nilai Pembimbing 2',
          'Rata-rata Bimbingan (N.A)',
          'Bobot Bimbingan (40%)',
          'Ketua Penguji',
          'Nilai Ketua Penguji',
          'Penguji 1',
          'Nilai Penguji 1',
          'Penguji 2',
          'Nilai Penguji 2',
          'Rata-rata Ujian Skripsi (N.B)',
          'Bobot Ujian Skripsi (60%)',
          'Nilai Integrasi — Nilai Akhir',
          'Nilai Absolut',
          'Nilai Mutu',
          'Predikat',
          'Status Kelulusan',
          'Status Penilaian',
        ];

    const rows = exportSource.map((item, idx) => {
      const p1 = findLecturer(lecturers, item.pembimbing1Id);
      const p2 = findLecturer(lecturers, item.pembimbing2Id);
      const ketua = findLecturer(lecturers, item.ketuaPengujiId);
      const peng1 = findLecturer(lecturers, item.penguji1Id);
      const peng2 = findLecturer(lecturers, item.penguji2Id);
      const pan = item.schedule.paniteraId
        ? paniteras.find((p) => p.id === item.schedule.paniteraId)
        : undefined;
      const statusJadwal = item.schedule.isScheduled ? 'Terjadwal' : 'Belum Terjadwal';
      const tanggalSidang = item.schedule.isScheduled
        ? formatIndonesianDate(item.schedule.date)
        : '-';
      const jamSidang = item.schedule.isScheduled ? item.schedule.time : '-';
      const ruangan = item.schedule.isScheduled ? item.schedule.room : '-';
      const baNum = item.schedule.beritaAcaraNumber || '-';
      const fullyGraded = isExamFullyGraded(item);

      if (isProposalGroup) {
        const ketuaProp = item.examinerEvaluations.ketuaPenguji.proposal;
        const p1Prop = item.examinerEvaluations.penguji1.proposal;
        const p2Prop = item.examinerEvaluations.penguji2.proposal;
        const rawDecision = ketuaProp.status || p1Prop.status || p2Prop.status;
        const decisionText = rawDecision
          ? formatOfficialOutcomeLabel(rawDecision)
          : 'Belum Ditentukan';
        const revDays =
          ketuaProp.revisionDays ?? p1Prop.revisionDays ?? p2Prop.revisionDays ?? 14;
        return [
          String(idx + 1),
          item.student.name,
          item.student.nim,
          item.student.prodi,
          item.student.kelas,
          item.student.semester,
          item.student.academicYear,
          item.student.thesisTitle,
          statusJadwal,
          tanggalSidang,
          jamSidang,
          ruangan,
          pan?.name ?? 'Belum Di-plot',
          baNum,
          p1?.name ?? 'Belum Di-plot',
          p2?.name ?? 'Belum Di-plot',
          ketua?.name ?? 'Belum Di-plot',
          peng1?.name ?? 'Belum Di-plot',
          peng2?.name ?? 'Belum Di-plot',
          item.manuscript.uploaded ? item.manuscript.fileName || 'Terunggah' : 'Belum Unggah',
          decisionText,
          String(revDays),
          fullyGraded ? 'Sudah Selesai Dinilai' : 'Dalam Proses',
        ];
      }

      const gAvg = computeGuidanceAverage(item);
      const gWeighted = computeWeightedGuidance(gAvg);
      const eAvg = computeExaminerAverage(item);
      const eWeighted = computeWeightedExaminer(eAvg);
      const fScore = computeSkripsiFinalScore(item);
      const grade = convertScoreToGrade(fScore, item.student.kelas);
      const ketuaSkrip = item.examinerEvaluations.ketuaPenguji.skripsi;
      const p1Skrip = item.examinerEvaluations.penguji1.skripsi;
      const p2Skrip = item.examinerEvaluations.penguji2.skripsi;
      const rawStatus = ketuaSkrip.status || p1Skrip.status || p2Skrip.status;
      const statusKelulusan = rawStatus
        ? formatOfficialOutcomeLabel(rawStatus)
        : 'Belum Ditentukan';

      return [
        String(idx + 1),
        item.student.name,
        item.student.nim,
        item.student.prodi,
        item.student.kelas,
        item.student.semester,
        item.student.academicYear,
        item.student.thesisTitle,
        statusJadwal,
        tanggalSidang,
        jamSidang,
        ruangan,
        pan?.name ?? 'Belum Di-plot',
        baNum,
        p1?.name ?? 'Belum Di-plot',
        item.guidanceScores.pembimbing1.submitted && item.guidanceScores.pembimbing1.score !== null
          ? String(item.guidanceScores.pembimbing1.score)
          : '-',
        p2?.name ?? 'Belum Di-plot',
        item.guidanceScores.pembimbing2.submitted && item.guidanceScores.pembimbing2.score !== null
          ? String(item.guidanceScores.pembimbing2.score)
          : '-',
        gAvg !== null ? String(gAvg) : '-',
        gWeighted !== null ? String(gWeighted) : '-',
        ketua?.name ?? 'Belum Di-plot',
        ketuaSkrip.submitted && ketuaSkrip.examScore !== null ? String(ketuaSkrip.examScore) : '-',
        peng1?.name ?? 'Belum Di-plot',
        p1Skrip.submitted && p1Skrip.examScore !== null ? String(p1Skrip.examScore) : '-',
        peng2?.name ?? 'Belum Di-plot',
        p2Skrip.submitted && p2Skrip.examScore !== null ? String(p2Skrip.examScore) : '-',
        eAvg !== null ? String(eAvg) : '-',
        eWeighted !== null ? String(eWeighted) : '-',
        fScore !== null ? String(fScore) : '-',
        grade.lambang,
        grade.angkaMutu,
        grade.predicate,
        statusKelulusan,
        fullyGraded ? 'Sudah Selesai Dinilai' : 'Dalam Proses',
      ];
    });

    const worksheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    worksheet['!cols'] = headers.map((header, colIdx) => {
      const maxLen = Math.max(
        header.length,
        ...rows.map((row) => (row[colIdx] || '').length)
      );
      return { wch: Math.min(Math.max(maxLen + 3, 14), 48) };
    });

    const sheetName = isProposalGroup ? 'Sidang Proposal' : 'Sidang Hasil';
    const fileName = isProposalGroup
      ? 'Data_Sidang_Proposal_E-XPOSE.xlsx'
      : 'Data_Sidang_Hasil_Skripsi_E-XPOSE.xlsx';

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
    XLSX.writeFile(workbook, fileName);

    showToast(
      'Ekspor Excel Berhasil',
      `${exportSource.length} data mahasiswa ${formatExamTypeLabel(activeSidangTab)} berhasil diunduh ke file ${fileName}.`
    );
  };

  const visibleAssistSlots = isProposal
    ? ASSIST_SLOTS.filter((s) => s.kind === 'examiner')
    : ASSIST_SLOTS;

  const paniteraSignatureSection = (
    <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
      <div className="flex items-start gap-3 pb-3 border-b border-slate-200">
        <div className="w-10 h-10 rounded-lg bg-[#0F172A] text-white flex items-center justify-center shrink-0">
          <PenTool className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <h3 className="text-lg sm:text-xl font-bold text-[#0F172A]">
            Tanda Tangan Digital Akun Panitera
          </h3>
          <p className="text-sm text-slate-600 mt-0.5">
            Arsip TTD digital akun <strong>{activePanitera.name}</strong> (NIP.{' '}
            <span className="font-mono-tabular">{activePanitera.nip}</span>). Pada{' '}
            <strong>Kartu Peserta Sidang</strong>, hanya nama Panitera yang ditampilkan di bagian bawah kartu tanpa NIP maupun kotak TTD.
          </p>
        </div>
      </div>

      <SignaturePad
        key={activePanitera.id}
        formKey={`panitera-${activePanitera.id}`}
        signerName={activePanitera.name}
        signerNip={activePanitera.nip}
        signed={Boolean(userSignatures[activePanitera.nip])}
        signatureMode={userSignatures[activePanitera.nip]?.signatureMode ?? null}
        signatureDataUrl={userSignatures[activePanitera.nip]?.signatureDataUrl ?? null}
        onChange={(payload) => {
          if (!payload.signed) {
            clearUserSignature(activePanitera.nip);
          }
        }}
      />
    </section>
  );

  return (
    <div className="space-y-6">
      {/* Daftar Seluruh Jadwal Sidang & Status Tugas Panitera */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div>
            <div className="text-sm font-bold text-[#0284C7]">
              Panel Panitera Sidang · {activePanitera.name} (NIP. {activePanitera.nip})
            </div>
            <h2 className="text-xl font-bold text-[#0F172A]">
              Daftar Jadwal Sidang &amp; Pelaksanaan ({formatExamTypeLabel(activeSidangTab)})
            </h2>
            <p className="text-base text-slate-600">
              Jadwal dan plotting Panitera/Penguji ditetapkan oleh <strong>Admin</strong>. Anda dapat memantau semua jadwal dan <strong>hanya dapat mengedit timer, bantu input nilai, serta Berita Acara</strong> untuk peserta yang di-plot kepada Anda.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="flex items-center gap-2 bg-[#F8FAFC] border border-slate-300 rounded-lg px-3 py-1.5 min-h-[46px]">
              <label
                htmlFor="panitera-rows-per-page"
                className="text-xs sm:text-sm font-bold text-[#0F172A] whitespace-nowrap"
              >
                Tampilkan:
              </label>
              <select
                id="panitera-rows-per-page"
                aria-label="Jumlah baris per halaman"
                value={rowsPerPage}
                onChange={(e) => setRowsPerPage(Number(e.target.value) as PageSizeOption)}
                className="min-h-[34px] px-2.5 py-1 bg-white border border-slate-300 rounded-md text-sm font-mono-tabular font-bold text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7] cursor-pointer"
              >
                {PAGE_SIZE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt} baris
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[46px] rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm sm:text-base font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            >
              <FileSpreadsheet className="w-5 h-5 shrink-0" />
              <span>Ekspor Excel</span>
            </button>
          </div>
        </div>

        {/* Filter Status, Pencarian & Kelas */}
        <div className="space-y-3.5 mb-5">
          <div
            className="flex flex-wrap items-center gap-2"
            role="group"
            aria-label="Filter Status Mahasiswa"
          >
            {filterButtons.map((btn) => {
              const isActive = statusFilter === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setStatusFilter(btn.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-full text-sm font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-[#0284C7] border-[#0369A1] text-white shadow-xs'
                      : 'bg-[#F8FAFC] border-slate-300 text-[#0F172A] hover:bg-slate-100'
                  }`}
                >
                  <span>{btn.label}</span>
                  <span
                    className={`font-mono-tabular px-2 py-0.5 rounded-full text-xs font-bold ${
                      isActive ? 'bg-white/20 text-white' : 'bg-slate-200 text-[#0F172A]'
                    }`}
                  >
                    {btn.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end gap-3 bg-[#F8FAFC] border border-slate-200 rounded-lg p-3.5">
            <div className="flex-1">
              <label
                htmlFor="panitera-search-student"
                className="block text-sm font-bold text-[#0F172A] mb-1"
              >
                Cari Mahasiswa
              </label>
              <div className="relative">
                <Search className="w-5 h-5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="panitera-search-student"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari Nama atau NIM..."
                  className="w-full min-h-[44px] pl-10 pr-4 py-2 bg-white border border-slate-300 rounded-lg text-base text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-end gap-2.5">
              <div>
                <label
                  htmlFor="panitera-filter-kelas"
                  className="block text-sm font-bold text-[#0F172A] mb-1"
                >
                  Filter Kelas
                </label>
                <SearchableSelect
                  id="panitera-filter-kelas"
                  compact
                  showSelectedSublabel={false}
                  className="w-full sm:w-56"
                  value={classFilter}
                  onChange={setClassFilter}
                  emptyOptionLabel={`Semua Kelas (${sidangExams.length})`}
                  clearValue="semua"
                  allowClear
                  options={availableClasses.map((cls) => ({
                    value: cls,
                    label: `${cls} (${sidangExams.filter((item) => item.student.kelas === cls).length})`,
                    keywords: cls,
                  }))}
                />
              </div>

              <div>
                <label
                  htmlFor="panitera-filter-date"
                  className="block text-sm font-bold text-[#0F172A] mb-1"
                >
                  Filter Tanggal
                </label>
                <input
                  id="panitera-filter-date"
                  type="date"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  className="w-full sm:w-48 min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-base text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setClassFilter('semua');
                  setDateFilter('');
                }}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[44px] rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-sm font-bold text-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span>Reset</span>
              </button>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-200 text-sm font-bold text-[#0F172A]">
                <th className="py-3 px-4">Mahasiswa &amp; NIM</th>
                <th className="py-3 px-4">Panitera Bertugas</th>
                <th className="py-3 px-4">Jadwal &amp; Ruang</th>
                <th className="py-3 px-4">Tim Pembimbing</th>
                <th className="py-3 px-4">Tim Penguji</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-base">
              {pagedExams.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 px-4 text-center text-base text-slate-600">
                    <div className="font-bold text-[#0F172A] mb-1">
                      Tidak ada data mahasiswa yang sesuai dengan filter saat ini.
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setStatusFilter('semua');
                        setClassFilter('semua');
                        setSearchQuery('');
                        setDateFilter('');
                      }}
                      className="mt-2 inline-flex items-center gap-2 px-4 py-2 min-h-[42px] rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-bold cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Tampilkan Semua Mahasiswa {formatExamTypeLabel(activeSidangTab)}</span>
                    </button>
                  </td>
                </tr>
              ) : (
                pagedExams.map((item) => {
                  const isSelected = item.id === selectedExam.id;
                  const p1 = findLecturer(lecturers, item.pembimbing1Id);
                  const p2 = findLecturer(lecturers, item.pembimbing2Id);
                  const ketua = findLecturer(lecturers, item.ketuaPengujiId);
                  const peng1 = findLecturer(lecturers, item.penguji1Id);
                  const peng2 = findLecturer(lecturers, item.penguji2Id);
                  const rowPan = item.schedule.paniteraId
                    ? paniteras.find((p) => p.id === item.schedule.paniteraId)
                    : undefined;
                  const rowIsMine = item.schedule.paniteraId === activePaniteraId;
                  const fullyGraded = isExamFullyGraded(item);
                  const inProgress = isExamInProgress(item, examTimers[item.id]);

                  return (
                    <tr
                      key={item.id}
                      className={isSelected ? 'bg-sky-50/80' : 'hover:bg-slate-50'}
                    >
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-[#0F172A]">{item.student.name}</div>
                        <div className="font-mono-tabular text-sm text-slate-600">
                          {item.student.nim}
                        </div>
                        <div className="text-xs font-semibold text-slate-600 mt-0.5">
                          Kelas {item.student.kelas} · {item.student.semester} · TA {item.student.academicYear}
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          {fullyGraded ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 border border-emerald-300 text-xs font-bold text-emerald-900">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              <span>Sudah Selesai</span>
                            </span>
                          ) : inProgress ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-100 border border-sky-300 text-xs font-bold text-[#0369A1]">
                              <span className="w-2 h-2 rounded-full bg-[#0284C7] animate-pulse" />
                              <span>Sedang Berjalan</span>
                            </span>
                          ) : item.schedule.isScheduled ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-xs font-bold text-[#0369A1]">
                              <Calendar className="w-3.5 h-3.5 shrink-0" />
                              <span>Terjadwal</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-xs font-bold text-amber-900">
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                              <span>Belum Terjadwal</span>
                            </span>
                          )}
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-bold ${
                              item.manuscript.uploaded
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                                : 'bg-amber-50 border-amber-300 text-amber-900'
                            }`}
                          >
                            {item.manuscript.uploaded ? 'Word: Terunggah' : 'Word: Belum'}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-sm">
                        {rowIsMine ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-100 border border-emerald-300 text-xs font-bold text-emerald-900">
                            <UserCheck className="w-3.5 h-3.5 shrink-0" />
                            <span>Tugas Anda</span>
                          </span>
                        ) : rowPan ? (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 border border-slate-300 text-xs font-bold text-slate-700">
                              <Lock className="w-3 h-3 shrink-0" />
                              <span>Panitera Lain</span>
                            </span>
                            <div className="text-xs font-semibold text-slate-700">{rowPan.name}</div>
                          </div>
                        ) : (
                          <span className="text-xs font-semibold text-amber-800 italic">
                            Belum Di-plot Admin
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        {item.schedule.isScheduled ? (
                          <div>
                            <div className="font-medium text-[#0F172A]">
                              {formatIndonesianDate(item.schedule.date)}
                            </div>
                            <div className="text-sm text-slate-600 font-mono-tabular">
                              {item.schedule.time} · {item.schedule.room}
                            </div>
                          </div>
                        ) : (
                          <span className="text-sm font-semibold text-[#B45309]">
                            Belum Dijadwalkan
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-sm">
                        <div className="text-[#0F172A]">
                          <strong>P1:</strong>{' '}
                          {p1 ? p1.name : <span className="text-slate-500 italic">Belum Di-plot</span>}
                        </div>
                        <div className="text-slate-700">
                          <strong>P2:</strong>{' '}
                          {p2 ? p2.name : <span className="text-slate-500 italic">Belum Di-plot</span>}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-sm">
                        <div className="text-[#0F172A]">
                          <strong>Ketua:</strong>{' '}
                          {ketua ? (
                            ketua.name
                          ) : (
                            <span className="text-slate-500 italic">Belum Di-plot</span>
                          )}
                        </div>
                        <div className="text-slate-700">
                          <strong>P1:</strong>{' '}
                          {peng1 ? (
                            peng1.name
                          ) : (
                            <span className="text-slate-500 italic">Belum Di-plot</span>
                          )}
                        </div>
                        <div className="text-slate-700">
                          <strong>P2:</strong>{' '}
                          {peng2 ? (
                            peng2.name
                          ) : (
                            <span className="text-slate-500 italic">Belum Di-plot</span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedExamId(item.id)}
                          className={`px-4 py-2 min-h-[42px] rounded-lg text-sm font-bold transition-colors whitespace-nowrap cursor-pointer ${
                            isSelected
                              ? 'bg-[#0F172A] text-white'
                              : 'bg-white border border-slate-300 text-[#0F172A] hover:bg-slate-100'
                          }`}
                        >
                          {isSelected ? 'Sedang Dipilih' : 'Kelola / Pantau'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Informasi Rentang Data & Navigasi Halaman */}
        {totalFilteredCount > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-4 mt-2 border-t border-slate-200">
            <div className="text-sm text-slate-700 font-mono-tabular">
              Menampilkan <strong>{pageStartIndex + 1}</strong>–<strong>{pageEndIndex}</strong> dari{' '}
              <strong>{totalFilteredCount}</strong> peserta · Halaman{' '}
              <strong>{safeCurrentPage}</strong> dari <strong>{totalPages}</strong> (maks.{' '}
              {rowsPerPage} baris/halaman)
            </div>

            {totalPages > 1 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safeCurrentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-white hover:bg-slate-100 disabled:opacity-50 border border-slate-300 text-sm font-bold text-[#0F172A] cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Sebelumnya</span>
                </button>
                <button
                  type="button"
                  disabled={safeCurrentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-white hover:bg-slate-100 disabled:opacity-50 border border-slate-300 text-sm font-bold text-[#0F172A] cursor-pointer disabled:cursor-not-allowed"
                >
                  <span>Berikutnya</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {sidangExams.length === 0 ? (
        <>
          <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 shadow-xs text-center space-y-2">
            <h3 className="text-lg font-bold text-[#0F172A]">
              Belum Ada Mahasiswa pada Kelompok {formatExamTypeLabel(activeSidangTab)}
            </h3>
            <p className="text-base text-slate-600 max-w-2xl mx-auto">
              Data mahasiswa akan muncul di tab ini secara otomatis setelah mahasiswa mendaftar atau dijadwalkan oleh Admin.
            </p>
          </section>
          {paniteraSignatureSection}
        </>
      ) : (
        <>
          {/* Banner Peringatan Akses Jika Bukan Tugas Panitera Aktif */}
          {!isAssignedToMe && (
            <div className="bg-amber-50 border-2 border-amber-300 rounded-xl p-4 sm:p-5 flex items-start gap-3 text-amber-950">
              <Lock className="w-6 h-6 text-amber-700 shrink-0 mt-0.5" />
              <div className="text-sm sm:text-base leading-relaxed">
                <strong>Mode Hanya Pantau (Read-Only):</strong> Peserta{' '}
                <strong>{selectedExam.student.name}</strong> saat ini{' '}
                {assignedPanitera ? (
                  <>
                    di-plot oleh Admin kepada <strong>{assignedPanitera.name}</strong>
                  </>
                ) : (
                  <>belum di-plot ke Panitera mana pun oleh Admin</>
                )}
                . Anda tetap dapat melihat jadwal lengkapnya, tetapi kontrol <strong>Timer Sidang</strong>, <strong>Bantu Input Nilai</strong>, dan <strong>Nomor Berita Acara</strong> hanya aktif bagi Panitera yang di-plot.
              </div>
            </div>
          )}

          {/* Timer Sidang Tersinkronisasi */}
          <ExamTimerBanner
            exam={selectedExam}
            canControl={isAssignedToMe && selectedExam.schedule.isScheduled}
            roleLabel={
              isAssignedToMe
                ? `Panitera Bertugas (${activePanitera.name})`
                : 'Panitera (Mode Pantau Saja)'
            }
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* KOLOM KIRI: INFO JADWAL READ-ONLY & BANTU INPUT NILAI */}
            <div className="lg:col-span-7 space-y-6">
              {/* Card 1: Informasi Jadwal & Plotting (Hanya Lihat — Ditetapkan oleh Admin) */}
              <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 shadow-xs space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-[#0F172A] text-white flex items-center justify-center font-bold text-lg shrink-0">
                      1
                    </div>
                    <div>
                      <h3 className="text-xl font-bold text-[#0F172A]">
                        Jadwal &amp; Plotting Tim Sidang (Dari Admin)
                      </h3>
                      <p className="text-sm text-slate-600">
                        Penetapan jadwal, Panitera bertugas, Pembimbing, dan Penguji dikelola melalui menu Admin
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 border border-slate-300 text-xs font-bold text-slate-700 shrink-0">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Hanya Lihat</span>
                  </span>
                </div>

                {/* Informasi Mahasiswa Terpilih */}
                <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-4">
                  <div className="text-sm font-bold text-slate-600">
                    Peserta Terpilih ({formatExamTypeLabel(selectedExam.examType)}):
                  </div>
                  <div className="text-lg font-bold text-[#0F172A] mt-0.5">
                    {selectedExam.student.name} ·{' '}
                    <span className="font-mono-tabular text-[#0284C7]">
                      {selectedExam.student.nim}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-slate-600 mt-0.5">
                    {selectedExam.student.prodi} · Kelas {selectedExam.student.kelas} · {selectedExam.student.semester} · TA {selectedExam.student.academicYear}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-700 mt-1">
                    <span className="inline-flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                      <span>WhatsApp:</span>
                      <strong className="font-mono-tabular">
                        {selectedExam.student.whatsappNumber || 'Belum diisi'}
                      </strong>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Mail className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                      <span>Email:</span>
                      <strong>{selectedExam.student.email || 'Belum diisi'}</strong>
                    </span>
                  </div>
                  <p className="text-base text-slate-700 mt-1">
                    Judul Skripsi: &ldquo;{selectedExam.student.thesisTitle}&rdquo;
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-3.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500">
                      <Calendar className="w-4 h-4 text-[#0284C7]" />
                      <span>Tanggal &amp; Jam Sidang</span>
                    </div>
                    <div className="font-bold text-[#0F172A] mt-1">
                      {selectedExam.schedule.isScheduled
                        ? `${formatIndonesianDate(selectedExam.schedule.date)} · ${selectedExam.schedule.time}`
                        : 'Belum Dijadwalkan Admin'}
                    </div>
                  </div>

                  <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-3.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500">
                      <MapPin className="w-4 h-4 text-[#0284C7]" />
                      <span>Ruangan &amp; Panitera Bertugas</span>
                    </div>
                    <div className="font-bold text-[#0F172A] mt-1">
                      {selectedExam.schedule.isScheduled ? selectedExam.schedule.room : '-'}
                    </div>
                    <div className="text-xs font-semibold text-[#0284C7] mt-0.5">
                      Panitera: {assignedPanitera?.name ?? 'Belum Di-plot'}
                    </div>
                  </div>
                </div>

                {selectedExam.schedule.zoomLink && (
                  <div className="bg-sky-50/70 border border-sky-200 rounded-lg p-3 text-sm flex items-center gap-2">
                    <Video className="w-4 h-4 text-[#0284C7] shrink-0" />
                    <span className="font-semibold text-[#0F172A]">Zoom:</span>
                    <a
                      href={selectedExam.schedule.zoomLink}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#0284C7] underline break-all"
                    >
                      {selectedExam.schedule.zoomLink}
                    </a>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-3.5 space-y-1.5 text-sm">
                    <div className="flex items-center gap-1.5 font-bold text-[#0F172A] border-b border-slate-200 pb-1.5">
                      <Users className="w-4 h-4 text-[#0F172A]" />
                      <span>Tim Dosen Pembimbing</span>
                    </div>
                    <div>
                      <strong>Pembimbing 1:</strong> {selectedP1?.name ?? 'Belum Di-plot'}
                    </div>
                    <div>
                      <strong>Pembimbing 2:</strong> {selectedP2?.name ?? 'Belum Di-plot'}
                    </div>
                  </div>

                  <div className="bg-sky-50/60 border border-sky-200 rounded-lg p-3.5 space-y-1.5 text-sm">
                    <div className="flex items-center gap-1.5 font-bold text-[#0284C7] border-b border-sky-200 pb-1.5">
                      <ClipboardCheck className="w-4 h-4 text-[#0284C7]" />
                      <span>Tim Dewan Penguji</span>
                    </div>
                    <div>
                      <strong>Ketua Penguji:</strong> {selectedKetua?.name ?? 'Belum Di-plot'}
                    </div>
                    <div>
                      <strong>Penguji 1:</strong> {selectedPenguji1?.name ?? 'Belum Di-plot'}
                    </div>
                    <div>
                      <strong>Penguji 2:</strong> {selectedPenguji2?.name ?? 'Belum Di-plot'}
                    </div>
                  </div>
                </div>

                {/* Status Berkas Naskah Word Mahasiswa (Read-Only Real-Time) */}
                <div
                  className={`rounded-lg border p-3.5 text-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 ${
                    selectedExam.manuscript.uploaded
                      ? 'bg-emerald-50/70 border-emerald-300 text-emerald-950'
                      : 'bg-amber-50/70 border-amber-300 text-amber-950'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold uppercase tracking-wide">
                      Status Berkas Naskah Word Mahasiswa (Tahap 2)
                    </div>
                    <div className="font-mono-tabular text-xs sm:text-sm font-semibold truncate mt-0.5">
                      {selectedExam.manuscript.uploaded
                        ? `${selectedExam.manuscript.fileName} (${selectedExam.manuscript.fileSize})`
                        : 'Mahasiswa belum mengunggah file Word (.doc / .docx)'}
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-md text-xs font-bold shrink-0 ${
                      selectedExam.manuscript.uploaded
                        ? 'bg-emerald-700 text-white'
                        : 'bg-amber-600 text-white'
                    }`}
                  >
                    {selectedExam.manuscript.uploaded ? 'Terunggah' : 'Belum Unggah'}
                  </span>
                </div>
              </section>

              {/* Card 2: Lihat & Bantu Input Nilai Penguji dan Pembimbing */}
              <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 shadow-xs space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-200">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-[#0284C7] text-white flex items-center justify-center font-bold text-lg shrink-0">
                      2
                    </div>
                    <div>
                      <h3 className="text-xl font-bold text-[#0F172A]">
                        Pantau &amp; Bantu Input Nilai Pembimbing / Penguji
                      </h3>
                      <p className="text-sm text-slate-600">
                        {isAssignedToMe
                          ? 'Anda dapat melihat seluruh nilai dan membantu menginput nilai apabila Pembimbing/Penguji berhalangan.'
                          : 'Hanya Panitera yang bertugas pada peserta ini yang dapat membantu menginputkan nilai.'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Pemilih Slot Penilai */}
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
                  {visibleAssistSlots.map(({ slot, kind, label }) => {
                    const isActive = assistSlot === slot;
                    let scoreDisplay = '-';
                    let isDone = false;
                    let assisted = false;

                    if (kind === 'supervisor') {
                      const gEv = selectedExam.guidanceScores[slot as SupervisorSlot];
                      isDone = gEv.submitted;
                      assisted = Boolean(gEv.assistedByPanitera);
                      scoreDisplay = gEv.submitted && gEv.score !== null ? String(gEv.score) : 'Belum';
                    } else if (isProposal) {
                      const pEv = selectedExam.examinerEvaluations[slot as ExaminerSlot].proposal;
                      isDone = pEv.submitted;
                      assisted = Boolean(pEv.assistedByPanitera);
                      scoreDisplay = pEv.submitted ? 'Selesai' : 'Belum';
                    } else {
                      const sEv = selectedExam.examinerEvaluations[slot as ExaminerSlot].skripsi;
                      isDone = sEv.submitted;
                      assisted = Boolean(sEv.assistedByPanitera);
                      scoreDisplay =
                        sEv.submitted && sEv.examScore !== null ? String(sEv.examScore) : 'Belum';
                    }

                    return (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => setAssistSlot(slot)}
                        className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                          isActive
                            ? 'bg-[#0F172A] border-[#0F172A] text-white shadow-xs'
                            : isDone
                              ? 'bg-emerald-50/70 border-emerald-300 text-[#0F172A] hover:bg-emerald-50'
                              : 'bg-[#F8FAFC] border-slate-300 text-[#0F172A] hover:bg-slate-100'
                        }`}
                      >
                        <div className="text-[11px] font-bold opacity-85 truncate">{label}</div>
                        <div className="font-mono-tabular text-base font-extrabold mt-0.5">
                          {scoreDisplay}
                        </div>
                        {assisted && (
                          <div
                            className={`text-[10px] font-bold mt-0.5 ${
                              isActive ? 'text-sky-300' : 'text-[#0284C7]'
                            }`}
                          >
                            Dibantu Panitera
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Form Bantu Input Nilai (Sama Persis dengan Form Dosen) */}
                <form
                  onSubmit={handleSaveAssistedScore}
                  className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 sm:p-5 space-y-5"
                >
                  {(() => {
                    const currentAssistSlotMeta = ASSIST_SLOTS.find((s) => s.slot === assistSlot);
                    const slotLabel = currentAssistSlotMeta?.label ?? 'Penilai';
                    const slotLecturerName =
                      assistSlot === 'pembimbing1'
                        ? (selectedP1?.name ?? 'Belum Di-plot')
                        : assistSlot === 'pembimbing2'
                          ? (selectedP2?.name ?? 'Belum Di-plot')
                          : assistSlot === 'ketuaPenguji'
                            ? (selectedKetua?.name ?? 'Belum Di-plot')
                            : assistSlot === 'penguji1'
                              ? (selectedPenguji1?.name ?? 'Belum Di-plot')
                              : (selectedPenguji2?.name ?? 'Belum Di-plot');
                    const isSupervisorAssist =
                      assistSlot === 'pembimbing1' || assistSlot === 'pembimbing2';

                    return (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                          <div className="text-base font-bold text-[#0F172A]">
                            Input / Perbarui: {slotLabel} —{' '}
                            <span className="text-[#0284C7]">{slotLecturerName}</span>
                          </div>
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-600">
                            <ShieldCheck className="w-4 h-4 text-[#0284C7]" />
                            <span>Tanpa Memalsukan TTD Akun Lain</span>
                          </span>
                        </div>

                        {isSupervisorAssist ? (
                          <GuidanceScoringFields
                            student={selectedExam.student}
                            slotLabel={slotLabel}
                            criteria={assistGuidanceCriteria}
                            score={assistGuidanceScore}
                            notes={assistNotes}
                            disabled={!isAssignedToMe}
                            idPrefix="pan-guid"
                            onCriteriaChange={handleAssistGuidanceCriteriaChange}
                            onNotesChange={setAssistNotes}
                          />
                        ) : (
                          <div className="space-y-5">
                            {/* 1. Saran / Masukan Perbaikan & Halaman */}
                            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                              <div className="md:col-span-3">
                                <label
                                  htmlFor="panitera-assist-notes"
                                  className="block text-base font-bold text-[#0F172A] mb-1.5"
                                >
                                  1. Saran / Masukan Perbaikan {formatExamTypeLabel(selectedExam.examType)} ({slotLabel})
                                </label>
                                <textarea
                                  id="panitera-assist-notes"
                                  rows={3}
                                  disabled={!isAssignedToMe}
                                  placeholder={
                                    isProposal
                                      ? 'Tuliskan masukan perbaikan judul, rumusan masalah, metodologi penelitian, atau daftar pustaka...'
                                      : 'Tuliskan saran / masukan perbaikan naskah skripsi...'
                                  }
                                  value={assistNotes}
                                  onChange={(e) => setAssistNotes(e.target.value)}
                                  className="w-full p-3 bg-white border border-slate-300 rounded-lg text-base text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7] disabled:bg-slate-100 disabled:text-slate-700 disabled:cursor-not-allowed"
                                />
                              </div>

                              <div>
                                <label
                                  htmlFor="panitera-assist-pages"
                                  className="block text-base font-bold text-[#0F172A] mb-1.5"
                                >
                                  Halaman Revisi
                                </label>
                                <input
                                  id="panitera-assist-pages"
                                  type="text"
                                  disabled={!isAssignedToMe}
                                  placeholder="Hal. 12, 18–20"
                                  value={assistPages}
                                  onChange={(e) => setAssistPages(e.target.value)}
                                  className="w-full min-h-[46px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-base text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7] disabled:bg-slate-100 disabled:text-slate-700 disabled:cursor-not-allowed"
                                />
                              </div>
                            </div>

                            {/* 2. Form Penilaian Ujian Skripsi (Identik dengan Penguji) */}
                            {!isProposal && (
                              <SkripsiScoringFields
                                slotLabel={slotLabel}
                                slotLecturerName={slotLecturerName}
                                studentClass={selectedExam.student.kelas}
                                rubric={assistSkripRubric}
                                score={assistSkripScore}
                                disabled={!isAssignedToMe}
                                readOnlyBadge={!isAssignedToMe}
                                titlePrefix="2. "
                                idPrefix="pan-skripsi"
                                onTataPenulisanChange={handleAssistTataPenulisanChange}
                                onIsiChange={handleAssistIsiChange}
                                onPresentasiChange={handleAssistPresentasiChange}
                              />
                            )}

                            {/* 3. Status Kelulusan & Batas Revisi */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              <div>
                                <label
                                  htmlFor="panitera-assist-status"
                                  className="block text-sm font-bold text-[#0F172A] mb-1"
                                >
                                  {isProposal
                                    ? '2. Keputusan Sidang Proposal'
                                    : 'Status Kelulusan Ujian Skripsi (Sidang Hasil)'}
                                </label>
                                <SearchableSelect
                                  id="panitera-assist-status"
                                  disabled={!isAssignedToMe}
                                  showSelectedSublabel={false}
                                  value={assistStatus}
                                  onChange={(val) => setAssistStatus(val as ExamOutcomeStatus)}
                                  emptyOptionLabel={
                                    isProposal
                                      ? '-- Pilih Keputusan Sidang Proposal --'
                                      : '-- Pilih Status Kelulusan --'
                                  }
                                  clearValue=""
                                  allowClear={isAssignedToMe}
                                  options={
                                    isProposal
                                      ? [
                                          {
                                            value: 'Diterima (Dapat Diteruskan)',
                                            label: 'DITERIMA (Dapat Diteruskan)',
                                            keywords: 'diterima dapat diteruskan lulus',
                                          },
                                          {
                                            value: 'Ditolak (Tidak Dapat Diteruskan)',
                                            label: 'DITOLAK (Tidak Dapat Diteruskan)',
                                            keywords: 'ditolak tidak dapat diteruskan',
                                          },
                                        ]
                                      : [
                                          {
                                            value: 'Lulus Tanpa Revisi',
                                            label: 'LULUS',
                                            keywords: 'lulus tanpa revisi',
                                          },
                                          {
                                            value: 'Lulus Dengan Revisi',
                                            label: 'LULUS DENGAN PERBAIKAN',
                                            keywords: 'lulus dengan perbaikan revisi',
                                          },
                                          {
                                            value: 'Tidak Lulus',
                                            label: 'TIDAK LULUS',
                                            keywords: 'tidak lulus mengulang',
                                          },
                                        ]
                                  }
                                />
                              </div>

                              <div>
                                <div className="block text-sm font-bold text-[#0F172A] mb-1">
                                  3. Lama Waktu Revisi (Hari Kalender)
                                </div>
                                {isAssistKetua ? (
                                  <div className="flex items-center gap-2.5">
                                    <input
                                      id="panitera-assist-days"
                                      type="number"
                                      min={0}
                                      max={60}
                                      disabled={!isAssignedToMe}
                                      value={assistRevisionDays}
                                      onChange={(e) =>
                                        setAssistRevisionDays(
                                          Math.max(0, Math.min(60, Number(e.target.value) || 0))
                                        )
                                      }
                                      className="w-28 min-h-[46px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-base font-mono-tabular font-bold text-[#0F172A] disabled:bg-slate-100"
                                    />
                                    <span className="text-sm font-semibold text-slate-700">
                                      Hari Kalender
                                    </span>
                                  </div>
                                ) : (
                                  <div className="min-h-[46px] px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-sm font-mono-tabular font-bold text-[#0F172A]">
                                      {ketuaEvalForAssist.submitted
                                        ? `${ketuaRevisionDays} Hari Kalender`
                                        : `${ketuaRevisionDays} Hari Kalender (Default)`}
                                    </span>
                                    <span className="text-xs font-semibold text-slate-600">
                                      Mengikuti Ketua Penguji
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={!isAssignedToMe}
                          className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] rounded-lg bg-[#0284C7] hover:bg-[#0369A1] disabled:bg-slate-300 disabled:text-slate-600 text-white text-base font-bold transition-colors cursor-pointer disabled:cursor-not-allowed"
                        >
                          {isAssignedToMe ? (
                            <>
                              <Save className="w-5 h-5 shrink-0" />
                              <span>Simpan Bantuan Input Nilai ({slotLabel})</span>
                            </>
                          ) : (
                            <>
                              <Lock className="w-5 h-5 shrink-0" />
                              <span>Terkunci (Bukan Jadwal Tugas Anda)</span>
                            </>
                          )}
                        </button>
                      </>
                    );
                  })()}
                </form>
              </section>
            </div>

            {/* KOLOM KANAN: UNDANGAN, BERITA ACARA & TTD PANITERA */}
            <div className="lg:col-span-5 space-y-5">
              {/* Card 3: Cetak Undangan Penguji & Salin Undangan WhatsApp */}
              <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex items-center gap-3 pb-3 border-b border-slate-200">
                  <div className="w-10 h-10 rounded-lg bg-[#0F172A] text-white flex items-center justify-center font-bold text-lg shrink-0">
                    3
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-[#0F172A]">
                      Undangan Sidang Penguji &amp; Pembimbing
                    </h3>
                    <p className="text-sm text-slate-600">
                      Cetak undangan per mahasiswa atau salin teks pengumuman WhatsApp siap tempel
                    </p>
                  </div>
                </div>

                <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-4 space-y-1.5 text-base">
                  <div>
                    <span className="text-slate-600">Mahasiswa: </span>
                    <span className="font-bold text-[#0F172A]">
                      {selectedExam.student.name} ({selectedExam.student.nim})
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-600">Status Jadwal: </span>
                    <span className="font-bold text-[#0F172A]">
                      {selectedExam.schedule.isScheduled
                        ? `${formatIndonesianDate(selectedExam.schedule.date)} · ${selectedExam.schedule.time}`
                        : 'Menunggu Penjadwalan Admin'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!selectedExam.schedule.isScheduled}
                  onClick={() => issueInvitation(selectedExam.id)}
                  className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3.5 min-h-[50px] rounded-lg bg-[#0F172A] hover:bg-slate-800 disabled:bg-slate-300 disabled:text-slate-600 text-white text-base font-bold transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  <Printer className="w-5 h-5 shrink-0" />
                  <span>Cetak Undangan</span>
                </button>

                {/* Salin Undangan WhatsApp */}
                <div className="pt-3 border-t border-slate-200 space-y-3">
                  <div className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
                    <MessageSquare className="w-5 h-5 text-emerald-700 shrink-0" />
                    <span>Salin Undangan WhatsApp</span>
                  </div>
                  <textarea
                    aria-label="Pratinjau teks undangan WhatsApp"
                    readOnly
                    rows={8}
                    value={whatsappInvitationText}
                    className="w-full p-3 bg-[#F8FAFC] border border-slate-300 rounded-lg text-sm text-[#0F172A] leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <button
                    type="button"
                    disabled={!selectedExam.schedule.isScheduled}
                    onClick={handleCopyWhatsappText}
                    className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3.5 min-h-[48px] rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 disabled:text-slate-600 text-white text-base font-bold transition-colors cursor-pointer disabled:cursor-not-allowed"
                  >
                    {waCopied ? (
                      <>
                        <Check className="w-5 h-5 shrink-0" />
                        <span>Teks Undangan Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-5 h-5 shrink-0" />
                        <span>Salin Teks</span>
                      </>
                    )}
                  </button>
                </div>
              </section>

              {/* Card 4: Cetak Berita Acara */}
              <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 shadow-xs">
                <div className="flex items-center gap-3 mb-4 pb-3 border-b border-slate-200">
                  <div
                    className={`w-10 h-10 rounded-lg flex items-center justify-center font-bold text-lg shrink-0 ${
                      baReady ? 'bg-emerald-700 text-white' : 'bg-[#D97706] text-white'
                    }`}
                  >
                    4
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-[#0F172A]">
                      {isProposal
                        ? 'Berita Acara Sidang Proposal'
                        : 'Berita Acara Ujian Skripsi (Sidang Hasil)'}
                    </h3>
                    <p className="text-sm text-slate-600">
                      {isProposal
                        ? 'Aktif otomatis setelah Ketua Penguji, Penguji 1 & Penguji 2 selesai mengisi revisi & keputusan'
                        : 'Aktif otomatis setelah Pembimbing (1 & 2) serta Penguji (Ketua, P1 & P2) selesai menilai'}
                    </p>
                  </div>
                </div>

                {/* Checklist Prasyarat Berita Acara */}
                <ul className="space-y-2.5 mb-5">
                  <li className="flex items-center justify-between gap-2 p-3 rounded-lg bg-[#F8FAFC] border border-slate-200 text-base">
                    <span className="font-medium text-[#0F172A]">1. Pendaftaran Mandiri Mhs</span>
                    <span
                      className={`font-bold text-sm ${
                        selectedExam.isRegistered ? 'text-emerald-800' : 'text-amber-800'
                      }`}
                    >
                      {selectedExam.isRegistered ? 'Terdaftar' : 'Belum'}
                    </span>
                  </li>
                  <li className="flex items-center justify-between gap-2 p-3 rounded-lg bg-[#F8FAFC] border border-slate-200 text-base">
                    <div className="min-w-0">
                      <div className="font-medium text-[#0F172A]">2. Unggah Word Mahasiswa</div>
                      {selectedExam.manuscript.uploaded && selectedExam.manuscript.fileName && (
                        <div className="text-xs font-mono-tabular text-slate-600 truncate">
                          {selectedExam.manuscript.fileName}
                        </div>
                      )}
                    </div>
                    <span
                      className={`font-bold text-sm shrink-0 ${
                        selectedExam.manuscript.uploaded ? 'text-emerald-800' : 'text-amber-800'
                      }`}
                    >
                      {selectedExam.manuscript.uploaded ? 'Terunggah' : 'Belum'}
                    </span>
                  </li>
                  <li className="flex items-center justify-between gap-2 p-3 rounded-lg bg-[#F8FAFC] border border-slate-200 text-base">
                    <span className="font-medium text-[#0F172A]">3. Jadwal &amp; Plotting (Admin)</span>
                    <span
                      className={`font-bold text-sm ${
                        selectedExam.schedule.isScheduled ? 'text-emerald-800' : 'text-amber-800'
                      }`}
                    >
                      {selectedExam.schedule.isScheduled ? 'Lengkap' : 'Belum'}
                    </span>
                  </li>

                  {isProposal ? (
                    <li className="flex items-center justify-between gap-2 p-3 rounded-lg bg-[#F8FAFC] border border-slate-200 text-base">
                      <span className="font-medium text-[#0F172A]">
                        4. Evaluasi Ketua, Penguji 1 &amp; 2
                      </span>
                      <span
                        className={`font-bold text-sm ${
                          pengujiReady ? 'text-emerald-800' : 'text-amber-800'
                        }`}
                      >
                        {pengujiReady ? 'Selesai & Sah' : 'Menunggu Dewan Penguji'}
                      </span>
                    </li>
                  ) : (
                    <>
                      <li className="flex items-center justify-between gap-2 p-3 rounded-lg bg-[#F8FAFC] border border-slate-200 text-base">
                        <span className="font-medium text-[#0F172A]">
                          4. Nilai Pembimbing 1 &amp; 2
                        </span>
                        <span
                          className={`font-bold text-sm ${
                            pembimbingReady ? 'text-emerald-800' : 'text-amber-800'
                          }`}
                        >
                          {pembimbingReady
                            ? `Selesai (Rata: ${guidanceAvg ?? '-'})`
                            : 'Menunggu Pembimbing'}
                        </span>
                      </li>
                      <li className="flex items-center justify-between gap-2 p-3 rounded-lg bg-[#F8FAFC] border border-slate-200 text-base">
                        <span className="font-medium text-[#0F172A]">
                          5. Evaluasi Ketua, Penguji 1 &amp; 2
                        </span>
                        <span
                          className={`font-bold text-sm ${
                            pengujiReady ? 'text-emerald-800' : 'text-amber-800'
                          }`}
                        >
                          {pengujiReady ? 'Selesai & Sah' : 'Menunggu Dewan Penguji'}
                        </span>
                      </li>
                    </>
                  )}
                </ul>

                {/* Indikator Ringkas Kelengkapan Evaluasi & Tanda Tangan */}
                <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-3.5 mb-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-sm font-bold text-[#0F172A]">
                    <span>Kelengkapan Penilaian / Evaluasi:</span>
                    <span className="font-mono-tabular px-2.5 py-0.5 rounded-full bg-slate-200 text-xs">
                      {completedSignersCount}/{requiredSignersTotal} Lengkap
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {signerStatuses.map((st) => (
                      <span
                        key={st.label}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-xs font-bold ${
                          st.ok
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                            : 'bg-amber-50 border-amber-300 text-amber-900'
                        }`}
                      >
                        {st.ok ? (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>{st.label}</span>
                      </span>
                    ))}
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-xs font-bold ${
                        userSignatures[selectedExam.student.nim]?.signatureDataUrl
                          ? 'bg-sky-50 border-sky-300 text-[#0369A1]'
                          : 'bg-slate-100 border-slate-300 text-slate-700'
                      }`}
                      title="Status tanda tangan digital yang diunggah Mahasiswa untuk kolom Berita Acara"
                    >
                      {userSignatures[selectedExam.student.nim]?.signatureDataUrl ? (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>
                        TTD Mahasiswa:{' '}
                        {userSignatures[selectedExam.student.nim]?.signatureDataUrl
                          ? 'Sudah Diunggah'
                          : 'Belum'}
                      </span>
                    </span>
                  </div>
                </div>

                {!isProposal && (guidanceAvg !== null || examinerAvg !== null) && (
                  <div className="bg-sky-50 border border-sky-200 rounded-lg p-4 mb-4 text-base space-y-2">
                    <div className="font-bold text-[#0F172A]">
                      Form Penilaian Tugas Akhir — Integrasi Nilai (Kelas {selectedExam.student.kelas} · 40% + 60%):
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-sm">
                      <div>
                        <div className="text-slate-600">Nilai Pembimbing (40%)</div>
                        <div className="font-mono-tabular font-bold text-lg text-[#0F172A]">
                          {guidanceWeighted40 ?? '-'}
                        </div>
                        <div className="text-xs text-slate-600 font-mono-tabular">
                          Rerata: {guidanceAvg ?? '-'}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-600">Nilai Penguji (60%)</div>
                        <div className="font-mono-tabular font-bold text-lg text-[#0F172A]">
                          {examinerWeighted60 ?? '-'}
                        </div>
                        <div className="text-xs text-slate-600 font-mono-tabular">
                          Rerata: {examinerAvg ?? '-'}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-600">Nilai Integrasi — Nilai Akhir</div>
                        <div className="font-mono-tabular font-bold text-lg text-[#0284C7]">
                          {finalScore ?? '-'}
                        </div>
                        <div className="text-xs font-bold text-emerald-800">
                          {finalGrade.lambang !== '-'
                            ? `${finalGrade.lambang} (Mutlak ${finalGrade.angkaMutu})`
                            : '-'}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Input Wajib Nomor Berita Acara */}
                <div className="mb-4">
                  <label
                    htmlFor="panitera-ba-number"
                    className="block text-base font-bold text-[#0F172A] mb-1.5"
                  >
                    Nomor Berita Acara <span className="text-rose-700">*</span>
                  </label>
                  <input
                    id="panitera-ba-number"
                    type="text"
                    disabled={!isAssignedToMe}
                    placeholder="Contoh: BA/PP.04.03/JTRR/0142/2026"
                    value={selectedExam.schedule.beritaAcaraNumber}
                    onChange={(e) => {
                      updateBeritaAcaraNumber(selectedExam.id, e.target.value);
                      if (e.target.value.trim()) setBaError(null);
                    }}
                    className={`w-full min-h-[46px] px-3.5 py-2.5 bg-white border rounded-lg text-base font-mono-tabular text-[#0F172A] focus:outline-none focus:ring-2 disabled:bg-slate-100 disabled:text-slate-600 disabled:cursor-not-allowed ${
                      baError
                        ? 'border-rose-500 focus:ring-rose-500'
                        : 'border-slate-300 focus:ring-[#0284C7]'
                    }`}
                  />
                  {baError ? (
                    <p role="alert" className="text-sm font-bold text-rose-700 mt-1.5">
                      {baError}
                    </p>
                  ) : (
                    <p className="text-xs text-slate-600 mt-1">
                      {isAssignedToMe
                        ? 'Wajib diisi sebelum mencetak dokumen Berita Acara resmi.'
                        : 'Terkunci karena peserta di-plot ke Panitera lain.'}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  disabled={!baReady || !isAssignedToMe}
                  onClick={handlePrintBeritaAcara}
                  className={`w-full inline-flex items-center justify-center gap-2.5 px-5 py-4 min-h-[54px] rounded-lg text-base font-bold transition-colors ${
                    baReady && isAssignedToMe
                      ? 'bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer shadow-sm'
                      : 'bg-slate-200 text-slate-600 border border-slate-300 cursor-not-allowed'
                  }`}
                >
                  {baReady && isAssignedToMe ? (
                    <>
                      <FileCheck2 className="w-5 h-5 shrink-0" />
                      <span>
                        {isProposal
                          ? 'Cetak Berita Acara Seminar Proposal'
                          : 'Cetak Berita Acara Ujian Skripsi'}
                      </span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-5 h-5 shrink-0" />
                      <span>
                        {!isAssignedToMe
                          ? 'Khusus Panitera Bertugas'
                          : isProposal
                            ? 'Lengkapi Evaluasi Dewan Penguji Terlebih Dahulu'
                            : 'Lengkapi Penilaian Pembimbing & Penguji Terlebih Dahulu'}
                      </span>
                    </>
                  )}
                </button>

                {/* Dokumen Resmi E-XPOSE */}
                <div className="mt-5 pt-4 border-t border-slate-200 space-y-3">
                  <div>
                    <h4 className="text-base font-bold text-[#0F172A]">
                      {isProposal
                        ? 'Dokumen Resmi Seminar Proposal'
                        : 'Dokumen Resmi Ujian Skripsi'}
                    </h4>
                    <p className="text-sm text-slate-600">
                      Pratinjau, cetak, atau unduh PDF resmi berlogo Poltekkes Kemenkes Semarang untuk mahasiswa terpilih.
                    </p>
                  </div>
                  {isProposal ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        disabled={!selectedExam.schedule.isScheduled}
                        onClick={() => openDocumentPreview('kartu', selectedExam.id)}
                        className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 min-h-[46px] rounded-lg bg-[#F8FAFC] hover:bg-sky-50 disabled:bg-slate-100 disabled:text-slate-400 border border-slate-300 text-sm font-bold text-[#0F172A] transition-colors cursor-pointer disabled:cursor-not-allowed"
                      >
                        <FileText className="w-4 h-4 text-[#0284C7] shrink-0" />
                        <span>Kartu Peserta Sidang</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openDocumentPreview('lembar_revisi', selectedExam.id)}
                        className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 min-h-[46px] rounded-lg bg-[#F8FAFC] hover:bg-sky-50 border border-slate-300 text-sm font-bold text-[#0F172A] transition-colors cursor-pointer"
                      >
                        <FileText className="w-4 h-4 text-[#0284C7] shrink-0" />
                        <span>Lembar Revisi &amp; Matriks Perbaikan</span>
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        disabled={!selectedExam.schedule.isScheduled}
                        onClick={() => openDocumentPreview('kartu', selectedExam.id)}
                        className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 min-h-[46px] rounded-lg bg-[#F8FAFC] hover:bg-sky-50 disabled:bg-slate-100 disabled:text-slate-400 border border-slate-300 text-sm font-bold text-[#0F172A] transition-colors cursor-pointer disabled:cursor-not-allowed"
                      >
                        <FileText className="w-4 h-4 text-[#0284C7] shrink-0" />
                        <span>Kartu Peserta Sidang</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openDocumentPreview('form_bimbingan', selectedExam.id)}
                        className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 min-h-[46px] rounded-lg bg-[#F8FAFC] hover:bg-sky-50 border border-slate-300 text-sm font-bold text-[#0F172A] transition-colors cursor-pointer"
                      >
                        <FileText className="w-4 h-4 text-[#0284C7] shrink-0" />
                        <span>Form Penilaian Proses Bimbingan</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openDocumentPreview('integrasi_nilai', selectedExam.id)}
                        className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 min-h-[46px] rounded-lg bg-[#F8FAFC] hover:bg-sky-50 border border-slate-300 text-sm font-bold text-[#0F172A] transition-colors cursor-pointer"
                      >
                        <FileText className="w-4 h-4 text-[#0284C7] shrink-0" />
                        <span>Form Penilaian Tugas Akhir</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openDocumentPreview('form_penilaian', selectedExam.id)}
                        className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 min-h-[46px] rounded-lg bg-[#F8FAFC] hover:bg-sky-50 border border-slate-300 text-sm font-bold text-[#0F172A] transition-colors cursor-pointer"
                      >
                        <FileText className="w-4 h-4 text-[#0284C7] shrink-0" />
                        <span>Form Penilaian Penguji</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openDocumentPreview('lembar_revisi', selectedExam.id)}
                        className="sm:col-span-2 inline-flex items-center justify-center gap-2 px-3.5 py-2.5 min-h-[46px] rounded-lg bg-[#F8FAFC] hover:bg-sky-50 border border-slate-300 text-sm font-bold text-[#0F172A] transition-colors cursor-pointer"
                      >
                        <FileText className="w-4 h-4 text-[#0284C7] shrink-0" />
                        <span>Lembar Revisi &amp; Matriks Perbaikan</span>
                      </button>
                    </div>
                  )}
                </div>
              </section>

              {/* Tanda Tangan Digital Akun Panitera untuk Kartu Ujian (tepat di bawah Dokumen Resmi) */}
              {paniteraSignatureSection}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
