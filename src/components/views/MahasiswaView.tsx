import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileText,
  FileUp,
  Lock,
  Mail,
  MapPin,
  PenTool,
  Phone,
  Printer,
  Trash2,
  UserCheck,
  Users,
  Video,
  X,
} from 'lucide-react';
import { useExam } from '../../context/ExamContext';
import { SPECIAL_PRODI } from '../../data/initialData';
import { ExaminerSlot, ExamRecord, ExamType } from '../../types/exam';
import {
  downloadWordDocument,
  findLecturer,
  formatExamTypeLabel,
  formatIndonesianDate,
  formatOfficialOutcomeLabel,
  isBeritaAcaraReady,
} from '../../utils/pdfUtils';
import { SearchableSelect } from '../SearchableSelect';
import { SignaturePad } from '../SignaturePad';

const MAX_PHOTO_BYTES = 500 * 1024; // 500 KB

const EXAMINER_SLOTS: { slot: ExaminerSlot; label: string }[] = [
  { slot: 'ketuaPenguji', label: 'Ketua Penguji' },
  { slot: 'penguji1', label: 'Penguji 1' },
  { slot: 'penguji2', label: 'Penguji 2' },
];

export function MahasiswaView() {
  const { selectedExam } = useExam();
  if (!selectedExam) return null;
  return <MahasiswaViewInner selectedExam={selectedExam} />;
}

