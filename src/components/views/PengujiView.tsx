import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  FileUp,
  Lock,
  RotateCcw,
  Save,
  Search,
  X,
} from 'lucide-react';
import { useExam } from '../../context/ExamContext';
import { SYSTEM_TITLE } from '../../data/initialData';
import {
  ExaminerSlot,
  ExamOutcomeStatus,
  ExamRecord,
  SignatureMode,
  SkripsiCriteria,
  SkripsiRubric,
} from '../../types/exam';
import {
  arePengujiComplete,
  computeExaminerAverage,
  computeGuidanceAverage,
  computeSkripsiRubricBreakdown,
  computeWeightedExaminer,
  computeWeightedGuidance,
  convertScoreToGrade,
  downloadWordDocument,
  findLecturer,
  formatExamTypeLabel,
  formatIndonesianDate,
  resolveExaminerRubric,
} from '../../utils/pdfUtils';
import { getExamRealtimePhase, sortExamsRealtime } from '../../utils/scheduleUtils';
import { AgendaAndConversionPanel } from '../AgendaAndConversionPanel';
import { ExamTimerBanner } from '../ExamTimerBanner';
import { SearchableSelect } from '../SearchableSelect';
import { SignaturePad } from '../SignaturePad';
import { SkripsiScoringFields } from '../SkripsiScoringFields';

const EXAMINER_SLOTS: { slot: ExaminerSlot; label: string }[] = [
  { slot: 'ketuaPenguji', label: 'Ketua Penguji' },
  { slot: 'penguji1', label: 'Penguji 1' },
  { slot: 'penguji2', label: 'Penguji 2' },
];

export function PengujiView() {
  const { selectedExam } = useExam();
  if (!selectedExam) return null;
  return <PengujiViewInner selectedExam={selectedExam} />;
}