function MahasiswaViewInner({ selectedExam }: { selectedExam: ExamRecord }) {
  const {
    lecturers,
    paniteras,
    updateStudentRegistration,
    updateStudentPhoto,
    userSignatures,
    saveUserSignature,
    clearUserSignature,
    openDocumentPreview,
    showToast,
  } = useExam();

  const studentSigRecord = userSignatures[selectedExam.student.nim];

  const regWordInputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const [imageFailed, setImageFailed] = useState(false);
  const [activeTab, setActiveTab] = useState<'profil' | 'jadwal' | 'revisi' | 'all'>('profil');

  // Pas Foto Ujian State
  const [photoErrorMsg, setPhotoErrorMsg] = useState<string | null>(null);
  const [pendingPhotoUrl, setPendingPhotoUrl] = useState<string | null>(null);
  const [pendingPhotoName, setPendingPhotoName] = useState('');
  const [pendingPhotoSize, setPendingPhotoSize] = useState('');
  const [photoConfirmChecked, setPhotoConfirmChecked] = useState(false);

  const [regExamType, setRegExamType] = useState<ExamType>(selectedExam.examType);
  const [regTitle, setRegTitle] = useState(selectedExam.student.thesisTitle);
  const [regWhatsapp, setRegWhatsapp] = useState(selectedExam.student.whatsappNumber || '');
  const [regEmail, setRegEmail] = useState(selectedExam.student.email || '');
  const [regValidationError, setRegValidationError] = useState<string | null>(null);
  const [regP1Id, setRegP1Id] = useState(selectedExam.pembimbing1Id);
  const [regP2Id, setRegP2Id] = useState(selectedExam.pembimbing2Id);
  const [pendingRegWord, setPendingRegWord] = useState<{
    fileName: string;
    fileSize: string;
    fileDataUrl?: string;
  } | null>(null);

  useEffect(() => {
    setImageFailed(false);
    setPhotoErrorMsg(null);
    setPendingPhotoUrl(null);
    setPendingPhotoName('');
    setPendingPhotoSize('');
    setPhotoConfirmChecked(false);
    setRegExamType(selectedExam.examType);
    setRegTitle(selectedExam.student.thesisTitle);
    setRegWhatsapp(selectedExam.student.whatsappNumber || '');
    setRegEmail(selectedExam.student.email || '');
    setRegValidationError(null);
    setRegP1Id(selectedExam.pembimbing1Id);
    setRegP2Id(selectedExam.pembimbing2Id);
    setPendingRegWord(null);
    if (regWordInputRef.current) regWordInputRef.current.value = '';
  }, [selectedExam]);

  const handleRegWordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.doc') && !lower.endsWith('.docx')) {
      showToast(
        'Format Berkas Harus Word (.doc / .docx)',
        'Silakan pilih file Microsoft Word (.doc atau .docx) untuk naskah sidang Anda.',
        'warning'
      );
      e.target.value = '';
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
      setPendingRegWord({
        fileName: file.name,
        fileSize: sizeText,
        fileDataUrl: dataUrl,
      });
    };
    reader.onerror = () => {
      setPendingRegWord({
        fileName: file.name,
        fileSize: sizeText,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitRegistration = (e: React.FormEvent) => {
    e.preventDefault();
    const rawWa = regWhatsapp.trim();
    const cleanWa = rawWa.replace(/[\s\-()]/g, '');
    const cleanEmail = regEmail.trim();

    if (!rawWa) {
      const msg = 'Nomor WhatsApp wajib diisi sebelum menyimpan pendaftaran.';
      setRegValidationError(msg);
      showToast('Nomor WhatsApp Wajib Diisi', msg, 'warning');
      return;
    }

    if (!/^\+?[0-9]{9,15}$/.test(cleanWa)) {
      const msg =
        'Format Nomor WhatsApp tidak valid. Masukkan 9–15 digit angka yang benar (contoh: 081234567890 atau +6281234567890).';
      setRegValidationError(msg);
      showToast('Format Nomor WhatsApp Tidak Valid', msg, 'warning');
      return;
    }

    if (!cleanEmail) {
      const msg = 'Email wajib diisi sebelum menyimpan pendaftaran.';
      setRegValidationError(msg);
      showToast('Email Wajib Diisi', msg, 'warning');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      const msg =
        'Format Email tidak valid. Gunakan alamat email aktif yang benar (contoh: mahasiswa@poltekkes-smg.ac.id).';
      setRegValidationError(msg);
      showToast('Format Email Tidak Valid', msg, 'warning');
      return;
    }

    if (!regTitle.trim()) {
      const msg = 'Judul Skripsi wajib diisi sebelum menyimpan pendaftaran.';
      setRegValidationError(msg);
      showToast('Lengkapi Data Pendaftaran', msg, 'warning');
      return;
    }

    if (!selectedExam.manuscript.uploaded && !pendingRegWord) {
      const msg =
        'Berkas Naskah Word (.doc / .docx) wajib diunggah terlebih dahulu sebelum menyimpan pendaftaran ujian.';
      setRegValidationError(msg);
      showToast('Unggah Naskah Word Wajib', msg, 'warning');
      return;
    }

    setRegValidationError(null);
    updateStudentRegistration(selectedExam.id, {
      name: selectedExam.student.name,
      nim: selectedExam.student.nim,
      prodi: selectedExam.student.prodi || SPECIAL_PRODI,
      kelas: selectedExam.student.kelas,
      semester: selectedExam.student.semester,
      academicYear: selectedExam.student.academicYear,
      examType: regExamType,
      thesisTitle: regTitle.trim(),
      whatsappNumber: cleanWa,
      email: cleanEmail,
      pembimbing1Id: regP1Id,
      pembimbing2Id: regP2Id,
      ...(pendingRegWord ? { manuscriptFile: pendingRegWord } : {}),
    });
    setPendingRegWord(null);
    if (regWordInputRef.current) regWordInputRef.current.value = '';
  };

  const pembimbing1 = findLecturer(lecturers, selectedExam.pembimbing1Id);
  const pembimbing2 = findLecturer(lecturers, selectedExam.pembimbing2Id);
  const ketuaPenguji = findLecturer(lecturers, selectedExam.ketuaPengujiId);
  const penguji1 = findLecturer(lecturers, selectedExam.penguji1Id);
  const penguji2 = findLecturer(lecturers, selectedExam.penguji2Id);
  const assignedPanitera = paniteras.find((p) => p.id === selectedExam.schedule.paniteraId);

  const canPrintCard = selectedExam.schedule.isScheduled && selectedExam.manuscript.uploaded;

  const handleTriggerPhotoClick = () => {
    setPhotoErrorMsg(null);
    showToast(
      'Ketentuan Wajib Pas Foto Ujian',
      'Pas foto wajib berlatar belakang merah, memakai jas almamater, dan ukuran file maksimal 500 KB.',
      'info'
    );
    photoInputRef.current?.click();
  };

  const handlePhotoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setPendingPhotoUrl(null);
      setPhotoConfirmChecked(false);
      setPhotoErrorMsg(
        'Format file tidak didukung. Pilih foto berformat .jpg atau .png (latar merah, memakai jas almamater, maksimal 500 KB).'
      );
      showToast(
        'Format Foto Tidak Valid',
        'Unggah pas foto dalam format gambar JPG atau PNG.',
        'warning'
      );
      e.target.value = '';
      return;
    }

    const sizeKb = Math.round(file.size / 1024);
    const sizeText =
      file.size >= 1024 * 1024
        ? `${(file.size / (1024 * 1024)).toFixed(2)} MB (${sizeKb} KB)`
        : `${sizeKb} KB`;

    if (file.size > MAX_PHOTO_BYTES) {
      setPendingPhotoUrl(null);
      setPendingPhotoName('');
      setPendingPhotoSize('');
      setPhotoConfirmChecked(false);
      setPhotoErrorMsg(
        `Unggahan ditolak! Ukuran file ${sizeText} melebihi batas maksimal 500 KB. Pastikan pas foto berlatar belakang merah, memakai jas almamater, dan berukuran maksimal 500 KB.`
      );
      showToast(
        'Ukuran Foto Melebihi 500 KB',
        `Ukuran file Anda ${sizeText} (maksimal 500 KB). Silakan perkecil ukuran file terlebih dahulu.`,
        'warning'
      );
      e.target.value = '';
      return;
    }

    setPhotoErrorMsg(null);
    setPhotoConfirmChecked(false);
    setPendingPhotoName(file.name);
    setPendingPhotoSize(`${sizeKb} KB`);

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPendingPhotoUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCancelPendingPhoto = () => {
    setPendingPhotoUrl(null);
    setPendingPhotoName('');
    setPendingPhotoSize('');
    setPhotoConfirmChecked(false);
    if (photoInputRef.current) photoInputRef.current.value = '';
  };

  const handleSavePhoto = () => {
    if (!pendingPhotoUrl || !photoConfirmChecked) return;
    updateStudentPhoto(selectedExam.id, {
      photoUrl: pendingPhotoUrl,
      fileName: pendingPhotoName,
      fileSize: pendingPhotoSize,
    });
    setImageFailed(false);
    setPendingPhotoUrl(null);
    setPendingPhotoName('');
    setPendingPhotoSize('');
    setPhotoConfirmChecked(false);
    if (photoInputRef.current) photoInputRef.current.value = '';
  };

  const handleDownloadCorrectionWord = async (slot: ExaminerSlot, label: string) => {
    const corr = selectedExam.examinerEvaluations[slot].correctionFile;
    if (!corr.uploaded) return;
    const lecturerId =
      slot === 'ketuaPenguji'
        ? selectedExam.ketuaPengujiId
        : slot === 'penguji1'
          ? selectedExam.penguji1Id
          : selectedExam.penguji2Id;
    const lecturer = findLecturer(lecturers, lecturerId);
    const revNote =
      selectedExam.examType === 'Proposal'
        ? selectedExam.examinerEvaluations[slot].proposal.revisionNotes
        : selectedExam.examinerEvaluations[slot].skripsi.revisionNotes;

    await downloadWordDocument({
      filename: corr.fileName,
      fileDataUrl: corr.fileDataUrl,
      heading: `HASIL KOREKSI NASKAH (${label.toUpperCase()})`,
      studentName: selectedExam.student.name,
      nim: selectedExam.student.nim,
      prodi: selectedExam.student.prodi,
      thesisTitle: selectedExam.student.thesisTitle,
      sectionTitle: `Catatan & File Koreksi dari ${label} (${lecturer?.name ?? '-'})`,
      bodyParagraphs: [
        corr.notes || 'Silakan perhatikan bagian yang ditandai pada dokumen koreksi.',
        revNote ? `Poin Revisi Penguji: ${revNote}` : '',
      ].filter(Boolean),
      footerNote: `Diunduh melalui E-XPOSE · Diunggah pada ${corr.uploadedAt}`,
    });

    showToast(
      'File Koreksi Word Diunduh',
      `Berkas koreksi dari ${label} (${corr.fileName}) berhasil diunduh.`
    );
  };

  const uploadedCorrections = EXAMINER_SLOTS.filter(
    ({ slot }) => selectedExam.examinerEvaluations[slot].correctionFile.uploaded
  );

  const showSection = (tab: 'profil' | 'jadwal' | 'revisi') =>
    activeTab === 'all' || activeTab === tab;

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      {/* RINGKASAN STATUS ATAS & SUB-MENU TAB RINGKAS MAHASISWA */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-xs space-y-4">
        <input
          ref={photoInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handlePhotoFileChange}
          className="hidden"
        />

        <div className="flex flex-col lg:flex-row lg:items-center gap-4">
          <div className="shrink-0 flex items-center gap-3">
            <button
              type="button"
              onClick={handleTriggerPhotoClick}
              title="Klik untuk mengunggah pas foto baru (latar belakang merah, memakai jas almamater, maks. 500 KB)"
              className="group relative w-20 h-24 rounded-xl overflow-hidden border-2 border-slate-300 hover:border-[#0284C7] bg-slate-100 flex items-center justify-center transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
            >
              {!imageFailed ? (
                <img
                  key={selectedExam.student.photoUrl}
                  src={selectedExam.student.photoUrl}
                  alt={`Foto ${selectedExam.student.name}`}
                  referrerPolicy="no-referrer"
                  onError={() => setImageFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-xl font-bold text-[#0F172A]">
                  {selectedExam.student.name.slice(0, 2).toUpperCase()}
                </span>
              )}
              <span className="absolute inset-x-0 bottom-0 bg-[#0F172A]/85 group-hover:bg-[#0284C7] text-white text-[11px] font-bold py-1 px-1.5 flex items-center justify-center gap-1 transition-colors">
                <Camera className="w-3 h-3 shrink-0" />
                <span>Foto</span>
              </span>
            </button>

            <div className="lg:hidden min-w-0">
              <div className="text-xs font-bold text-[#0284C7]">
                {formatExamTypeLabel(selectedExam.examType)}
              </div>
              <h2 className="text-lg font-bold text-[#0F172A] leading-tight">
                {selectedExam.student.name}
              </h2>
              <div className="text-xs font-mono-tabular text-slate-600">
                {selectedExam.student.nim} · {selectedExam.student.kelas}
              </div>
            </div>
          </div>

          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="hidden lg:flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-bold text-[#0284C7]">
              <span>Status Mahasiswa Terdaftar · {formatExamTypeLabel(selectedExam.examType)}</span>
              {selectedExam.student.photoVerified && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-emerald-800">
                    Pas Foto Tersimpan ({selectedExam.student.photoFileSize || 'Terverifikasi'})
                  </span>
                </>
              )}
            </div>
            <h2 className="hidden lg:block text-xl sm:text-2xl font-bold text-[#0F172A] leading-tight truncate">
              {selectedExam.student.name}{' '}
              <span className="font-mono-tabular text-sm font-semibold text-slate-600">
                (NIM {selectedExam.student.nim} · Kelas {selectedExam.student.kelas} · {selectedExam.student.semester} · TA {selectedExam.student.academicYear})
              </span>
            </h2>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-slate-700">
              <span className="inline-flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                <strong className="font-mono-tabular text-[#0F172A]">
                  {selectedExam.student.whatsappNumber || 'WA belum diisi'}
                </strong>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                <strong className="text-[#0F172A]">
                  {selectedExam.student.email || 'Email belum diisi'}
                </strong>
              </span>
            </div>
            <p className="text-xs sm:text-sm font-semibold text-[#0F172A] bg-[#F8FAFC] border border-slate-200 rounded-lg px-3 py-2 line-clamp-2">
              Judul: &ldquo;{selectedExam.student.thesisTitle || '-'}&rdquo;
            </p>
          </div>

          <div className="grid grid-cols-3 lg:grid-cols-1 gap-2 shrink-0 lg:w-56 text-xs">
            <div
              className={`px-3 py-1.5 rounded-lg border font-semibold ${
                selectedExam.schedule.isScheduled
                  ? 'bg-sky-50 border-sky-200 text-[#0369A1]'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              Jadwal:{' '}
              <strong>
                {selectedExam.schedule.isScheduled
                  ? formatIndonesianDate(selectedExam.schedule.date)
                  : 'Menunggu'}
              </strong>
            </div>
            <div
              className={`px-3 py-1.5 rounded-lg border font-semibold ${
                selectedExam.manuscript.uploaded
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              Naskah: <strong>{selectedExam.manuscript.uploaded ? 'Terunggah' : 'Belum'}</strong>
            </div>
            <div
              className={`px-3 py-1.5 rounded-lg border font-semibold ${
                canPrintCard
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-slate-100 border-slate-200 text-slate-700'
              }`}
            >
              Kartu Ujian: <strong>{canPrintCard ? 'Siap Cetak' : 'Terkunci'}</strong>
            </div>
          </div>
        </div>

        {photoErrorMsg && (
          <div
            role="alert"
            className="p-3.5 rounded-lg bg-rose-50 border-2 border-rose-400 text-rose-950 flex items-start gap-2.5"
          >
            <AlertCircle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
            <div className="text-sm font-bold leading-snug">{photoErrorMsg}</div>
          </div>
        )}

        {/* Sub-Menu Tab Ringkas Mahasiswa */}
        <div
          role="tablist"
          aria-label="Sub-menu area kerja Mahasiswa"
          className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-lg border border-slate-200"
        >
          {(
            [
              { id: 'profil', label: 'Profil, Berkas & Daftar' },
              { id: 'jadwal', label: 'Jadwal, Waktu & Kartu' },
              { id: 'revisi', label: `Koreksi & Revisi (${uploadedCorrections.length})` },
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

      {/* ALUR 1 & 2: PENDAFTARAN MANDIRI & UNGGAH NASKAH WORD */}
      {showSection('profil') && (
        <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-xs space-y-4">
          <div className="pb-3 border-b border-slate-200">
            <div className="text-xs font-bold text-[#0284C7]">
              Alur 1 &amp; 2 · Pendaftaran Mandiri &amp; Unggah Naskah Word
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-[#0F172A]">
              Pendaftaran Kontak, Jenis Sidang, Judul, Pembimbing &amp; Unggah Word
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Unggah berkas naskah Word (.doc / .docx) sebagai syarat wajib sebelum pendaftaran ujian disimpan dan diproses ke tahap penjadwalan Admin.
            </p>
          </div>

          {/* Data Identitas Akademik Tersinkronisasi Otomatis dari Admin (Read-Only) */}
          <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
              <Lock className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
              <span>Identitas Akademik Tersinkronisasi dari Admin (Otomatis &amp; Terkunci)</span>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs sm:text-sm">
              <div className="bg-white border border-slate-200 rounded-lg p-2.5">
                <div className="text-[11px] font-semibold text-slate-500">Nama Lengkap</div>
                <div className="font-bold text-[#0F172A] mt-0.5 truncate">{selectedExam.student.name}</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-2.5">
                <div className="text-[11px] font-semibold text-slate-500">NIM</div>
                <div className="font-mono-tabular font-bold text-[#0F172A] mt-0.5">
                  {selectedExam.student.nim}
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-2.5">
                <div className="text-[11px] font-semibold text-slate-500">Program Studi</div>
                <div className="font-bold text-[#0F172A] mt-0.5 truncate">{selectedExam.student.prodi}</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-2.5">
                <div className="text-[11px] font-semibold text-slate-500">Kelas</div>
                <div className="font-bold text-[#0284C7] mt-0.5">{selectedExam.student.kelas}</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-2.5">
                <div className="text-[11px] font-semibold text-slate-500">Semester</div>
                <div className="font-bold text-[#0F172A] mt-0.5">{selectedExam.student.semester}</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-2.5">
                <div className="text-[11px] font-semibold text-slate-500">Tahun Akademik</div>
                <div className="font-mono-tabular font-bold text-[#0F172A] mt-0.5">
                  {selectedExam.student.academicYear}
                </div>
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmitRegistration} noValidate className="space-y-4">
            {regValidationError && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-rose-50 border-2 border-rose-300 text-rose-950 flex items-start gap-2.5"
              >
                <AlertCircle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
                <div className="text-sm font-bold leading-snug">{regValidationError}</div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="mhs-reg-wa" className="block text-sm font-bold text-[#0F172A] mb-1">
                  Nomor WhatsApp <span className="text-rose-700">*</span>
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="mhs-reg-wa"
                    type="tel"
                    required
                    inputMode="tel"
                    placeholder="Contoh: 081234567890"
                    value={regWhatsapp}
                    onChange={(e) => {
                      setRegWhatsapp(e.target.value);
                      if (regValidationError) setRegValidationError(null);
                    }}
                    className="w-full min-h-[44px] pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-mono-tabular text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                  />
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  Wajib diisi untuk koordinasi jadwal dan revisi dengan Panitera &amp; Dosen.
                </p>
              </div>

              <div>
                <label htmlFor="mhs-reg-email" className="block text-sm font-bold text-[#0F172A] mb-1">
                  Email Aktif <span className="text-rose-700">*</span>
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="mhs-reg-email"
                    type="email"
                    required
                    placeholder="Contoh: mahasiswa@poltekkes-smg.ac.id"
                    value={regEmail}
                    onChange={(e) => {
                      setRegEmail(e.target.value);
                      if (regValidationError) setRegValidationError(null);
                    }}
                    className="w-full min-h-[44px] pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-lg text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                  />
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  Wajib diisi menggunakan format email aktif yang valid.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-start">
              <div className="md:col-span-5">
                <label htmlFor="mhs-reg-type" className="block text-sm font-bold text-[#0F172A] mb-1">
                  Jenis Sidang yang Didaftarkan
                </label>
                <SearchableSelect
                  id="mhs-reg-type"
                  value={regExamType}
                  onChange={(val) => setRegExamType((val || 'Proposal') as ExamType)}
                  allowClear={false}
                  showSelectedSublabel={false}
                  placeholder="-- Pilih Jenis Sidang --"
                  options={[
                    {
                      value: 'Proposal',
                      label: 'Sidang Proposal',
                      sublabel: 'Seminar Proposal (Evaluasi & Revisi Dewan Penguji)',
                      keywords: 'proposal seminar',
                    },
                    {
                      value: 'Skripsi',
                      label: 'Sidang Hasil (Ujian Skripsi)',
                      sublabel: 'Penilaian lengkap Pembimbing & Dewan Penguji',
                      keywords: 'skripsi hasil ujian akhir',
                    },
                  ]}
                />
              </div>

              <div className="md:col-span-7">
                <label htmlFor="mhs-reg-title" className="block text-sm font-bold text-[#0F172A] mb-1">
                  Judul Skripsi <span className="text-rose-700">*</span>
                </label>
                <textarea
                  id="mhs-reg-title"
                  rows={2}
                  required
                  placeholder="Masukkan judul lengkap Skripsi Anda..."
                  value={regTitle}
                  onChange={(e) => {
                    setRegTitle(e.target.value);
                    if (regValidationError) setRegValidationError(null);
                  }}
                  className="w-full p-3 bg-white border border-slate-300 rounded-lg text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="mhs-reg-p1" className="block text-sm font-bold text-[#0F172A] mb-1">
                  Nama Dosen Pembimbing 1
                </label>
                <SearchableSelect
                  id="mhs-reg-p1"
                  value={regP1Id}
                  onChange={setRegP1Id}
                  emptyOptionLabel="-- Belum Di-plot (Pilih Pembimbing 1) --"
                  clearValue=""
                  allowClear
                  placeholder="-- Belum Di-plot (Pilih Pembimbing 1) --"
                  options={lecturers.map((l) => ({
                    value: l.id,
                    label: l.name,
                    sublabel: `NIP. ${l.nip}${l.expertise ? ` · ${l.expertise}` : ''}`,
                    keywords: `${l.nip} ${l.expertise}`,
                  }))}
                />
              </div>

              <div>
                <label htmlFor="mhs-reg-p2" className="block text-sm font-bold text-[#0F172A] mb-1">
                  Nama Dosen Pembimbing 2
                </label>
                <SearchableSelect
                  id="mhs-reg-p2"
                  value={regP2Id}
                  onChange={setRegP2Id}
                  emptyOptionLabel="-- Belum Di-plot (Pilih Pembimbing 2) --"
                  clearValue=""
                  allowClear
                  placeholder="-- Belum Di-plot (Pilih Pembimbing 2) --"
                  options={lecturers.map((l) => ({
                    value: l.id,
                    label: l.name,
                    sublabel: `NIP. ${l.nip}${l.expertise ? ` · ${l.expertise}` : ''}`,
                    keywords: `${l.nip} ${l.expertise}`,
                  }))}
                />
              </div>
            </div>

            <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-3.5 space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-[#0F172A]">
                    2. Unggah Naskah Word (.doc / .docx) <span className="text-rose-700">*</span>
                  </div>
                  <p className="text-xs text-slate-600">
                    Wajib diunggah terlebih dahulu sebelum menyimpan pendaftaran. File langsung tersinkronisasi ke Panitera dan Dewan Penguji.
                  </p>
                </div>
                <input
                  ref={regWordInputRef}
                  type="file"
                  accept=".doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  onChange={(e) => {
                    handleRegWordChange(e);
                    if (regValidationError) setRegValidationError(null);
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => regWordInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[42px] rounded-lg bg-white hover:bg-sky-50 border border-slate-300 text-xs sm:text-sm font-bold text-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileUp className="w-4 h-4 text-[#0284C7] shrink-0" />
                  <span>
                    {pendingRegWord || selectedExam.manuscript.uploaded
                      ? 'Ganti File Word (.doc/.docx)'
                      : 'Pilih File Word (.doc/.docx)'}
                  </span>
                </button>
              </div>

              {pendingRegWord ? (
                <div className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-sky-50 border border-sky-300 text-xs sm:text-sm">
                  <div>
                    <div className="font-bold text-[#0F172A]">
                      Siap disimpan: <span className="font-mono-tabular">{pendingRegWord.fileName}</span> ({pendingRegWord.fileSize})
                    </div>
                    <div className="text-xs text-[#0369A1]">
                      Klik tombol &ldquo;Simpan dan Daftar&rdquo; untuk menyelesaikan pendaftaran bersama naskah Word ini.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingRegWord(null);
                      if (regWordInputRef.current) regWordInputRef.current.value = '';
                    }}
                    className="p-1.5 rounded-md hover:bg-sky-100 text-slate-600 cursor-pointer"
                    aria-label="Batalkan pilihan file Word"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : selectedExam.manuscript.uploaded ? (
                <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-300 text-xs sm:text-sm text-emerald-900">
                  <strong>Naskah Word sudah terunggah:</strong>{' '}
                  <span className="font-mono-tabular">{selectedExam.manuscript.fileName}</span> ({selectedExam.manuscript.fileSize}) · {selectedExam.manuscript.uploadedAt}
                </div>
              ) : (
                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-300 text-xs font-semibold text-amber-900">
                  Wajib: Silakan pilih file naskah Word (.doc / .docx) terlebih dahulu sebelum menekan &ldquo;Simpan dan Daftar&rdquo;.
                </div>
              )}
            </div>

            <button
              type="submit"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[46px] rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-base font-bold transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>Simpan dan Daftar</span>
            </button>
          </form>

          {/* 3. Tanda Tangan Digital Mahasiswa untuk Berita Acara */}
          <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3 mt-4">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 pb-3 border-b border-slate-200">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#0284C7] text-white flex items-center justify-center shrink-0">
                  <PenTool className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#0F172A]">
                    3. Tanda Tangan Digital Mahasiswa (Berita Acara)
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600">
                    Unggah file tanda tangan (.png / .jpg) atau gambar langsung di kanvas. TTD otomatis tampil pada kolom <strong>Mahasiswa</strong> di Berita Acara Seminar Proposal &amp; Berita Acara Ujian (Sidang Hasil).
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold border ${
                    studentSigRecord?.signatureDataUrl
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                      : 'bg-amber-50 border-amber-300 text-amber-900'
                  }`}
                >
                  {studentSigRecord?.signatureDataUrl ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Sudah Diunggah</span>
                    </>
                  ) : (
                    <>
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>Belum Diunggah</span>
                    </>
                  )}
                </span>
                {studentSigRecord?.signatureDataUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      clearUserSignature(selectedExam.student.nim);
                      showToast(
                        'TTD Mahasiswa Dihapus',
                        `Tanda tangan digital ${selectedExam.student.name} telah dihapus.`,
                        'info'
                      );
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-bold text-rose-800 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus</span>
                  </button>
                )}
              </div>
            </div>

            <SignaturePad
              formKey={`mhs-ba-sig-${selectedExam.student.nim}`}
              signerName={selectedExam.student.name}
              signerNip={selectedExam.student.nim}
              signed={Boolean(studentSigRecord?.signatureDataUrl)}
              signatureMode={studentSigRecord?.signatureMode ?? null}
              signatureDataUrl={studentSigRecord?.signatureDataUrl ?? null}
              onChange={({ signed, signatureMode, signatureDataUrl }) => {
                if (signed && signatureDataUrl && (signatureMode === 'draw' || signatureMode === 'upload')) {
                  saveUserSignature(
                    selectedExam.student.nim,
                    selectedExam.student.name,
                    signatureMode,
                    signatureDataUrl
                  );
                } else if (!signed) {
                  clearUserSignature(selectedExam.student.nim);
                }
              }}
            />
          </div>
        </section>
      )}

      {/* ALUR 3: JADWAL, TIM PENGUJI, PANITERA & CETAK KARTU UJIAN (TANPA UNGGAH GANDA) */}
      {showSection('jadwal') && (
        <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-xs space-y-4">
          {selectedExam.schedule.isScheduled ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 space-y-3">
                <h3 className="text-base sm:text-lg font-bold text-[#0F172A] pb-2 border-b border-slate-200">
                  1. Jadwal, Waktu &amp; Lokasi Ujian
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <div className="flex items-start gap-2.5">
                    <Calendar className="w-4 h-4 text-[#0284C7] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs text-slate-600">Hari &amp; Tanggal</div>
                      <div className="font-bold text-[#0F172A]">
                        {formatIndonesianDate(selectedExam.schedule.date)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <Clock className="w-4 h-4 text-[#0284C7] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs text-slate-600">Waktu Pelaksanaan</div>
                      <div className="font-mono-tabular font-bold text-[#0F172A]">
                        {selectedExam.schedule.time}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 text-[#0284C7] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs text-slate-600">Ruangan Sidang</div>
                      <div className="font-bold text-[#0F172A]">{selectedExam.schedule.room}</div>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <UserCheck className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs text-slate-600">Panitera Bertugas</div>
                      <div className={`font-bold ${assignedPanitera ? 'text-[#0F172A]' : 'text-slate-500 italic'}`}>
                        {assignedPanitera?.name ?? 'Belum Di-plot'}
                      </div>
                    </div>
                  </div>

                  <div className="sm:col-span-2 flex items-start gap-2.5">
                    <Video className="w-4 h-4 text-[#0284C7] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-xs text-slate-600">Tautan Zoom</div>
                      {selectedExam.schedule.zoomLink ? (
                        <a
                          href={selectedExam.schedule.zoomLink}
                          target="_blank"
                          rel="noreferrer"
                          className="font-semibold text-[#0284C7] underline break-all"
                        >
                          {selectedExam.schedule.zoomLink}
                        </a>
                      ) : (
                        <div className="text-slate-700 font-medium">Luring Penuh</div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 space-y-3">
                <h3 className="text-base sm:text-lg font-bold text-[#0F172A] pb-2 border-b border-slate-200">
                  2. Daftar Tim Pembimbing &amp; Dewan Penguji
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  {/* Tim Pembimbing */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                      <Users className="w-4 h-4 text-[#0F172A]" />
                      <span>Tim Pembimbing</span>
                    </div>
                    <div>
                      <div className="text-[11px] font-semibold text-slate-600">Pembimbing 1</div>
                      <div className={`font-bold ${pembimbing1 ? 'text-[#0F172A]' : 'text-slate-500 italic'}`}>
                        {pembimbing1?.name ?? 'Belum Di-plot'}
                      </div>
                      {pembimbing1 && (
                        <div className="font-mono-tabular text-[11px] text-slate-600">
                          NIP. {pembimbing1.nip}
                        </div>
                      )}
                    </div>
                    <div>
                      <div className="text-[11px] font-semibold text-slate-600">Pembimbing 2</div>
                      <div className={`font-bold ${pembimbing2 ? 'text-[#0F172A]' : 'text-slate-500 italic'}`}>
                        {pembimbing2?.name ?? 'Belum Di-plot'}
                      </div>
                      {pembimbing2 && (
                        <div className="font-mono-tabular text-[11px] text-slate-600">
                          NIP. {pembimbing2.nip}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Tim Dewan Penguji */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#0284C7]">
                      <ClipboardCheck className="w-4 h-4 text-[#0284C7]" />
                      <span>Tim Dewan Penguji</span>
                    </div>
                    <div>
                      <div className="text-[11px] font-semibold text-slate-600">Ketua Penguji</div>
                      <div className={`font-bold ${ketuaPenguji ? 'text-[#0F172A]' : 'text-slate-500 italic'}`}>
                        {ketuaPenguji?.name ?? 'Belum Di-plot'}
                      </div>
                      {ketuaPenguji && (
                        <div className="font-mono-tabular text-[11px] text-slate-600">
                          NIP. {ketuaPenguji.nip}
                        </div>
                      )}
                    </div>
                    <div>
                      <div className="text-[11px] font-semibold text-slate-600">Penguji 1</div>
                      <div className={`font-bold ${penguji1 ? 'text-[#0F172A]' : 'text-slate-500 italic'}`}>
                        {penguji1?.name ?? 'Belum Di-plot'}
                      </div>
                      {penguji1 && (
                        <div className="font-mono-tabular text-[11px] text-slate-600">
                          NIP. {penguji1.nip}
                        </div>
                      )}
                    </div>
                    <div>
                      <div className="text-[11px] font-semibold text-slate-600">Penguji 2</div>
                      <div className={`font-bold ${penguji2 ? 'text-[#0F172A]' : 'text-slate-500 italic'}`}>
                        {penguji2?.name ?? 'Belum Di-plot'}
                      </div>
                      {penguji2 && (
                        <div className="font-mono-tabular text-[11px] text-slate-600">
                          NIP. {penguji2.nip}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-base font-bold text-amber-950">
                <Clock className="w-5 h-5 text-[#D97706] shrink-0" />
                <span>Menunggu Penjadwalan oleh Admin</span>
              </div>
              <p className="text-sm text-amber-900 leading-relaxed">
                Pendaftaran Anda (Judul TA &amp; Pembimbing 1:{' '}
                <strong>{pembimbing1?.name ?? 'Belum Di-plot'}</strong>, Pembimbing 2:{' '}
                <strong>{pembimbing2?.name ?? 'Belum Di-plot'}</strong>) sudah tercatat. Jadwal Ujian, Panitera, dan Daftar Tim Penguji akan otomatis tampil setelah penjadwalan ditetapkan oleh Admin.
              </p>
            </div>
          )}

          {/* Ringkasan Berkas Terunggah & Cetak Kartu Peserta Ujian */}
          <div className="border border-slate-300 rounded-xl p-4 bg-white flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="space-y-1.5 flex-1">
              <h3 className="text-base sm:text-lg font-bold text-[#0F172A]">
                3. Cetak Kartu Peserta Ujian
              </h3>
              <div className="text-xs sm:text-sm text-slate-700">
                <strong>Berkas Naskah Word:</strong>{' '}
                {selectedExam.manuscript.uploaded ? (
                  <span className="font-mono-tabular font-semibold text-emerald-800">
                    {selectedExam.manuscript.fileName} ({selectedExam.manuscript.fileSize}) · Terintegrasi
                  </span>
                ) : (
                  <span className="font-semibold text-amber-800">
                    Belum diunggah (silakan unggah pada tab Profil, Berkas &amp; Daftar)
                  </span>
                )}
              </div>
              {!canPrintCard ? (
                <div className="p-2.5 rounded-lg bg-slate-100 border border-slate-300 text-slate-800 text-xs leading-relaxed">
                  <strong className="text-[#0F172A]">Tombol Cetak Masih Terkunci:</strong>{' '}
                  {!selectedExam.manuscript.uploaded
                    ? 'Lengkapi unggahan berkas Word (.doc/.docx) di tab Profil, Berkas & Daftar terlebih dahulu.'
                    : 'Menunggu penetapan jadwal ujian dan Tim Penguji oleh Admin.'}
                </div>
              ) : (
                <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-950 text-xs font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>Syarat terpenuhi! Jadwal terbit &amp; naskah Word sudah terverifikasi.</span>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={!canPrintCard}
              onClick={() => openDocumentPreview('kartu', selectedExam.id)}
              className={`inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[46px] rounded-lg text-sm sm:text-base font-bold transition-colors shrink-0 ${
                canPrintCard
                  ? 'bg-[#16A34A] hover:bg-[#15803D] text-white cursor-pointer shadow-sm'
                  : 'bg-slate-200 text-slate-500 border border-slate-300 cursor-not-allowed'
              }`}
            >
              {canPrintCard ? (
                <>
                  <Printer className="w-5 h-5 shrink-0" />
                  <span>Cetak Kartu Ujian</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>Cetak Kartu Ujian (Terkunci)</span>
                </>
              )}
            </button>
          </div>
        </section>
      )}

      {/* ALUR 4 & 5: FILE HASIL KOREKSI WORD & RINGKASAN CATATAN REVISI */}
      {showSection('revisi') && (
        <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-xs space-y-4">
          {/* File Hasil Koreksi Word */}
          <div className="border border-slate-300 rounded-xl p-4 bg-[#F8FAFC] space-y-3">
            <div>
              <h3 className="text-base sm:text-lg font-bold text-[#0F172A]">
                5. File Hasil Koreksi dari Dewan Penguji (Otomatis Terintegrasi)
              </h3>
              <p className="text-sm text-slate-600">
                Dokumen Word hasil koreksi yang diunggah oleh Ketua Penguji, Penguji 1, dan Penguji 2 dapat langsung Anda unduh di sini.
              </p>
            </div>

            {uploadedCorrections.length === 0 ? (
              <div className="p-3.5 rounded-lg bg-white border border-slate-200 text-sm text-slate-600">
                Belum ada file hasil koreksi yang diunggah oleh Dewan Penguji.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {uploadedCorrections.map(({ slot, label }) => {
                  const corr = selectedExam.examinerEvaluations[slot].correctionFile;
                  return (
                    <div
                      key={slot}
                      className="bg-white border border-emerald-300 rounded-lg p-3.5 flex flex-col justify-between gap-2.5"
                    >
                      <div>
                        <div className="text-sm font-bold text-emerald-800">{label}</div>
                        <div className="text-xs font-mono-tabular font-semibold text-[#0F172A] break-all mt-1">
                          {corr.fileName}
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          {corr.fileSize} · {corr.uploadedAt}
                        </div>
                        {corr.notes && <p className="text-xs text-slate-700 mt-1.5">{corr.notes}</p>}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDownloadCorrectionWord(slot, label)}
                        className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 min-h-[40px] rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                      >
                        <Download className="w-4 h-4 shrink-0" />
                        <span>Unduh Koreksi ({label})</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Ringkasan Catatan & Batas Hari Revisi */}
          <div className="border border-slate-300 rounded-xl p-4 bg-white space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-2.5 border-b border-slate-200">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-[#0F172A]">
                  6. Ringkasan Catatan &amp; Batas Hari Revisi Dewan Penguji
                </h3>
                <p className="text-sm text-slate-600">
                  Keputusan ujian, batas waktu perbaikan, dan catatan revisi dari Dewan Penguji.
                </p>
              </div>

              {(() => {
                const ketuaEval =
                  selectedExam.examType === 'Proposal'
                    ? selectedExam.examinerEvaluations.ketuaPenguji.proposal
                    : selectedExam.examinerEvaluations.ketuaPenguji.skripsi;
                return (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span
                      className={`px-3 py-1 rounded-lg text-xs font-bold border ${
                        ketuaEval.status
                          ? 'bg-sky-50 border-sky-300 text-[#0369A1]'
                          : 'bg-slate-100 border-slate-300 text-slate-700'
                      }`}
                    >
                      Keputusan:{' '}
                      {ketuaEval.status
                        ? formatOfficialOutcomeLabel(ketuaEval.status)
                        : 'Menunggu Penilaian'}
                    </span>
                    {ketuaEval.submitted && (
                      <span className="px-3 py-1 rounded-lg text-xs font-bold bg-amber-50 border border-amber-300 text-amber-950 font-mono-tabular">
                        Batas Revisi: {ketuaEval.revisionDays} Hari Kalender
                      </span>
                    )}
                  </div>
                );
              })()}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {EXAMINER_SLOTS.map(({ slot, label }) => {
                const ev =
                  selectedExam.examType === 'Proposal'
                    ? selectedExam.examinerEvaluations[slot].proposal
                    : selectedExam.examinerEvaluations[slot].skripsi;
                const lecId =
                  slot === 'ketuaPenguji'
                    ? selectedExam.ketuaPengujiId
                    : slot === 'penguji1'
                      ? selectedExam.penguji1Id
                      : selectedExam.penguji2Id;
                const lec = findLecturer(lecturers, lecId);
                const isEvaluated =
                  selectedExam.examType === 'Proposal'
                    ? ev.submitted
                    : ev.submitted &&
                      selectedExam.examinerEvaluations[slot].skripsi.examScore !== null;

                return (
                  <div
                    key={slot}
                    className={`rounded-lg border p-3.5 space-y-1.5 ${
                      isEvaluated
                        ? 'bg-[#F8FAFC] border-slate-300'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#0284C7]">{label}</span>
                      <span
                        className={`text-xs font-bold ${
                          isEvaluated ? 'text-emerald-800' : 'text-slate-500'
                        }`}
                      >
                        {isEvaluated
                          ? slot === 'ketuaPenguji'
                            ? `Batas ${ev.revisionDays} Hari`
                            : 'Sudah Dinilai'
                          : 'Belum Dinilai'}
                      </span>
                    </div>
                    {isEvaluated && lec && (
                      <div className="text-xs font-bold text-[#0F172A]">{lec.name}</div>
                    )}
                    <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                      {isEvaluated && ev.revisionNotes
                        ? ev.revisionNotes
                        : isEvaluated
                          ? 'Tidak ada catatan revisi tambahan.'
                          : 'Belum ada catatan revisi yang diinput.'}
                    </p>
                  </div>
                );
              })}
            </div>

            {(() => {
              const baOpenForStudent =
                isBeritaAcaraReady(selectedExam) &&
                Boolean(selectedExam.schedule.beritaAcaraNumber?.trim());
              return (
                <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="text-xs sm:text-sm text-slate-600">
                    Unduh dokumen resmi hasil evaluasi sidang dalam format PDF 1 halaman A4.
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      disabled={!selectedExam.schedule.isScheduled}
                      onClick={() => openDocumentPreview('lembar_revisi', selectedExam.id)}
                      className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-lg text-xs sm:text-sm font-bold border transition-colors ${
                        selectedExam.schedule.isScheduled
                          ? 'bg-white hover:bg-sky-50 border-slate-300 text-[#0F172A] cursor-pointer'
                          : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      <FileText className="w-4 h-4 text-[#0284C7] shrink-0" />
                      <span>Unduh Lembar Revisi (PDF)</span>
                    </button>

                    <button
                      type="button"
                      disabled={!baOpenForStudent}
                      onClick={() => openDocumentPreview('berita_acara', selectedExam.id)}
                      className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-lg text-xs sm:text-sm font-bold transition-colors ${
                        baOpenForStudent
                          ? 'bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer shadow-xs'
                          : 'bg-slate-200 text-slate-500 border border-slate-300 cursor-not-allowed'
                      }`}
                    >
                      {baOpenForStudent ? (
                        <>
                          <Printer className="w-4 h-4 shrink-0" />
                          <span>Unduh Berita Acara (PDF)</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-4 h-4 shrink-0" />
                          <span>Berita Acara (Belum Terbuka)</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </section>
      )}

      {/* Modal Konfirmasi Pas Foto Ujian (Muncul saat foto dipilih) */}
      {pendingPhotoUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/70 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="photo-confirm-modal-title"
        >
          <div className="bg-white border border-slate-300 rounded-xl max-w-lg w-full p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <h3 id="photo-confirm-modal-title" className="text-lg font-bold text-[#0F172A]">
                  Konfirmasi Pas Foto Ujian
                </h3>
                <p className="text-sm text-slate-600">
                  {pendingPhotoName} ({pendingPhotoSize} &le; 500 KB)
                </p>
              </div>
              <button
                type="button"
                onClick={handleCancelPendingPhoto}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-sm font-bold text-[#0F172A] cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span>Tutup</span>
              </button>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-4">
              <div className="w-28 h-36 rounded-lg border-2 border-slate-300 overflow-hidden bg-slate-100 shrink-0">
                <img
                  src={pendingPhotoUrl}
                  alt="Pratinjau pas foto baru"
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="bg-amber-50 border border-amber-300 rounded-lg p-3.5 text-sm text-amber-950 space-y-1.5 flex-1">
                <div className="font-extrabold uppercase text-xs tracking-wide">
                  Peringatan Syarat Wajib Pas Foto:
                </div>
                <ul className="space-y-1 font-semibold">
                  <li>• Foto wajib berlatar belakang merah</li>
                  <li>• Mahasiswa wajib memakai jas almamater</li>
                  <li>• Ukuran file maksimal 500 KB</li>
                </ul>
              </div>
            </div>

            <label className="flex items-start gap-3 p-3.5 rounded-lg bg-[#F8FAFC] border border-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={photoConfirmChecked}
                onChange={(e) => setPhotoConfirmChecked(e.target.checked)}
                className="mt-1 w-5 h-5 accent-[#0284C7] rounded cursor-pointer shrink-0"
              />
              <span className="text-sm sm:text-base font-semibold text-[#0F172A] leading-snug">
                Saya memastikan pas foto ini sudah <strong>berlatar belakang merah</strong>,{' '}
                <strong>memakai jas almamater</strong>, dan sesuai untuk Kartu Ujian &amp; Berita Acara.
              </span>
            </label>

            <div className="flex flex-col sm:flex-row justify-end gap-2.5">
              <button
                type="button"
                onClick={handleCancelPendingPhoto}
                className="px-5 py-2.5 min-h-[44px] rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-base font-bold text-[#0F172A] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={!photoConfirmChecked}
                onClick={handleSavePhoto}
                className="inline-flex items-center justify-center gap-2 px-6 py-2.5 min-h-[44px] rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 disabled:text-slate-600 text-white text-base font-bold transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <span>Simpan Pas Foto</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