function PengujiViewInner({ selectedExam }: { selectedExam: ExamRecord }) {
  const {
    exams,
    lecturers,
    setSelectedExamId,
    activePengujiId,
    activeSidangTab,
    examTimers,
    uploadCorrectionFile,
    saveProposalEvaluation,
    saveSkripsiEvaluation,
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
        item.examType === activeSidangTab &&
        item.schedule.isScheduled &&
        (item.ketuaPengujiId === activePengujiId ||
          item.penguji1Id === activePengujiId ||
          item.penguji2Id === activePengujiId)
    ),
    examTimers,
    nowMs
  );
  const currentPenguji = findLecturer(lecturers, activePengujiId);
  const activeExam = assignedExams.find((item) => item.id === selectedExam.id) ?? assignedExams[0];
  const safeExam = activeExam ?? selectedExam;

  const correctionFileInputRef = useRef<HTMLInputElement | null>(null);
  const [activeSlot, setActiveSlot] = useState<ExaminerSlot>('ketuaPenguji');
  const [activeTab, setActiveTab] = useState<
    'mahasiswa' | 'naskah' | 'penilaian' | 'dokumen' | 'all'
  >('mahasiswa');
  const [showAbstractModal, setShowAbstractModal] = useState(false);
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
    if (safeExam.ketuaPengujiId === activePengujiId) {
      setActiveSlot('ketuaPenguji');
    } else if (safeExam.penguji1Id === activePengujiId) {
      setActiveSlot('penguji1');
    } else if (safeExam.penguji2Id === activePengujiId) {
      setActiveSlot('penguji2');
    }
  }, [
    safeExam.id,
    safeExam.ketuaPengujiId,
    safeExam.penguji1Id,
    safeExam.penguji2Id,
    activePengujiId,
  ]);

  const mySlots: ExaminerSlot[] = EXAMINER_SLOTS.filter(({ slot }) => {
    if (slot === 'ketuaPenguji') return safeExam.ketuaPengujiId === activePengujiId;
    if (slot === 'penguji1') return safeExam.penguji1Id === activePengujiId;
    return safeExam.penguji2Id === activePengujiId;
  }).map(({ slot }) => slot);
  const isMySlot = mySlots.includes(activeSlot);

  const slotLecturerId =
    activeSlot === 'ketuaPenguji'
      ? safeExam.ketuaPengujiId
      : activeSlot === 'penguji1'
        ? safeExam.penguji1Id
        : safeExam.penguji2Id;
  const slotLecturer = findLecturer(lecturers, slotLecturerId);
  const slotLecturerName = slotLecturer?.name ?? 'Belum Di-plot';
  const slotLecturerNip = slotLecturer?.nip ?? '-';
  const slotLabel = EXAMINER_SLOTS.find((e) => e.slot === activeSlot)?.label ?? 'Penguji';
  const isKetuaSlot = activeSlot === 'ketuaPenguji';
  const ketuaEvalForType =
    safeExam.examType === 'Proposal'
      ? safeExam.examinerEvaluations.ketuaPenguji.proposal
      : safeExam.examinerEvaluations.ketuaPenguji.skripsi;
  const ketuaRevisionDays = ketuaEvalForType.revisionDays;

  const pembimbing1 = findLecturer(lecturers, safeExam.pembimbing1Id);
  const pembimbing2 = findLecturer(lecturers, safeExam.pembimbing2Id);

  const slotEval = safeExam.examinerEvaluations[activeSlot];
  const [correctionNotes, setCorrectionNotes] = useState(slotEval.correctionFile.notes ?? '');

  // Proposal State (Sidang Proposal — Tanpa Nilai)
  const [propNotes, setPropNotes] = useState(slotEval.proposal.revisionNotes);
  const [propPages, setPropPages] = useState(slotEval.proposal.revisionPages ?? '');
  const [propStatus, setPropStatus] = useState<ExamOutcomeStatus>(slotEval.proposal.status);
  const [propDays, setPropDays] = useState(slotEval.proposal.revisionDays);
  const [propSigned, setPropSigned] = useState(slotEval.proposal.signed);
  const [propSigMode, setPropSigMode] = useState<SignatureMode>(slotEval.proposal.signatureMode);
  const [propSigUrl, setPropSigUrl] = useState<string | null>(
    slotEval.proposal.signatureDataUrl
  );

  // Skripsi State (Sidang Hasil — Pedoman Skripsi TA 2026/2027)
  const [skripNotes, setSkripNotes] = useState(slotEval.skripsi.revisionNotes);
  const [skripPages, setSkripPages] = useState(slotEval.skripsi.revisionPages ?? '');
  const [skripRubric, setSkripRubric] = useState<SkripsiRubric>(() =>
    resolveExaminerRubric(slotEval.skripsi.rubric, slotEval.skripsi.examScore)
  );
  const [skripCriteria, setSkripCriteria] = useState<SkripsiCriteria>(slotEval.skripsi.criteria);
  const [skripScore, setSkripScore] = useState<number>(slotEval.skripsi.examScore ?? 85);
  const [skripStatus, setSkripStatus] = useState<ExamOutcomeStatus>(slotEval.skripsi.status);
  const [skripDays, setSkripDays] = useState(slotEval.skripsi.revisionDays);
  const [skripSigned, setSkripSigned] = useState(slotEval.skripsi.signed);
  const [skripSigMode, setSkripSigMode] = useState<SignatureMode>(slotEval.skripsi.signatureMode);
  const [skripSigUrl, setSkripSigUrl] = useState<string | null>(
    slotEval.skripsi.signatureDataUrl
  );

  useEffect(() => {
    const ev = safeExam.examinerEvaluations[activeSlot];
    setCorrectionNotes(ev.correctionFile.notes ?? '');

    setPropNotes(ev.proposal.revisionNotes);
    setPropPages(ev.proposal.revisionPages ?? '');
    setPropStatus(ev.proposal.status);
    setPropDays(ev.proposal.revisionDays);
    setPropSigned(ev.proposal.signed);
    setPropSigMode(ev.proposal.signatureMode);
    setPropSigUrl(ev.proposal.signatureDataUrl);

    const resolvedRubric = resolveExaminerRubric(ev.skripsi.rubric, ev.skripsi.examScore);
    const resolvedBreakdown = computeSkripsiRubricBreakdown(resolvedRubric);
    setSkripNotes(ev.skripsi.revisionNotes);
    setSkripPages(ev.skripsi.revisionPages ?? '');
    setSkripRubric(resolvedRubric);
    setSkripCriteria(ev.skripsi.criteria);
    setSkripScore(ev.skripsi.examScore ?? resolvedBreakdown.totalScore);
    setSkripStatus(ev.skripsi.status);
    setSkripDays(ev.skripsi.revisionDays);
    setSkripSigned(ev.skripsi.signed);
    setSkripSigMode(ev.skripsi.signatureMode);
    setSkripSigUrl(ev.skripsi.signatureDataUrl);
  }, [safeExam, activeSlot]);

  const handleDownloadStudentWord = async () => {
    const fileName =
      safeExam.manuscript.fileName ||
      `Naskah_${safeExam.examType}_${safeExam.student.nim}.doc`;
    await downloadWordDocument({
      filename: fileName,
      fileDataUrl: safeExam.manuscript.fileDataUrl,
      heading: `NASKAH ${formatExamTypeLabel(safeExam.examType).toUpperCase()} MAHASISWA`,
      studentName: safeExam.student.name,
      nim: safeExam.student.nim,
      prodi: `${safeExam.student.prodi} (Kelas ${safeExam.student.kelas} · ${safeExam.student.semester} · TA ${safeExam.student.academicYear})`,
      thesisTitle: safeExam.student.thesisTitle,
      sectionTitle: 'Ringkasan / Isi Naskah Skripsi:',
      bodyParagraphs: [
        safeExam.manuscript.abstractText,
        `Pembimbing 1: ${pembimbing1?.name ?? '-'} (NIP. ${pembimbing1?.nip ?? '-'})`,
        `Pembimbing 2: ${pembimbing2?.name ?? '-'} (NIP. ${pembimbing2?.nip ?? '-'})`,
      ],
      footerNote: `Diunduh melalui ${SYSTEM_TITLE} oleh ${slotLabel}: ${slotLecturerName} (NIP. ${slotLecturerNip})`,
    });
    showToast(
      'File Word Mahasiswa Diunduh',
      `Berkas ${fileName} berhasil diunduh untuk Anda koreksi.`
    );
  };

  const handleCorrectionFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!isMySlot) return;
    const file = e.target.files?.[0];
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.doc') && !lower.endsWith('.docx')) {
      showToast(
        'Format Berkas Koreksi Harus Word (.doc / .docx)',
        'Silakan pilih file Microsoft Word (.doc atau .docx) hasil koreksi Anda.',
        'warning'
      );
      return;
    }
    const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
    const sizeText =
      Number(sizeMb) < 0.1
        ? `${Math.max(45, Math.round(file.size / 1024))} KB`
        : `${sizeMb} MB`;

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : undefined;
      uploadCorrectionFile(safeExam.id, activeSlot, {
        fileName: file.name,
        fileSize: sizeText,
        fileDataUrl: dataUrl,
        notes: correctionNotes,
      });
    };
    reader.onerror = () => {
      uploadCorrectionFile(safeExam.id, activeSlot, {
        fileName: file.name,
        fileSize: sizeText,
        notes: correctionNotes,
      });
    };
    reader.readAsDataURL(file);
  };

  const applyRubricUpdate = (nextRubric: SkripsiRubric) => {
    setSkripRubric(nextRubric);
    const bd = computeSkripsiRubricBreakdown(nextRubric);
    setSkripScore(bd.totalScore);
    setSkripCriteria({
      tataTulis: Math.round(bd.tataPenulisanAvg),
      penguasaanMateri: Math.round((bd.bagianAwalAvg + bd.metodologiAvg + bd.hasilBahasanAvg) / 3),
      presentasi: Math.round(bd.presentasiAvg),
      argumentasi: Math.round(bd.presentasiAvg),
    });
  };

  const clampScore = (val: number) => Math.max(0, Math.min(100, Number.isNaN(val) ? 0 : val));

  const handleTataPenulisanChange = (idx: number, val: number) => {
    if (!isMySlot) return;
    const arr = [...skripRubric.tataPenulisan] as SkripsiRubric['tataPenulisan'];
    arr[idx] = clampScore(val);
    applyRubricUpdate({ ...skripRubric, tataPenulisan: arr });
  };

  const handleIsiChange = (
    secKey: keyof SkripsiRubric['isiKaryaTulis'],
    idx: number,
    val: number
  ) => {
    if (!isMySlot) return;
    const nextIsi = { ...skripRubric.isiKaryaTulis };
    const updated = [...nextIsi[secKey]];
    updated[idx] = clampScore(val);
    if (secKey === 'bagianAwal')
      nextIsi.bagianAwal = updated as SkripsiRubric['isiKaryaTulis']['bagianAwal'];
    if (secKey === 'metodologi')
      nextIsi.metodologi = updated as SkripsiRubric['isiKaryaTulis']['metodologi'];
    if (secKey === 'hasilBahasan')
      nextIsi.hasilBahasan = updated as SkripsiRubric['isiKaryaTulis']['hasilBahasan'];
    if (secKey === 'simpulanSaran')
      nextIsi.simpulanSaran = updated as SkripsiRubric['isiKaryaTulis']['simpulanSaran'];
    applyRubricUpdate({ ...skripRubric, isiKaryaTulis: nextIsi });
  };

  const handlePresentasiChange = (idx: number, val: number) => {
    if (!isMySlot) return;
    const arr = [...skripRubric.presentasi] as SkripsiRubric['presentasi'];
    arr[idx] = clampScore(val);
    applyRubricUpdate({ ...skripRubric, presentasi: arr });
  };

  const handleSaveEvaluation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isMySlot) return;

    if (safeExam.examType === 'Proposal') {
      if (!propStatus) {
        showToast(
          'Pilih Keputusan Sidang Proposal',
          'Silakan pilih keputusan Sidang Proposal (Diterima / Ditolak) terlebih dahulu.',
          'warning'
        );
        return;
      }
      if (!propSigned || !propSigUrl) {
        showToast(
          'Tanda Tangan Belum Dipasang',
          'Silakan unggah gambar TTD atau gambar TTD pada canvas terlebih dahulu.',
          'warning'
        );
        return;
      }

      saveProposalEvaluation(safeExam.id, activeSlot, {
        revisionNotes: propNotes,
        revisionPages: propPages.trim(),
        status: propStatus,
        revisionDays: isKetuaSlot ? propDays : ketuaRevisionDays,
        signed: propSigned,
        signatureMode: propSigMode,
        signatureDataUrl: propSigUrl,
        submitted: true,
        submittedAt: null,
      });
      return;
    }

    if (!skripStatus) {
      showToast(
        'Pilih Status Kelulusan',
        'Silakan pilih status kelulusan Sidang Hasil terlebih dahulu.',
        'warning'
      );
      return;
    }
    if (!skripSigned || !skripSigUrl) {
      showToast(
        'Tanda Tangan Belum Dipasang',
        'Silakan unggah gambar TTD atau gambar TTD pada canvas terlebih dahulu.',
        'warning'
      );
      return;
    }

    saveSkripsiEvaluation(safeExam.id, activeSlot, {
      revisionNotes: skripNotes,
      revisionPages: skripPages.trim(),
      examScore: skripScore,
      criteria: skripCriteria,
      rubric: skripRubric,
      status: skripStatus,
      revisionDays: isKetuaSlot ? skripDays : ketuaRevisionDays,
      signed: skripSigned,
      signatureMode: skripSigMode,
      signatureDataUrl: skripSigUrl,
      submitted: true,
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
          Belum Ada Mahasiswa {formatExamTypeLabel(activeSidangTab)} yang Dijadwalkan untuk Anda
        </h2>
        <p className="text-base text-slate-600 max-w-2xl mx-auto">
          Penguji aktif: <strong>{currentPenguji?.name ?? '-'}</strong> (NIP.{' '}
          <span className="font-mono-tabular">{currentPenguji?.nip ?? '-'}</span>). Mahasiswa pada kelompok{' '}
          <strong>{formatExamTypeLabel(activeSidangTab)}</strong> hanya akan tampil di halaman ini setelah Panitera menjadwalkan sidang dan mem-plot Anda sebagai Ketua Penguji, Penguji 1, atau Penguji 2.
        </p>
      </section>
    );
  }

  const isProposal = activeExam.examType === 'Proposal';

  const guidanceAvg = computeGuidanceAverage(activeExam);
  const guidanceWeighted40 = computeWeightedGuidance(guidanceAvg);
  const examinerAvg = computeExaminerAverage(activeExam);

  const previewExaminerScores = EXAMINER_SLOTS.map(({ slot }) => {
    if (slot === activeSlot) return skripScore;
    const val = activeExam.examinerEvaluations[slot].skripsi;
    return val.submitted && val.examScore !== null ? val.examScore : null;
  }).filter((v): v is number => v !== null);

  const previewExaminerAvg =
    previewExaminerScores.length > 0
      ? Number(
          (
            previewExaminerScores.reduce((a, b) => a + b, 0) / previewExaminerScores.length
          ).toFixed(2)
        )
      : null;

  const previewExaminerWeighted60 = computeWeightedExaminer(previewExaminerAvg);

  const liveFinalScore =
    guidanceAvg !== null && previewExaminerAvg !== null
      ? Number((guidanceAvg * 0.4 + previewExaminerAvg * 0.6).toFixed(2))
      : null;
  const liveFinalGrade = convertScoreToGrade(liveFinalScore, activeExam.student.kelas);

  const signerStatuses = isProposal
    ? EXAMINER_SLOTS.map(({ slot, label }) => {
        const ev = activeExam.examinerEvaluations[slot].proposal;
        return {
          label,
          ok: ev.submitted && (ev.signed || Boolean(ev.assistedByPanitera)),
        };
      })
    : [
        {
          label: 'Pembimbing 1',
          ok:
            activeExam.guidanceScores.pembimbing1.submitted &&
            (activeExam.guidanceScores.pembimbing1.signed ||
              Boolean(activeExam.guidanceScores.pembimbing1.assistedByPanitera)),
        },
        {
          label: 'Pembimbing 2',
          ok:
            activeExam.guidanceScores.pembimbing2.submitted &&
            (activeExam.guidanceScores.pembimbing2.signed ||
              Boolean(activeExam.guidanceScores.pembimbing2.assistedByPanitera)),
        },
        ...EXAMINER_SLOTS.map(({ slot, label }) => {
          const ev = activeExam.examinerEvaluations[slot].skripsi;
          return {
            label,
            ok: ev.submitted && (ev.signed || Boolean(ev.assistedByPanitera)),
          };
        }),
      ];

  const completedSignersCount = signerStatuses.filter((s) => s.ok).length;
  const totalRequiredSigners = signerStatuses.length;
  const allPengujiReady = arePengujiComplete(activeExam);

  const handleReviewBeritaAcara = () => {
    if (!allPengujiReady) {
      showToast(
        'Review Berita Acara Terkunci',
        'Seluruh Dewan Penguji (Ketua Penguji, Penguji 1, dan Penguji 2) harus menyelesaikan penilaian/evaluasi terlebih dahulu.',
        'warning'
      );
      return;
    }
    openDocumentPreview('berita_acara', activeExam.id);
  };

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

  const showSection = (tab: 'mahasiswa' | 'naskah' | 'penilaian' | 'dokumen') =>
    activeTab === 'all' || activeTab === tab;

  const myRolesLabel = mySlots
    .map((s) => EXAMINER_SLOTS.find((e) => e.slot === s)?.label ?? s)
    .join(', ');

  return (
    <div className="space-y-4">
      {/* RINGKASAN STATUS TERPILIH & NAVIGASI TAB RINGKAS PENGUJI */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-xs space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-bold text-[#0284C7]">
              <span>Penguji Aktif: {formatExamTypeLabel(activeExam.examType)}</span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-800">Peran Anda: {myRolesLabel || '-'}</span>
              <span aria-hidden="true">·</span>
              <span className="text-slate-600 font-semibold">
                {formatIndonesianDate(activeExam.schedule.date)} · {activeExam.schedule.time} ·{' '}
                {activeExam.schedule.room}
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
            <div className="px-3 py-1.5 rounded-lg bg-[#F8FAFC] border border-slate-200 text-xs font-semibold text-slate-700">
              Naskah:{' '}
              <strong className={activeExam.manuscript.uploaded ? 'text-emerald-800' : 'text-amber-800'}>
                {activeExam.manuscript.uploaded ? 'Terunggah' : 'Belum'}
              </strong>{' '}
              · Penilai:{' '}
              <strong className="font-mono-tabular text-[#0284C7]">
                {completedSignersCount}/{totalRequiredSigners}
              </strong>
            </div>
            {assignedExams.length > 1 && (
              <div className="w-56">
                <SearchableSelect
                  id="penguji-quick-switch"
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

        {/* Sub-Menu Tab Ringkas Penguji */}
        <div
          role="tablist"
          aria-label="Sub-menu area kerja Penguji"
          className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-lg border border-slate-200"
        >
          {(
            [
              { id: 'mahasiswa', label: `Jadwal & Mahasiswa (${assignedExams.length})` },
              { id: 'naskah', label: 'Naskah & Koreksi Word' },
              { id: 'penilaian', label: 'Penilaian, Timer & TTD' },
              { id: 'dokumen', label: 'Berita Acara & Dokumen' },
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

      {/* Pilih Jadwal Mahasiswa yang Diuji */}
      {showSection('mahasiswa') && (
        <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-xs space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-[#0F172A]">
                Daftar Jadwal Mahasiswa yang Diuji
              </h2>
              <p className="text-sm text-slate-600">
                Mahasiswa terjadwal untuk <strong>{currentPenguji?.name ?? '-'}</strong>. Anda hanya mengisi slot tugas Anda sendiri.
              </p>
            </div>
            {activeTab === 'mahasiswa' && (
              <button
                type="button"
                onClick={() => setActiveTab('penilaian')}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Buka Form Penilaian</span>
              </button>
            )}
          </div>

          {/* Pencarian Nama/NIM & Filter Kelas */}
          <div className="flex flex-col md:flex-row md:items-end gap-3 bg-[#F8FAFC] border border-slate-200 rounded-lg p-3">
            <div className="flex-1">
              <label
                htmlFor="penguji-search-student"
                className="block text-xs font-bold text-[#0F172A] mb-1"
              >
                Cari Mahasiswa
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="penguji-search-student"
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
                htmlFor="penguji-filter-kelas"
                className="block text-xs font-bold text-[#0F172A] mb-1"
              >
                Filter Kelas
              </label>
              <SearchableSelect
                id="penguji-filter-kelas"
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
                Tidak ada mahasiswa yang cocok dengan pencarian atau filter kelas saat ini.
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
                const ketua = findLecturer(lecturers, item.ketuaPengujiId);
                const p1 = findLecturer(lecturers, item.penguji1Id);
                const p2 = findLecturer(lecturers, item.penguji2Id);
                const phase = getExamRealtimePhase(item, examTimers[item.id], nowMs);
                const fullyGraded = phase === 'completed';
                const inProgress = phase === 'ongoing';
                const myRolesOnCard = EXAMINER_SLOTS.filter(({ slot }) =>
                  slot === 'ketuaPenguji'
                    ? item.ketuaPengujiId === activePengujiId
                    : slot === 'penguji1'
                      ? item.penguji1Id === activePengujiId
                      : item.penguji2Id === activePengujiId
                )
                  .map((r) => r.label)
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
                    <div className="text-base font-bold text-[#0F172A] mt-0.5">
                      {item.student.name}
                    </div>
                    <div className="text-xs font-bold text-emerald-800 mt-0.5">
                      Peran Anda: {myRolesOnCard}
                    </div>
                    <div className="text-xs text-slate-600 mt-1 line-clamp-2">
                      {item.student.thesisTitle}
                    </div>
                    <div className="mt-2.5 pt-2 border-t border-slate-200 text-xs space-y-0.5 text-slate-700">
                      <div>
                        <strong>Jadwal:</strong>{' '}
                        {`${formatIndonesianDate(item.schedule.date)} · ${item.schedule.time}`}
                      </div>
                      <div className="truncate">
                        <strong>Ketua:</strong> {ketua?.name ?? 'Belum Di-plot'}
                      </div>
                      <div className="truncate">
                        <strong>P1:</strong> {p1?.name ?? 'Belum Di-plot'} ·{' '}
                        <strong>P2:</strong> {p2?.name ?? 'Belum Di-plot'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Timer Sidang Tersinkronisasi (Tampil pada Jadwal & Mahasiswa maupun Penilaian) */}
      {(showSection('mahasiswa') || showSection('penilaian')) && (
        <ExamTimerBanner
          exam={activeExam}
          canControl={activeExam.ketuaPengujiId === activePengujiId}
          roleLabel={
            activeExam.ketuaPengujiId === activePengujiId
              ? `Ketua Penguji (${currentPenguji?.name ?? '-'})`
              : `${slotLabel} (Pemantauan Waktu Sidang)`
          }
        />
      )}

      {/* Panel Pilih Slot Dewan Penguji (Dipakai Bersama di Tab Naskah & Penilaian) */}
      {(showSection('naskah') || showSection('penilaian')) && (
        <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-xs space-y-3">
          <div className="text-sm font-bold text-[#0F172A]">
            Panel Dewan Penguji (Slot Anda Dapat Diisi · Slot Lain Hanya Lihat):
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 p-1.5 bg-slate-100 rounded-xl border border-slate-200">
            {EXAMINER_SLOTS.map(({ slot, label }) => {
              const lecId =
                slot === 'ketuaPenguji'
                  ? activeExam.ketuaPengujiId
                  : slot === 'penguji1'
                    ? activeExam.penguji1Id
                    : activeExam.penguji2Id;
              const lec = findLecturer(lecturers, lecId);
              const ev = isProposal
                ? activeExam.examinerEvaluations[slot].proposal
                : activeExam.examinerEvaluations[slot].skripsi;
              const done = ev.submitted && ev.signed;
              const isActive = activeSlot === slot;
              const ownsSlot = mySlots.includes(slot);

              return (
                <button
                  key={slot}
                  type="button"
                  onClick={() => setActiveSlot(slot)}
                  className={`flex flex-col justify-between gap-1 px-3.5 py-2.5 min-h-[74px] rounded-lg text-left transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#0F172A] text-white shadow-xs'
                      : 'bg-transparent text-[#0F172A] hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 w-full">
                    <span
                      className={`text-xs font-bold uppercase tracking-wide ${
                        isActive ? 'text-sky-300' : 'text-[#0284C7]'
                      }`}
                    >
                      {label}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-bold ${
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
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {!isProposal
                              ? `Nilai: ${activeExam.examinerEvaluations[slot].skripsi.examScore}`
                              : 'Selesai'}
                          </span>
                        </>
                      ) : (
                        <>
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span>Belum</span>
                        </>
                      )}
                    </span>
                  </div>
                  <div className="text-sm font-bold truncate w-full">
                    {lec?.name ?? 'Belum Di-plot'}
                  </div>
                  <div className="flex items-center justify-between gap-2 w-full">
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
                        <span>Slot Anda</span>
                      ) : (
                        <>
                          <Eye className="w-3 h-3 shrink-0" />
                          <span>Hanya Lihat</span>
                        </>
                      )}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {!isMySlot && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950">
              <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm leading-relaxed">
                <strong>Mode Hanya Lihat (Read-Only):</strong> Anda sedang melihat evaluasi milik{' '}
                <strong>
                  {slotLabel} ({slotLecturerName})
                </strong>
                . Anda hanya dapat mengisi dan mengubah evaluasi pada slot tugas Anda sendiri.
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB NASKAH & KOREKSI WORD */}
      {showSection('naskah') && (
        <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-4 border-b border-slate-200">
            <div className="space-y-1">
              <div className="text-xs font-bold text-[#0284C7]">
                Berkas Word Naskah Mahasiswa Terpilih ({formatExamTypeLabel(activeExam.examType)})
              </div>
              <h3 className="text-lg font-bold text-[#0F172A]">
                {activeExam.student.name} ({activeExam.student.nim})
              </h3>
              <div className="text-xs font-semibold text-slate-600">
                {activeExam.student.prodi} · Kelas {activeExam.student.kelas} · {activeExam.student.semester} · TA {activeExam.student.academicYear}
              </div>
              <p className="text-sm text-slate-700">&ldquo;{activeExam.student.thesisTitle}&rdquo;</p>
              {activeExam.manuscript.uploaded && (
                <p className="text-xs font-mono-tabular text-emerald-800 font-semibold">
                  File Mahasiswa: {activeExam.manuscript.fileName} ({activeExam.manuscript.fileSize}) · {activeExam.manuscript.uploadedAt}
                </p>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowAbstractModal(true)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-[#0F172A] text-sm font-bold transition-colors cursor-pointer"
              >
                <BookOpen className="w-4 h-4 text-[#0284C7] shrink-0" />
                <span>Lihat Ringkasan Naskah</span>
              </button>

              <button
                type="button"
                disabled={!activeExam.manuscript.uploaded}
                onClick={handleDownloadStudentWord}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-[#0F172A] hover:bg-slate-800 disabled:bg-slate-300 disabled:text-slate-600 text-white text-sm font-bold transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>
                  {activeExam.manuscript.uploaded
                    ? 'Unduh File Word Mahasiswa'
                    : 'Naskah Word Belum Diunggah'}
                </span>
              </button>
            </div>
          </div>

          {/* PANEL UNGGAH FILE HASIL KOREKSI WORD OLEH PENGUJI */}
          <div className="bg-[#F8FAFC] border border-slate-300 rounded-xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h4 className="text-base font-bold text-[#0F172A]">
                  {isMySlot
                    ? `Unggah File Hasil Koreksi Word (${slotLabel} — ${slotLecturerName})`
                    : `File Hasil Koreksi Word (${slotLabel} — ${slotLecturerName})`}
                </h4>
                <p className="text-xs sm:text-sm text-slate-600">
                  File hasil koreksi (.doc / .docx) yang diunggah akan otomatis muncul untuk diunduh kembali oleh Mahasiswa.
                </p>
              </div>
              {slotEval.correctionFile.uploaded && (
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 shrink-0">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Koreksi Terunggah</span>
                </span>
              )}
            </div>

            {slotEval.correctionFile.uploaded ? (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-300 text-xs sm:text-sm">
                <div className="font-mono-tabular font-bold text-emerald-950">
                  {slotEval.correctionFile.fileName} ({slotEval.correctionFile.fileSize})
                </div>
                <div className="text-emerald-800 mt-0.5">
                  Diunggah pada: {slotEval.correctionFile.uploadedAt}
                </div>
              </div>
            ) : (
              !isMySlot && (
                <div className="p-3 rounded-lg bg-white border border-slate-200 text-xs sm:text-sm text-slate-600">
                  Belum ada file hasil koreksi yang diunggah oleh {slotLabel}.
                </div>
              )
            )}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-8">
                <label
                  htmlFor="corr-note-input"
                  className="block text-xs font-bold text-[#0F172A] mb-1"
                >
                  Catatan Singkat File Koreksi (Opsional)
                </label>
                <input
                  id="corr-note-input"
                  type="text"
                  disabled={!isMySlot}
                  placeholder={
                    isMySlot
                      ? 'Contoh: Koreksi track-changes sudah disisipkan pada Bab III dan Bab IV...'
                      : 'Belum ada catatan file koreksi'
                  }
                  value={correctionNotes}
                  onChange={(e) => setCorrectionNotes(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm text-[#0F172A] disabled:bg-slate-100 disabled:text-slate-600 disabled:cursor-not-allowed"
                />
              </div>

              <div className="md:col-span-4">
                {isMySlot ? (
                  <>
                    <input
                      ref={correctionFileInputRef}
                      type="file"
                      accept=".doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                      onChange={handleCorrectionFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => correctionFileInputRef.current?.click()}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-bold transition-colors cursor-pointer"
                    >
                      <FileUp className="w-4 h-4 shrink-0" />
                      <span>Unggah Koreksi (.doc/.docx)</span>
                    </button>
                  </>
                ) : (
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 py-2">
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>Khusus {slotLabel}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* TAB PENILAIAN & TTD */}
      {showSection('penilaian') && (
        <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-xs">
          <form onSubmit={handleSaveEvaluation} className="space-y-4">
            <div className="bg-sky-50/70 border border-sky-200 rounded-lg p-3.5 text-sm text-[#0F172A]">
              <strong>
                Evaluasi {formatExamTypeLabel(activeExam.examType)} ({slotLabel} — {slotLecturerName}):
              </strong>{' '}
              {isMySlot
                ? isProposal
                  ? 'Pada Sidang Proposal tidak ada pengisian nilai angka. Isi masukan perbaikan, nomor halaman revisi, keputusan kelanjutan proposal, lama waktu revisi, dan tanda tangan.'
                  : 'Lengkapi saran perbaikan, penilaian rubrik ujian skripsi, status kelulusan, lama waktu revisi, dan tanda tangan.'
                : 'Mode Hanya Lihat — menampilkan hasil evaluasi, catatan revisi, dan tanda tangan penguji terkait.'}
            </div>

            {/* 1. Saran / Masukan Perbaikan & Halaman */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
              <div className="md:col-span-3">
                <label
                  htmlFor="eval-revision-notes"
                  className="block text-sm font-bold text-[#0F172A] mb-1.5"
                >
                  1. Saran / Masukan Perbaikan {formatExamTypeLabel(activeExam.examType)} ({slotLabel})
                </label>
                <textarea
                  id="eval-revision-notes"
                  rows={3}
                  required
                  disabled={!isMySlot}
                  placeholder={
                    isProposal
                      ? 'Tuliskan masukan perbaikan judul, rumusan masalah, metodologi penelitian, atau daftar pustaka...'
                      : 'Tuliskan saran / masukan perbaikan naskah skripsi...'
                  }
                  value={isProposal ? propNotes : skripNotes}
                  onChange={(e) =>
                    isProposal ? setPropNotes(e.target.value) : setSkripNotes(e.target.value)
                  }
                  className="w-full p-3 bg-white border border-slate-300 rounded-lg text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7] disabled:bg-slate-100 disabled:text-slate-700 disabled:cursor-not-allowed"
                />
              </div>

              <div>
                <label
                  htmlFor="eval-revision-pages"
                  className="block text-sm font-bold text-[#0F172A] mb-1.5"
                >
                  Halaman Revisi
                </label>
                <input
                  id="eval-revision-pages"
                  type="text"
                  disabled={!isMySlot}
                  placeholder="Contoh: Hal. 12, 18–20"
                  value={isProposal ? propPages : skripPages}
                  onChange={(e) =>
                    isProposal ? setPropPages(e.target.value) : setSkripPages(e.target.value)
                  }
                  className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7] disabled:bg-slate-100 disabled:text-slate-700 disabled:cursor-not-allowed"
                />
                <p className="text-xs text-slate-600 mt-1">
                  Otomatis masuk ke Lembar Revisi &amp; Matriks Perbaikan.
                </p>
              </div>
            </div>

            {/* 2. Penilaian Rubrik & Integrasi Nilai (Skripsi) */}
            {!isProposal && (
              <div className="space-y-4">
                <SkripsiScoringFields
                  slotLabel={slotLabel}
                  slotLecturerName={slotLecturerName}
                  studentClass={activeExam.student.kelas}
                  rubric={skripRubric}
                  score={skripScore}
                  disabled={!isMySlot}
                  readOnlyBadge={!isMySlot}
                  titlePrefix="2. "
                  idPrefix="skripsi"
                  onTataPenulisanChange={handleTataPenulisanChange}
                  onIsiChange={handleIsiChange}
                  onPresentasiChange={handlePresentasiChange}
                />

                {/* Rekapitulasi Integrasi Nilai Tugas Akhir */}
                <div className="bg-[#F8FAFC] border border-slate-300 rounded-xl p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5">
                    <h4 className="text-base font-bold text-[#0F172A]">
                      Integrasi Nilai Tugas Akhir (Kelas {activeExam.student.kelas})
                    </h4>
                    <span className="text-xs font-bold text-[#0284C7]">
                      40% Nilai Bimbingan + 60% Nilai Ujian Skripsi
                    </span>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div className="bg-white border border-slate-200 rounded-lg p-3">
                      <div className="text-xs font-semibold text-slate-600 truncate">
                        Pembimbing 1 ({pembimbing1?.name ?? '-'})
                      </div>
                      <div className="font-mono-tabular text-xl font-bold text-[#0F172A] mt-0.5">
                        {activeExam.guidanceScores.pembimbing1.submitted
                          ? activeExam.guidanceScores.pembimbing1.score
                          : 'Belum Diinput'}
                      </div>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-lg p-3">
                      <div className="text-xs font-semibold text-slate-600 truncate">
                        Pembimbing 2 ({pembimbing2?.name ?? '-'})
                      </div>
                      <div className="font-mono-tabular text-xl font-bold text-[#0F172A] mt-0.5">
                        {activeExam.guidanceScores.pembimbing2.submitted
                          ? activeExam.guidanceScores.pembimbing2.score
                          : 'Belum Diinput'}
                      </div>
                    </div>

                    <div className="bg-sky-50 border border-sky-200 rounded-lg p-3">
                      <div className="text-xs font-bold text-[#0369A1]">Rerata Pembimbing</div>
                      <div className="font-mono-tabular text-xl font-bold text-[#0284C7] mt-0.5">
                        {guidanceAvg !== null ? guidanceAvg : 'Menunggu'}
                      </div>
                    </div>

                    <div className="bg-[#0F172A] text-white rounded-lg p-3">
                      <div className="text-xs font-bold text-sky-300">
                        Nilai Pembimbing (40% · A)
                      </div>
                      <div className="font-mono-tabular text-xl font-bold mt-0.5">
                        {guidanceWeighted40 !== null ? guidanceWeighted40 : '-'}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5 pt-2.5 border-t border-slate-200">
                    {EXAMINER_SLOTS.map(({ slot, label }) => {
                      const ev = activeExam.examinerEvaluations[slot].skripsi;
                      const displayVal =
                        slot === activeSlot ? skripScore : ev.submitted ? ev.examScore : null;
                      return (
                        <div key={slot} className="bg-white border border-slate-200 rounded-lg p-2.5">
                          <div className="text-xs font-semibold text-slate-600">{label}</div>
                          <div className="font-mono-tabular text-lg font-bold text-[#0F172A] mt-0.5">
                            {displayVal !== null ? displayVal : 'Belum'}
                          </div>
                        </div>
                      );
                    })}
                    <div className="bg-sky-50 border border-sky-200 rounded-lg p-2.5">
                      <div className="text-xs font-bold text-[#0369A1]">Rerata Penguji</div>
                      <div className="font-mono-tabular text-lg font-bold text-[#0284C7] mt-0.5">
                        {previewExaminerAvg ?? examinerAvg ?? '-'}
                      </div>
                    </div>
                    <div className="bg-[#0F172A] text-white rounded-lg p-2.5">
                      <div className="text-xs font-bold text-amber-300">Nilai Penguji (60% · B)</div>
                      <div className="font-mono-tabular text-lg font-bold mt-0.5">
                        {previewExaminerWeighted60 ?? '-'}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2.5 border-t border-slate-200">
                    <div className="bg-sky-50 border border-sky-300 rounded-lg p-3">
                      <div className="text-xs font-bold text-[#0369A1]">
                        Nilai Integrasi — Nilai Akhir
                      </div>
                      <div className="font-mono-tabular text-2xl font-extrabold text-[#0F172A] mt-0.5">
                        {liveFinalScore !== null ? liveFinalScore : 'Menunggu Nilai Pembimbing'}
                      </div>
                    </div>
                    <div className="bg-emerald-50 border border-emerald-300 rounded-lg p-3">
                      <div className="text-xs font-bold text-emerald-900">Nilai Absolut</div>
                      <div className="text-2xl font-extrabold text-emerald-800 mt-0.5">
                        {liveFinalScore !== null
                          ? `${liveFinalGrade.lambang} (${liveFinalGrade.predicate})`
                          : '-'}
                      </div>
                    </div>
                    <div className="bg-emerald-50 border border-emerald-300 rounded-lg p-3">
                      <div className="text-xs font-bold text-emerald-900">Nilai Mutlak</div>
                      <div className="font-mono-tabular text-2xl font-extrabold text-emerald-800 mt-0.5">
                        {liveFinalScore !== null ? liveFinalGrade.angkaMutu : '-'}
                      </div>
                    </div>
                  </div>

                  {guidanceAvg === null && (
                    <div className="flex items-center gap-2 text-xs font-semibold text-amber-800">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>
                        Pembimbing 1 / 2 belum menginput nilai bimbingan. Nilai Integrasi / Nilai Akhir (40% + 60%) akan terhitung penuh setelah nilai bimbingan masuk.
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Pasangan 2 Kolom: Keputusan/Status Kelulusan & Lama Waktu Revisi */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
              <div>
                <label
                  htmlFor="eval-outcome-status"
                  className="block text-sm font-bold text-[#0F172A] mb-1.5"
                >
                  {isProposal
                    ? '2. Keputusan Sidang Proposal'
                    : 'Status Kelulusan Ujian Skripsi (Sidang Hasil)'}
                </label>
                <SearchableSelect
                  id="eval-outcome-status"
                  disabled={!isMySlot}
                  showSelectedSublabel={false}
                  value={isProposal ? propStatus : skripStatus}
                  onChange={(val) => {
                    const nextStatus = val as ExamOutcomeStatus;
                    if (isProposal) {
                      setPropStatus(nextStatus);
                    } else {
                      setSkripStatus(nextStatus);
                    }
                  }}
                  emptyOptionLabel={
                    isProposal
                      ? '-- Pilih Keputusan Sidang Proposal --'
                      : '-- Pilih Status Kelulusan --'
                  }
                  clearValue=""
                  allowClear={isMySlot}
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
                <div className="block text-sm font-bold text-[#0F172A] mb-1.5">
                  3. Lama Waktu Revisi (Hari Kalender)
                </div>
                {isKetuaSlot ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <input
                      id="eval-revision-days"
                      type="number"
                      min={0}
                      max={60}
                      disabled={!isMySlot}
                      value={isProposal ? propDays : skripDays}
                      onChange={(e) => {
                        const days = Math.max(0, Math.min(60, Number(e.target.value) || 0));
                        if (isProposal) {
                          setPropDays(days);
                        } else {
                          setSkripDays(days);
                        }
                      }}
                      className="w-28 min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-mono-tabular font-bold text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7] disabled:bg-slate-100 disabled:text-slate-700 disabled:cursor-not-allowed"
                    />
                    <span className="text-sm font-semibold text-slate-700">
                      Hari Kalender (Contoh: 14 Hari)
                    </span>
                  </div>
                ) : (
                  <div className="min-h-[44px] px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-mono-tabular font-bold text-[#0F172A]">
                      {ketuaEvalForType.submitted
                        ? `${ketuaRevisionDays} Hari Kalender`
                        : `${ketuaRevisionDays} Hari Kalender (Default)`}
                    </span>
                    <span className="text-xs font-semibold text-slate-600">
                      {ketuaEvalForType.submitted
                        ? 'Ditetapkan oleh Ketua Penguji'
                        : 'Hanya diisi oleh Ketua Penguji'}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* 4. Tanda Tangan */}
            <div>
              <div className="text-sm font-bold text-[#0F172A] mb-1.5">
                4. Tanda Tangan Pengesahan ({slotLabel})
              </div>
              <SignaturePad
                formKey={`${activeExam.id}-${activeSlot}-${activeExam.examType}`}
                signerName={slotLecturerName}
                signerNip={slotLecturerNip}
                signed={isProposal ? propSigned : skripSigned}
                signatureMode={isProposal ? propSigMode : skripSigMode}
                signatureDataUrl={isProposal ? propSigUrl : skripSigUrl}
                readOnly={!isMySlot}
                onChange={({ signed, signatureMode, signatureDataUrl }) => {
                  if (isProposal) {
                    setPropSigned(signed);
                    setPropSigMode(signatureMode);
                    setPropSigUrl(signatureDataUrl);
                  } else {
                    setSkripSigned(signed);
                    setSkripSigMode(signatureMode);
                    setSkripSigUrl(signatureDataUrl);
                  }
                }}
              />
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              {isMySlot ? (
                <button
                  type="submit"
                  className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[48px] rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-base font-bold transition-colors cursor-pointer"
                >
                  <Save className="w-5 h-5 shrink-0" />
                  <span>Simpan Evaluasi &amp; TTD ({slotLabel})</span>
                </button>
              ) : (
                <div className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[48px] rounded-lg bg-slate-200 text-slate-700 text-base font-bold border border-slate-300">
                  <Lock className="w-5 h-5 shrink-0" />
                  <span>Hanya Lihat — Slot Milik {slotLabel}</span>
                </div>
              )}

              {activeTab === 'penilaian' && (
                <button
                  type="button"
                  disabled={!allPengujiReady}
                  onClick={handleReviewBeritaAcara}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[48px] rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-200 disabled:text-slate-500 text-white text-base font-bold transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  {!allPengujiReady ? (
                    <>
                      <Lock className="w-4 h-4 shrink-0" />
                      <span>
                        {isProposal
                          ? 'Review Berita Acara Proposal (Terkunci)'
                          : 'Review Berita Acara Skripsi (Terkunci)'}
                      </span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-4 h-4 shrink-0" />
                      <span>
                        {isProposal
                          ? 'Review Berita Acara Seminar Proposal'
                          : 'Review Berita Acara Ujian Skripsi'}
                      </span>
                    </>
                  )}
                </button>
              )}
            </div>

            {(isProposal ? slotEval.proposal.submitted : slotEval.skripsi.submitted) && (
              <div className="flex items-center gap-2 text-sm font-bold text-emerald-800">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Evaluasi {formatExamTypeLabel(activeExam.examType)} ({slotLabel}) tersimpan pada{' '}
                  {isProposal ? slotEval.proposal.submittedAt : slotEval.skripsi.submittedAt}.
                </span>
              </div>
            )}
          </form>
        </section>
      )}

      {/* TAB BERITA ACARA & DOKUMEN */}
      {showSection('dokumen') && (
        <div className="space-y-4">
          <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-xs space-y-4">
            {/* Ringkasan Catatan Dewan Penguji Lain (Hanya Lihat) */}
            <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-sm sm:text-base font-bold text-[#0F172A]">
                <Eye className="w-4 h-4 text-[#0284C7] shrink-0" />
                <span>
                  {isProposal
                    ? 'Ringkasan Catatan & Keputusan Dewan Penguji (Hanya Lihat)'
                    : 'Ringkasan Nilai & Catatan Dewan Penguji (Hanya Lihat)'}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {EXAMINER_SLOTS.map(({ slot, label }) => {
                  const lecId =
                    slot === 'ketuaPenguji'
                      ? activeExam.ketuaPengujiId
                      : slot === 'penguji1'
                        ? activeExam.penguji1Id
                        : activeExam.penguji2Id;
                  const lec = findLecturer(lecturers, lecId);
                  const owns = mySlots.includes(slot);
                  const propEv = activeExam.examinerEvaluations[slot].proposal;
                  const skripEv = activeExam.examinerEvaluations[slot].skripsi;
                  const pages = isProposal ? propEv.revisionPages : skripEv.revisionPages;

                  return (
                    <div
                      key={slot}
                      className={`rounded-lg border p-3 text-xs sm:text-sm space-y-1 ${
                        owns ? 'bg-sky-50/70 border-sky-300' : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#0F172A]">{label}</span>
                        <span className="font-mono-tabular text-xs font-bold text-[#0284C7]">
                          {isProposal
                            ? propEv.submitted
                              ? 'Selesai'
                              : owns
                                ? 'Slot Anda'
                                : 'Menunggu'
                            : skripEv.submitted
                              ? `Nilai: ${skripEv.examScore}`
                              : 'Belum Dinilai'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600">
                        {lec?.name ?? 'Belum Di-plot'} · {owns ? 'Slot Anda' : 'Hanya Lihat'}
                      </div>
                      {isProposal && (
                        <div className="text-xs font-semibold text-slate-800">
                          Keputusan: {propEv.status || 'Belum diisi'}
                        </div>
                      )}
                      {pages && (
                        <div className="text-xs font-semibold text-[#0369A1]">Halaman: {pages}</div>
                      )}
                      <p className="text-xs text-slate-700 bg-[#F8FAFC] border border-slate-200 rounded p-2 min-h-[40px]">
                        {(isProposal ? propEv.revisionNotes : skripEv.revisionNotes) ||
                          'Belum ada catatan masukan / perbaikan.'}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Kelengkapan Penilai & Review Berita Acara */}
            <div className="bg-[#F8FAFC] border border-slate-300 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold text-[#0F172A]">
                  {isProposal
                    ? 'Status Kelengkapan Evaluasi & TTD Dewan Penguji:'
                    : 'Status Kelengkapan Penilaian & Tanda Tangan:'}
                </span>
                <span className="font-mono-tabular px-2.5 py-0.5 rounded-md bg-slate-200 text-xs font-bold text-[#0F172A]">
                  {completedSignersCount}/{totalRequiredSigners} Lengkap
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {signerStatuses.map((st) => (
                  <span
                    key={st.label}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-bold ${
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
              </div>

              <div
                className={`rounded-lg border p-3 text-xs sm:text-sm leading-relaxed ${
                  allPengujiReady
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                    : 'bg-amber-50 border-amber-300 text-amber-950'
                }`}
              >
                {allPengujiReady ? (
                  <span>
                    <strong>Siap Di-review:</strong> Seluruh Dewan Penguji telah menyelesaikan penilaian. Klik tombol <strong>Review Berita Acara</strong> di bawah untuk meninjau naskah (Nomor Berita Acara resmi diisi oleh Panitera).
                  </span>
                ) : (
                  <span>
                    <strong>Review Berita Acara Terkunci:</strong> Akses review naskah Berita Acara terbuka otomatis setelah <strong>seluruh Dewan Penguji</strong> (Ketua Penguji, Penguji 1, dan Penguji 2) menyelesaikan penilaian/evaluasi dan TTD masing-masing.
                  </span>
                )}
              </div>

              <button
                type="button"
                disabled={!allPengujiReady}
                onClick={handleReviewBeritaAcara}
                className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[48px] rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-200 disabled:text-slate-500 text-white text-sm sm:text-base font-bold transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                {!allPengujiReady ? (
                  <>
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>
                      {isProposal
                        ? 'Review Berita Acara Proposal (Terkunci)'
                        : 'Review Berita Acara Skripsi (Terkunci)'}
                    </span>
                  </>
                ) : (
                  <>
                    <Eye className="w-4 h-4 shrink-0" />
                    <span>
                      {isProposal
                        ? 'Review Berita Acara Seminar Proposal'
                        : 'Review Berita Acara Ujian Skripsi'}
                    </span>
                  </>
                )}
              </button>
            </div>

            {/* Pratinjau Dokumen PDF */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {!isProposal && (
                <>
                  <button
                    type="button"
                    onClick={() => openDocumentPreview('form_penilaian', activeExam.id)}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-[#0F172A] text-sm font-bold transition-colors cursor-pointer"
                  >
                    <FileText className="w-4 h-4 text-[#0284C7] shrink-0" />
                    <span>Pratinjau Form Penilaian Penguji</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openDocumentPreview('form_bimbingan', activeExam.id)}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-[#0F172A] text-sm font-bold transition-colors cursor-pointer"
                  >
                    <FileText className="w-4 h-4 text-[#0284C7] shrink-0" />
                    <span>Pratinjau Form Penilaian Proses Bimbingan</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openDocumentPreview('integrasi_nilai', activeExam.id)}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-[#0F172A] text-sm font-bold transition-colors cursor-pointer"
                  >
                    <FileText className="w-4 h-4 text-[#0284C7] shrink-0" />
                    <span>Pratinjau Form Penilaian Tugas Akhir</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => openDocumentPreview('lembar_revisi', activeExam.id)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-[#0F172A] text-sm font-bold transition-colors cursor-pointer"
              >
                <FileText className="w-4 h-4 text-[#0284C7] shrink-0" />
                <span>Pratinjau Lembar Revisi</span>
              </button>
            </div>
          </section>

          {/* Agenda Ujian & Tabel Konversi Nilai — Khusus Sidang Hasil */}
          {!isProposal && (
            <AgendaAndConversionPanel
              examId={activeExam.id}
              highlightScore={liveFinalScore ?? skripScore}
              highlightLabel={liveFinalScore !== null ? 'Nilai Akhir' : 'Nilai Penguji'}
              studentClass={activeExam.student.kelas}
            />
          )}
        </div>
      )}

      {/* Modal Pratinjau Abstrak Naskah */}
      {showAbstractModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-xl border border-slate-200 max-w-2xl w-full p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-xl font-bold text-[#0F172A]">
                  Ringkasan Naskah {formatExamTypeLabel(activeExam.examType)}
                </h3>
                <p className="text-sm text-slate-600">
                  {activeExam.student.name} · NIM {activeExam.student.nim}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAbstractModal(false)}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-sm font-bold text-[#0F172A] cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span>Tutup</span>
              </button>
            </div>

            <div className="space-y-3 text-base text-[#0F172A]">
              <p className="font-bold">{activeExam.student.thesisTitle}</p>
              <p className="leading-relaxed text-slate-700 bg-[#F8FAFC] p-4 rounded-lg border border-slate-200">
                {activeExam.manuscript.abstractText}
              </p>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={handleDownloadStudentWord}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-base font-bold cursor-pointer"
              >
                <Download className="w-5 h-5" />
                <span>Unduh File Word Mahasiswa</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
