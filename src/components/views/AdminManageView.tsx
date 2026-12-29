import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  KeyRound,
  Mail,
  MapPin,
  PenTool,
  Phone,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Upload,
  UserCheck,
  Users,
  Video,
  X,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { useExam } from '../../context/ExamContext';
import { DEFAULT_ACADEMIC_YEAR, SPECIAL_PRODI } from '../../data/initialData';
import { ExamType, StudentClassType } from '../../types/exam';
import {
  computeActualExamElapsedSeconds,
  findLecturer,
  formatExamTypeLabel,
  formatIndonesianDate,
  formatTimerClock,
  isExamFullyGraded,
  resolveExamActualDuration,
} from '../../utils/pdfUtils';
import {
  AdminInvitationModal,
  AdminPlottingScheduleModal,
  AdminRecapModal,
} from '../AdminOfficialModals';
import { BulkPlottingPanel } from '../BulkPlottingPanel';
import {
  MIN_LECTURER_BUFFER_MINUTES,
  parseTimeRangeMinutes,
  validateSingleScheduleConflicts,
} from '../../utils/plottingValidation';
import { SearchableSelect } from '../SearchableSelect';
import { SignaturePad } from '../SignaturePad';

type AdminSection = 'scheduling' | 'accounts';
type AdminTab = 'mahasiswa' | 'dosen' | 'panitera';
type ScheduleStatusFilter = 'semua' | 'selesai' | 'terjadwal' | 'belum_terjadwal';
type PageSizeOption = 5 | 15 | 30 | 50 | 100;

const PAGE_SIZE_OPTIONS: PageSizeOption[] = [5, 15, 30, 50, 100];

interface BulkStudentPreview {
  name: string;
  nim: string;
  prodi: string;
  kelas: StudentClassType;
  semester: string;
  academicYear: string;
  password?: string;
}

interface BulkDosenPreview {
  name: string;
  nip: string;
  expertise: string;
  roleCapability: ('penguji' | 'pembimbing')[];
  password?: string;
}

interface BulkPaniteraPreview {
  name: string;
  nip: string;
  unit: string;
  password?: string;
}

interface DeleteTarget {
  type: AdminTab;
  id: string;
  label: string;
  subLabel: string;
}

function downloadExcelTemplate(
  filename: string,
  sheetName: string,
  headers: string[],
  sampleRows: string[][]
) {
  const worksheet = XLSX.utils.aoa_to_sheet([headers, ...sampleRows]);
  worksheet['!cols'] = headers.map((header, colIdx) => {
    const maxLen = Math.max(
      header.length,
      ...sampleRows.map((row) => (row[colIdx] || '').length)
    );
    return { wch: Math.min(Math.max(maxLen + 4, 18), 54) };
  });
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
  XLSX.writeFile(workbook, filename);
}

function parseRoleCapability(raw: string): ('penguji' | 'pembimbing')[] {
  const lower = raw.toLowerCase();
  const hasPembimbing = lower.includes('pembimbing');
  const hasPenguji = lower.includes('penguji');
  if (hasPembimbing && hasPenguji) return ['pembimbing', 'penguji'];
  if (hasPembimbing) return ['pembimbing'];
  if (hasPenguji) return ['penguji'];
  return ['pembimbing', 'penguji'];
}

function formatRoleLabel(caps: ('penguji' | 'pembimbing')[]): string {
  const hasPem = caps.includes('pembimbing');
  const hasPeng = caps.includes('penguji');
  if (hasPem && hasPeng) return 'Pembimbing & Penguji';
  if (hasPem) return 'Pembimbing';
  return 'Penguji';
}

export function AdminManageView() {
  const {
    exams,
    lecturers,
    paniteras,
    selectedExam,
    setSelectedExamId,
    kaprodiConfig,
    updateKaprodiConfig,
    userSignatures,
    clearUserSignature,
    examTimers,
    updateScheduleAndPlotting,
    addStudentAccount,
    bulkAddStudents,
    deleteStudentAccount,
    addLecturerAccount,
    bulkAddLecturers,
    deleteLecturerAccount,
    addPaniteraAccount,
    bulkAddPaniteras,
    deletePaniteraAccount,
    updateAccountPassword,
    showToast,
  } = useExam();

  const [adminSection, setAdminSection] = useState<AdminSection>('scheduling');
  const [showInvitationModal, setShowInvitationModal] = useState(false);
  const [showPlottingModal, setShowPlottingModal] = useState(false);
  const [showRecapModal, setShowRecapModal] = useState(false);

  // --- Scheduling & Plotting Admin State ---
  const [schedStatusFilter, setSchedStatusFilter] = useState<ScheduleStatusFilter>('semua');
  const [schedTypeFilter, setSchedTypeFilter] = useState<'semua' | ExamType>('semua');
  const [schedClassFilter, setSchedClassFilter] = useState('semua');
  const [schedSearchQuery, setSchedSearchQuery] = useState('');

  const [schedDate, setSchedDate] = useState(
    selectedExam?.schedule.date || new Date().toISOString().slice(0, 10)
  );
  const [schedTime, setSchedTime] = useState(selectedExam?.schedule.time || '09:00 - 10:05 WIB');
  const [schedRoom, setSchedRoom] = useState(selectedExam?.schedule.room || '');
  const [schedZoom, setSchedZoom] = useState(selectedExam?.schedule.zoomLink || '');
  const [schedPaniteraId, setSchedPaniteraId] = useState(selectedExam?.schedule.paniteraId || '');
  const [schedP1Id, setSchedP1Id] = useState(selectedExam?.pembimbing1Id || '');
  const [schedP2Id, setSchedP2Id] = useState(selectedExam?.pembimbing2Id || '');
  const [schedKetuaId, setSchedKetuaId] = useState(selectedExam?.ketuaPengujiId || '');
  const [schedPenguji1Id, setSchedPenguji1Id] = useState(selectedExam?.penguji1Id || '');
  const [schedPenguji2Id, setSchedPenguji2Id] = useState(selectedExam?.penguji2Id || '');

  // --- Kaprodi Identity State ---
  const [kaprodiLecturerId, setKaprodiLecturerId] = useState(kaprodiConfig.lecturerId || '');
  const [kaprodiName, setKaprodiName] = useState(kaprodiConfig.name);
  const [kaprodiNip, setKaprodiNip] = useState(kaprodiConfig.nip);

  useEffect(() => {
    setKaprodiLecturerId(kaprodiConfig.lecturerId || '');
    setKaprodiName(kaprodiConfig.name);
    setKaprodiNip(kaprodiConfig.nip);
  }, [kaprodiConfig]);

  useEffect(() => {
    if (!selectedExam) {
      setSchedDate(new Date().toISOString().slice(0, 10));
      setSchedTime('09:00 - 10:05 WIB');
      setSchedRoom('');
      setSchedZoom('');
      setSchedPaniteraId('');
      setSchedP1Id('');
      setSchedP2Id('');
      setSchedKetuaId('');
      setSchedPenguji1Id('');
      setSchedPenguji2Id('');
      return;
    }
    setSchedDate(selectedExam.schedule.date || new Date().toISOString().slice(0, 10));
    setSchedTime(selectedExam.schedule.time || '09:00 - 10:05 WIB');
    setSchedRoom(selectedExam.schedule.room || '');
    setSchedZoom(selectedExam.schedule.zoomLink || '');
    setSchedPaniteraId(selectedExam.schedule.paniteraId || '');
    setSchedP1Id(selectedExam.pembimbing1Id || '');
    setSchedP2Id(selectedExam.pembimbing2Id || '');
    setSchedKetuaId(selectedExam.ketuaPengujiId || '');
    setSchedPenguji1Id(selectedExam.penguji1Id || '');
    setSchedPenguji2Id(selectedExam.penguji2Id || '');
  }, [selectedExam]);

  // --- Account Management State ---
  const [activeTab, setActiveTab] = useState<AdminTab>('mahasiswa');
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [passwordTarget, setPasswordTarget] = useState<DeleteTarget | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // --- Form Tambah Satuan: Mahasiswa ---
  const [mhsName, setMhsName] = useState('');
  const [mhsNim, setMhsNim] = useState('');
  const [mhsProdi] = useState(SPECIAL_PRODI);
  const [mhsKelas, setMhsKelas] = useState<StudentClassType>('Reguler');
  const [mhsSemester, setMhsSemester] = useState('Semester VIII');
  const [mhsAcademicYear, setMhsAcademicYear] = useState(DEFAULT_ACADEMIC_YEAR);

  // --- Form Tambah Satuan: Dosen ---
  const [dosName, setDosName] = useState('');
  const [dosNip, setDosNip] = useState('');
  const [dosExpertise, setDosExpertise] = useState('Teknik Radiodiagnostik & Pencitraan');
  const [dosRole, setDosRole] = useState<'both' | 'pembimbing' | 'penguji'>('both');

  // --- Form Tambah Satuan: Panitera ---
  const [panName, setPanName] = useState('');
  const [panNip, setPanNip] = useState('');
  const [panUnit, setPanUnit] = useState('Panitera Akademik JTRR');

  // --- Bulk Upload State ---
  const bulkInputRef = useRef<HTMLInputElement | null>(null);
  const [bulkFileName, setBulkFileName] = useState('');
  const [previewStudents, setPreviewStudents] = useState<BulkStudentPreview[]>([]);
  const [previewDosens, setPreviewDosens] = useState<BulkDosenPreview[]>([]);
  const [previewPaniteras, setPreviewPaniteras] = useState<BulkPaniteraPreview[]>([]);
  const [showPreviewPasswords, setShowPreviewPasswords] = useState(false);

  // --- Filter, Pencarian & Pagination Daftar Akun Terdaftar ---
  const [accountSearchQuery, setAccountSearchQuery] = useState('');
  const [adminClassFilter, setAdminClassFilter] = useState('semua');
  const [accountsPageSize, setAccountsPageSize] = useState<PageSizeOption>(15);
  const [accountsPage, setAccountsPage] = useState(1);

  const clearBulkPreview = () => {
    setBulkFileName('');
    setPreviewStudents([]);
    setPreviewDosens([]);
    setPreviewPaniteras([]);
    setShowPreviewPasswords(false);
    if (bulkInputRef.current) bulkInputRef.current.value = '';
  };

  const handleSwitchTab = (tab: AdminTab) => {
    setActiveTab(tab);
    setAccountSearchQuery('');
    setAdminClassFilter('semua');
    setAccountsPage(1);
    clearBulkPreview();
  };

  const singleScheduleConflicts = useMemo(() => {
    if (!selectedExam) return [];
    if (!schedDate || !schedTime.trim()) return [];
    return validateSingleScheduleConflicts(
      {
        examId: selectedExam.id,
        studentNim: selectedExam.student.nim,
        studentName: selectedExam.student.name,
        examType: selectedExam.examType,
        dateStr: schedDate,
        timeStr: schedTime.trim(),
        room: schedRoom.trim(),
        pembimbing1Id: schedP1Id,
        pembimbing2Id: schedP2Id,
        ketuaPengujiId: schedKetuaId,
        penguji1Id: schedPenguji1Id,
        penguji2Id: schedPenguji2Id,
      },
      exams,
      lecturers,
      selectedExam.id
    );
  }, [
    selectedExam,
    schedDate,
    schedTime,
    schedRoom,
    schedP1Id,
    schedP2Id,
    schedKetuaId,
    schedPenguji1Id,
    schedPenguji2Id,
    exams,
    lecturers,
  ]);

  const handleSaveAdminSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedExam) {
      showToast(
        'Belum Ada Peserta Dipilih',
        'Silakan tambahkan akun mahasiswa terlebih dahulu sebelum menyimpan jadwal sidang.',
        'warning'
      );
      return;
    }
    if (!parseTimeRangeMinutes(schedTime)) {
      showToast(
        'Format Waktu Tidak Valid',
        'Gunakan format rentang jam, contoh: 09:00 - 10:05 WIB (jam selesai harus lebih akhir dari jam mulai).',
        'warning'
      );
      return;
    }
    if (!schedPaniteraId) {
      showToast(
        'Pilih Panitera Bertugas',
        'Silakan pilih Panitera yang bertugas untuk jadwal ujian ini sebelum menyimpan.',
        'warning'
      );
      return;
    }
    if (singleScheduleConflicts.length > 0) {
      showToast(
        `Bentrok Jadwal Dosen (${singleScheduleConflicts.length} Temuan)`,
        singleScheduleConflicts[0].message,
        'warning'
      );
      return;
    }
    updateScheduleAndPlotting(selectedExam.id, {
      examType: selectedExam.examType,
      schedule: {
        ...selectedExam.schedule,
        isScheduled: true,
        date: schedDate,
        time: schedTime.trim(),
        room: schedRoom.trim(),
        zoomLink: schedZoom.trim(),
        paniteraId: schedPaniteraId,
      },
      pembimbing1Id: schedP1Id,
      pembimbing2Id: schedP2Id,
      ketuaPengujiId: schedKetuaId,
      penguji1Id: schedPenguji1Id,
      penguji2Id: schedPenguji2Id,
    });
  };

  const handleSaveKaprodi = (e: React.FormEvent) => {
    e.preventDefault();
    if (!kaprodiName.trim() || !kaprodiNip.trim()) {
      showToast(
        'Identitas Kaprodi Belum Lengkap',
        'Nama dan NIP Kaprodi wajib diisi.',
        'warning'
      );
      return;
    }
    updateKaprodiConfig({
      lecturerId: kaprodiLecturerId || undefined,
      name: kaprodiName.trim(),
      nip: kaprodiNip.trim(),
    });
  };

  const handleAddStudent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mhsName.trim() || !mhsNim.trim() || !mhsKelas.trim()) {
      showToast('Data Belum Lengkap', 'Nama, NIM, dan Kelas mahasiswa wajib diisi.', 'warning');
      return;
    }
    addStudentAccount({
      name: mhsName.trim(),
      nim: mhsNim.trim(),
      prodi: mhsProdi,
      kelas: mhsKelas.trim(),
      semester: mhsSemester.trim() || 'Semester VIII',
      academicYear: mhsAcademicYear.trim() || DEFAULT_ACADEMIC_YEAR,
    });
    setMhsName('');
    setMhsNim('');
  };

  const handleAddDosen = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dosName.trim() || !dosNip.trim()) {
      showToast('Data Belum Lengkap', 'Nama dan NIP dosen wajib diisi.', 'warning');
      return;
    }
    const roleCapability: ('penguji' | 'pembimbing')[] =
      dosRole === 'both'
        ? ['pembimbing', 'penguji']
        : dosRole === 'pembimbing'
          ? ['pembimbing']
          : ['penguji'];

    addLecturerAccount({
      name: dosName.trim(),
      nip: dosNip.trim(),
      expertise: dosExpertise.trim() || 'Radiodiagnostik & Radioterapi',
      roleCapability,
    });
    setDosName('');
    setDosNip('');
  };

  const handleAddPanitera = (e: React.FormEvent) => {
    e.preventDefault();
    if (!panName.trim() || !panNip.trim()) {
      showToast('Data Belum Lengkap', 'Nama dan NIP/ID Panitera wajib diisi.', 'warning');
      return;
    }
    addPaniteraAccount({
      name: panName.trim(),
      nip: panNip.trim(),
      unit: panUnit.trim() || 'Panitera Akademik JTRR',
    });
    setPanName('');
    setPanNip('');
  };

  const handleDownloadTemplate = () => {
    if (activeTab === 'mahasiswa') {
      downloadExcelTemplate(
        'template_upload_massal_mahasiswa_jtrr.xlsx',
        'Data Mahasiswa',
        ['Nama Lengkap', 'NIM', 'Program Studi', 'Kelas', 'Semester', 'Tahun Akademik', 'Password'],
        [
          [
            'Rizky Ramadhan',
            'P1337430222088',
            SPECIAL_PRODI,
            'Reguler A',
            'Semester VIII',
            DEFAULT_ACADEMIC_YEAR,
            'Mhs@2026',
          ],
          [
            'Nabila Putri Lestari',
            'P1337430222091',
            SPECIAL_PRODI,
            'RPL Semarang',
            'Semester II (RPL)',
            DEFAULT_ACADEMIC_YEAR,
            'Nabila26',
          ],
        ]
      );
    } else if (activeTab === 'dosen') {
      downloadExcelTemplate(
        'template_upload_massal_dosen_jtrr.xlsx',
        'Data Dosen',
        ['Nama Lengkap & Gelar', 'NIP', 'Bidang Keahlian', 'Status Pembimbing/Penguji', 'Password'],
        [
          [
            'Dr. Wahyu Kurniawan, M.Kes',
            '198007122005011002',
            'CT-Scan & Proteksi Radiasi',
            'Pembimbing & Penguji',
            'Dosen@2026',
          ],
          [
            'Lestari Handayani, S.ST., M.Tr.ID',
            '198703192012122001',
            'Radiografi Pediatrik',
            'Pembimbing',
            'Lestari26',
          ],
        ]
      );
    } else {
      downloadExcelTemplate(
        'template_upload_massal_panitera_jtrr.xlsx',
        'Data Panitera',
        ['Nama Lengkap & Gelar', 'NIP / ID Pegawai', 'Unit / Program Studi', 'Password'],
        [
          [
            'Ratna Dewi Anggraini, S.KM',
            '198511202010122004',
            'Panitera Akademik JTRR · Teknologi Radiologi Pencitraan',
            'Panitera@2026',
          ],
          [
            'Agus Setiawan, A.Md.Rad',
            '199004082015031002',
            'Panitera Akademik JTRR · Teknologi Radiologi Pencitraan',
            'Agus2026',
          ],
        ]
      );
    }
    showToast(
      'Template Excel Diunduh',
      `Template format Excel (.xlsx) lengkap dengan kolom Password untuk kelompok ${activeTab.toUpperCase()} berhasil diunduh.`
    );
  };

  const handleBulkFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.xlsx') && !lowerName.endsWith('.xls')) {
      showToast(
        'Format File Harus Excel (.xlsx / .xls)',
        'Silakan pilih file Microsoft Excel (.xlsx atau .xls) sesuai template.',
        'warning'
      );
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const buffer = reader.result as ArrayBuffer;
        const workbook = XLSX.read(buffer, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        if (!firstSheetName) {
          showToast(
            'File Excel Kosong / Tidak Valid',
            'Pastikan file Excel memiliki minimal satu lembar kerja berisi data.',
            'warning'
          );
          return;
        }
        const sheet = workbook.Sheets[firstSheetName];
        const rawRows = XLSX.utils.sheet_to_json<(string | number | boolean)[]>(sheet, {
          header: 1,
          raw: false,
          defval: '',
        });
        const rows = rawRows
          .map((row) => row.map((cell) => String(cell ?? '').trim()))
          .filter((row) => row.some((cell) => cell.length > 0));

        if (rows.length === 0) {
          showToast(
            'File Kosong / Tidak Valid',
            'Pastikan file Excel berisi baris data sesuai template.',
            'warning'
          );
          return;
        }

        const firstRowLower = rows[0].map((cell) => cell.toLowerCase());
        const firstRowJoined = firstRowLower.join(' ');
        const hasHeader =
          firstRowJoined.includes('nama') ||
          firstRowJoined.includes('nim') ||
          firstRowJoined.includes('nip') ||
          firstRowJoined.includes('password') ||
          firstRowJoined.includes('sandi');
        const dataRows = hasHeader ? rows.slice(1) : rows;
        const detectedPasswordColIdx = hasHeader
          ? firstRowLower.findIndex((cell) => cell.includes('password') || cell.includes('sandi'))
          : -1;

        const detectedKelasColIdx = hasHeader
          ? firstRowLower.findIndex((cell) => cell.includes('kelas'))
          : -1;
        const detectedSemesterColIdx = hasHeader
          ? firstRowLower.findIndex((cell) => cell.includes('semester'))
          : -1;
        const detectedYearColIdx = hasHeader
          ? firstRowLower.findIndex((cell) => cell.includes('tahun'))
          : -1;

        if (dataRows.length === 0) {
          showToast(
            'Belum Ada Baris Data',
            'File Excel hanya berisi header. Tambahkan minimal 1 baris data di bawah header.',
            'warning'
          );
          return;
        }

        clearBulkPreview();
        setBulkFileName(file.name);

        if (activeTab === 'mahasiswa') {
          const parsed: BulkStudentPreview[] = dataRows
            .filter((r) => r[0] && r[1])
            .map((r) => {
              const hasKelasColumn =
                detectedKelasColIdx >= 0 ||
                r.length >= 6 ||
                (detectedPasswordColIdx === -1 && r.length >= 5) ||
                Boolean(r[3] && !/semester/i.test(r[3]));
              const kelasIdx = detectedKelasColIdx >= 0 ? detectedKelasColIdx : 3;
              const kelasRaw = hasKelasColumn ? (r[kelasIdx] || '').trim() : '';
              const kelas: StudentClassType = kelasRaw || 'Reguler';

              const semIdx = detectedSemesterColIdx >= 0 ? detectedSemesterColIdx : hasKelasColumn ? 4 : 3;
              const semester =
                (detectedPasswordColIdx === semIdx ? '' : (r[semIdx] || '').trim()) ||
                'Semester VIII';

              const yearIdx = detectedYearColIdx >= 0 ? detectedYearColIdx : 5;
              const academicYear = hasKelasColumn
                ? (detectedPasswordColIdx === yearIdx ? '' : (r[yearIdx] || '').trim()) ||
                  DEFAULT_ACADEMIC_YEAR
                : DEFAULT_ACADEMIC_YEAR;

              const pwIdx = detectedPasswordColIdx >= 0 ? detectedPasswordColIdx : 6;
              const rawPassword = (r[pwIdx] || '').trim();
              return {
                name: r[0],
                nim: r[1],
                prodi: SPECIAL_PRODI,
                kelas,
                semester,
                academicYear,
                ...(rawPassword ? { password: rawPassword } : {}),
              };
            });
          setPreviewStudents(parsed);
        } else if (activeTab === 'dosen') {
          const parsed: BulkDosenPreview[] = dataRows
            .filter((r) => r[0] && r[1])
            .map((r) => {
              const pwIdx = detectedPasswordColIdx >= 0 ? detectedPasswordColIdx : 4;
              const rawPassword = (r[pwIdx] || '').trim();
              return {
                name: r[0],
                nip: r[1],
                expertise: r[2] || 'Radiodiagnostik & Radioterapi',
                roleCapability: parseRoleCapability(r[3] || 'Pembimbing & Penguji'),
                ...(rawPassword ? { password: rawPassword } : {}),
              };
            });
          setPreviewDosens(parsed);
        } else {
          const parsed: BulkPaniteraPreview[] = dataRows
            .filter((r) => r[0] && r[1])
            .map((r) => {
              const pwIdx = detectedPasswordColIdx >= 0 ? detectedPasswordColIdx : 3;
              const rawPassword = (r[pwIdx] || '').trim();
              return {
                name: r[0],
                nip: r[1],
                unit: r[2] || 'Panitera Akademik JTRR · Teknologi Radiologi Pencitraan',
                ...(rawPassword ? { password: rawPassword } : {}),
              };
            });
          setPreviewPaniteras(parsed);
        }
      } catch {
        showToast(
          'Gagal Membaca File Excel',
          'File Excel tidak dapat diproses. Pastikan format file adalah .xlsx atau .xls yang valid.',
          'warning'
        );
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleConfirmBulkImport = () => {
    if (activeTab === 'mahasiswa' && previewStudents.length > 0) {
      bulkAddStudents(previewStudents);
      clearBulkPreview();
    } else if (activeTab === 'dosen' && previewDosens.length > 0) {
      bulkAddLecturers(previewDosens);
      clearBulkPreview();
    } else if (activeTab === 'panitera' && previewPaniteras.length > 0) {
      bulkAddPaniteras(previewPaniteras);
      clearBulkPreview();
    }
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    if (deleteTarget.type === 'mahasiswa') {
      deleteStudentAccount(deleteTarget.id);
    } else if (deleteTarget.type === 'dosen') {
      deleteLecturerAccount(deleteTarget.id);
    } else {
      deletePaniteraAccount(deleteTarget.id);
    }
    setDeleteTarget(null);
  };

  const openPasswordModal = (target: DeleteTarget) => {
    setPasswordTarget(target);
    setNewPassword('');
    setConfirmPassword('');
    setShowNewPassword(false);
    setPasswordError(null);
  };

  const handleSaveNewPassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordTarget) return;
    const trimmed = newPassword.trim();
    if (trimmed.length < 4) {
      setPasswordError('Password baru minimal 4 karakter.');
      return;
    }
    if (trimmed !== confirmPassword.trim()) {
      setPasswordError('Konfirmasi password baru tidak cocok.');
      return;
    }
    updateAccountPassword(passwordTarget.type, passwordTarget.id, trimmed);
    setPasswordTarget(null);
  };

  const tabs: {
    id: AdminTab;
    label: string;
    count: number;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'mahasiswa', label: 'Akun Mahasiswa', count: exams.length, icon: GraduationCap },
    {
      id: 'dosen',
      label: 'Akun Dosen (Pembimbing & Penguji)',
      count: lecturers.length,
      icon: Users,
    },
    { id: 'panitera', label: 'Akun Panitera', count: paniteras.length, icon: UserCheck },
  ];

  const availableClasses = useMemo(
    () =>
      Array.from(
        new Set(exams.map((ex) => (ex.student.kelas || 'Reguler').trim()).filter(Boolean))
      ).sort((a, b) => a.localeCompare(b, 'id')),
    [exams]
  );

  const classSuggestions = useMemo(
    () => Array.from(new Set(['Reguler', 'RPL', ...availableClasses])),
    [availableClasses]
  );

  // --- Scheduling summary counts & filtering ---
  const schedCountAll = exams.length;
  const schedCountSelesai = exams.filter(
    (ex) => ex.schedule.isScheduled && isExamFullyGraded(ex)
  ).length;
  const schedCountTerjadwal = exams.filter(
    (ex) => ex.schedule.isScheduled && !isExamFullyGraded(ex)
  ).length;
  const schedCountBelum = exams.filter((ex) => !ex.schedule.isScheduled).length;

  const normalizedSchedQuery = schedSearchQuery.trim().toLowerCase();
  const filteredSchedExams = exams.filter((ex) => {
    const isSelesai = ex.schedule.isScheduled && isExamFullyGraded(ex);
    const isTerjadwal = ex.schedule.isScheduled && !isExamFullyGraded(ex);
    const isBelum = !ex.schedule.isScheduled;

    const matchesStatus =
      schedStatusFilter === 'semua'
        ? true
        : schedStatusFilter === 'selesai'
          ? isSelesai
          : schedStatusFilter === 'terjadwal'
            ? isTerjadwal
            : isBelum;

    const matchesType =
      schedTypeFilter === 'semua' ? true : ex.examType === schedTypeFilter;

    const matchesClass =
      schedClassFilter === 'semua' ? true : ex.student.kelas === schedClassFilter;

    const matchesQuery =
      normalizedSchedQuery === ''
        ? true
        : ex.student.name.toLowerCase().includes(normalizedSchedQuery) ||
          ex.student.nim.toLowerCase().includes(normalizedSchedQuery) ||
          ex.student.kelas.toLowerCase().includes(normalizedSchedQuery);

    return matchesStatus && matchesType && matchesClass && matchesQuery;
  });

  // --- Registered Accounts Filtering & Pagination ---
  const normalizedAdminSearch = accountSearchQuery.trim().toLowerCase();
  const filteredAdminExams = exams.filter((ex) => {
    const matchesClass =
      adminClassFilter === 'semua' ? true : ex.student.kelas === adminClassFilter;
    const matchesSearch =
      normalizedAdminSearch === ''
        ? true
        : ex.student.name.toLowerCase().includes(normalizedAdminSearch) ||
          ex.student.nim.toLowerCase().includes(normalizedAdminSearch) ||
          ex.student.kelas.toLowerCase().includes(normalizedAdminSearch);
    return matchesClass && matchesSearch;
  });
  const filteredAdminLecturers = lecturers.filter((lec) =>
    normalizedAdminSearch === ''
      ? true
      : lec.name.toLowerCase().includes(normalizedAdminSearch) ||
        lec.nip.toLowerCase().includes(normalizedAdminSearch)
  );
  const filteredAdminPaniteras = paniteras.filter((pan) =>
    normalizedAdminSearch === ''
      ? true
      : pan.name.toLowerCase().includes(normalizedAdminSearch) ||
        pan.nip.toLowerCase().includes(normalizedAdminSearch)
  );

  const totalAccountItems =
    activeTab === 'mahasiswa'
      ? filteredAdminExams.length
      : activeTab === 'dosen'
        ? filteredAdminLecturers.length
        : filteredAdminPaniteras.length;

  const totalAccountPages = Math.max(1, Math.ceil(totalAccountItems / accountsPageSize));
  const safeAccountsPage = Math.min(accountsPage, totalAccountPages);
  const pageStartIdx = (safeAccountsPage - 1) * accountsPageSize;
  const pageEndIdx = Math.min(pageStartIdx + accountsPageSize, totalAccountItems);

  const pagedAdminExams = filteredAdminExams.slice(pageStartIdx, pageStartIdx + accountsPageSize);
  const pagedAdminLecturers = filteredAdminLecturers.slice(
    pageStartIdx,
    pageStartIdx + accountsPageSize
  );
  const pagedAdminPaniteras = filteredAdminPaniteras.slice(
    pageStartIdx,
    pageStartIdx + accountsPageSize
  );

  useEffect(() => {
    setAccountsPage(1);
  }, [activeTab, accountSearchQuery, adminClassFilter, accountsPageSize]);

  const hasBulkPreview =
    (activeTab === 'mahasiswa' && previewStudents.length > 0) ||
    (activeTab === 'dosen' && previewDosens.length > 0) ||
    (activeTab === 'panitera' && previewPaniteras.length > 0);

  return (
    <div className="space-y-6">
      {/* Header Panel Admin Master Data, Penjadwalan & Rekapitulasi */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <div className="text-sm font-bold text-[#0284C7]">
              Panel Administrator Sistem · Penjadwalan, Plotting, Akun &amp; Rekapitulasi
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#0F172A]">
              Kendali Terpusat Admin E-XPOSE
            </h2>
            <p className="text-base text-slate-600 mt-1">
              Kelola jadwal ujian &amp; plotting Panitera/Pembimbing/Penguji, terbitkan undangan jadwal lengkap (TTD Kaprodi) di bagian penjadwalan, ekspor hasil plotting &amp; laporan rekapitulasi, serta kelola akun pengguna.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 shrink-0">
            <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg px-4 py-2.5 text-center">
              <div className="text-xs font-semibold text-slate-600">Mahasiswa</div>
              <div className="font-mono-tabular text-xl font-bold text-[#0F172A]">
                {exams.length}
              </div>
            </div>
            <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg px-4 py-2.5 text-center">
              <div className="text-xs font-semibold text-slate-600">Dosen</div>
              <div className="font-mono-tabular text-xl font-bold text-[#0284C7]">
                {lecturers.length}
              </div>
            </div>
            <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg px-4 py-2.5 text-center">
              <div className="text-xs font-semibold text-slate-600">Panitera</div>
              <div className="font-mono-tabular text-xl font-bold text-[#D97706]">
                {paniteras.length}
              </div>
            </div>
          </div>
        </div>

        {/* Navigasi Mode Admin + Tombol Undangan & Laporan Rekapitulasi */}
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
          <div className="flex flex-wrap gap-2.5" role="tablist" aria-label="Menu Utama Admin">
            <button
              type="button"
              role="tab"
              aria-selected={adminSection === 'scheduling'}
              onClick={() => setAdminSection('scheduling')}
              className={`inline-flex items-center gap-2.5 px-5 py-3 min-h-[48px] rounded-lg border text-base font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                adminSection === 'scheduling'
                  ? 'bg-[#0F172A] border-[#0F172A] text-white shadow-xs'
                  : 'bg-[#F8FAFC] border-slate-300 text-[#0F172A] hover:bg-slate-100'
              }`}
            >
              <Calendar
                className={`w-5 h-5 shrink-0 ${
                  adminSection === 'scheduling' ? 'text-sky-300' : 'text-[#0284C7]'
                }`}
              />
              <span>Penjadwalan, Plotting &amp; Kaprodi</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={adminSection === 'accounts'}
              onClick={() => setAdminSection('accounts')}
              className={`inline-flex items-center gap-2.5 px-5 py-3 min-h-[48px] rounded-lg border text-base font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                adminSection === 'accounts'
                  ? 'bg-[#0F172A] border-[#0F172A] text-white shadow-xs'
                  : 'bg-[#F8FAFC] border-slate-300 text-[#0F172A] hover:bg-slate-100'
              }`}
            >
              <Users
                className={`w-5 h-5 shrink-0 ${
                  adminSection === 'accounts' ? 'text-sky-300' : 'text-[#0284C7]'
                }`}
              />
              <span>Manajemen Akun Pengguna</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowPlottingModal(true)}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[46px] rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-sm sm:text-base font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            >
              <ClipboardList className="w-4 h-4 shrink-0" />
              <span>Hasil Plotting Jadwal (PDF &amp; Excel)</span>
            </button>

            <button
              type="button"
              onClick={() => setShowRecapModal(true)}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[46px] rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm sm:text-base font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            >
              <BarChart3 className="w-4 h-4 shrink-0" />
              <span>Laporan Rekapitulasi (PDF &amp; Excel)</span>
            </button>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* BAGIAN 1: PENJADWALAN, PLOTTING PANITERA/DOSEN & PENGATURAN KAPRODI */}
      {/* ================================================================= */}
      {adminSection === 'scheduling' && (
        <div className="space-y-6">
          {/* Penjadwalan & Plotting Massal (Unduh Template & Unggah File + Validasi Bentrok 20 Menit) */}
          <BulkPlottingPanel />

          {/* Tabel Penjadwalan & Plotting Admin dengan Filter Kelas, Pencarian & Warna Status */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 shadow-xs space-y-5">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
              <div>
                <h3 className="text-xl font-bold text-[#0F172A]">
                  Daftar Peserta &amp; Plotting Penjadwalan Ujian
                </h3>
                <p className="text-sm sm:text-base text-slate-600">
                  Pilih peserta di bawah untuk mengatur tanggal, ruangan, <strong>Panitera bertugas</strong>, Tim Pembimbing, dan Dewan Penguji.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-900">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
                  <span>Sudah Selesai: {schedCountSelesai}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-100 border border-sky-300 text-[#0369A1]">
                  <span className="w-2.5 h-2.5 rounded-full bg-sky-500" />
                  <span>Terjadwal: {schedCountTerjadwal}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-yellow-100 border border-yellow-400 text-yellow-900">
                  <span className="w-2.5 h-2.5 rounded-full bg-yellow-500" />
                  <span>Belum Terjadwal: {schedCountBelum}</span>
                </span>
              </div>
            </div>

            {/* Filter Status (Warna Khusus: Hijau, Biru Muda, Kuning) & Jenis Sidang */}
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter Status Jadwal">
                <button
                  type="button"
                  onClick={() => setSchedStatusFilter('semua')}
                  className={`inline-flex items-center gap-2 px-4 py-2 min-h-[42px] rounded-full text-sm font-bold border transition-colors cursor-pointer ${
                    schedStatusFilter === 'semua'
                      ? 'bg-[#0F172A] border-[#0F172A] text-white'
                      : 'bg-[#F8FAFC] border-slate-300 text-[#0F172A] hover:bg-slate-100'
                  }`}
                >
                  <span>Semua</span>
                  <span className="font-mono-tabular px-2 py-0.5 rounded-full text-xs bg-black/15">
                    {schedCountAll}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setSchedStatusFilter('selesai')}
                  className={`inline-flex items-center gap-2 px-4 py-2 min-h-[42px] rounded-full text-sm font-bold border transition-colors cursor-pointer ${
                    schedStatusFilter === 'selesai'
                      ? 'bg-emerald-600 border-emerald-700 text-white shadow-xs'
                      : 'bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100'
                  }`}
                >
                  <span>Sudah Selesai</span>
                  <span className="font-mono-tabular px-2 py-0.5 rounded-full text-xs bg-black/15">
                    {schedCountSelesai}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setSchedStatusFilter('terjadwal')}
                  className={`inline-flex items-center gap-2 px-4 py-2 min-h-[42px] rounded-full text-sm font-bold border transition-colors cursor-pointer ${
                    schedStatusFilter === 'terjadwal'
                      ? 'bg-sky-500 border-sky-600 text-white shadow-xs'
                      : 'bg-sky-50 border-sky-300 text-[#0369A1] hover:bg-sky-100'
                  }`}
                >
                  <span>Terjadwal</span>
                  <span className="font-mono-tabular px-2 py-0.5 rounded-full text-xs bg-black/15">
                    {schedCountTerjadwal}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setSchedStatusFilter('belum_terjadwal')}
                  className={`inline-flex items-center gap-2 px-4 py-2 min-h-[42px] rounded-full text-sm font-bold border transition-colors cursor-pointer ${
                    schedStatusFilter === 'belum_terjadwal'
                      ? 'bg-yellow-400 border-yellow-500 text-[#0F172A] shadow-xs'
                      : 'bg-yellow-50 border-yellow-300 text-yellow-900 hover:bg-yellow-100'
                  }`}
                >
                  <span>Belum Terjadwal</span>
                  <span className="font-mono-tabular px-2 py-0.5 rounded-full text-xs bg-black/10">
                    {schedCountBelum}
                  </span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-lg border border-slate-200 self-start">
                {(
                  [
                    { id: 'semua', label: 'Semua Sidang' },
                    { id: 'Proposal', label: 'Proposal' },
                    { id: 'Skripsi', label: 'Hasil (Skripsi)' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSchedTypeFilter(t.id)}
                    className={`px-3 py-1.5 rounded-md text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                      schedTypeFilter === t.id
                        ? 'bg-[#0284C7] text-white'
                        : 'text-[#0F172A] hover:bg-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Pencarian & Filter Kelas */}
            <div className="flex flex-col md:flex-row md:items-end gap-3 bg-[#F8FAFC] border border-slate-200 rounded-lg p-3.5">
              <div className="flex-1">
                <label
                  htmlFor="admin-sched-search"
                  className="block text-sm font-bold text-[#0F172A] mb-1"
                >
                  Cari Mahasiswa (Nama / NIM)
                </label>
                <div className="relative">
                  <Search className="w-5 h-5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="admin-sched-search"
                    type="text"
                    value={schedSearchQuery}
                    onChange={(e) => setSchedSearchQuery(e.target.value)}
                    placeholder="Ketik Nama atau NIM mahasiswa..."
                    className="w-full min-h-[44px] pl-10 pr-4 py-2 bg-white border border-slate-300 rounded-lg text-base text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                  />
                </div>
              </div>

              <div className="md:w-64">
                <label
                  htmlFor="admin-sched-kelas"
                  className="block text-sm font-bold text-[#0F172A] mb-1"
                >
                  Filter Kelas
                </label>
                <SearchableSelect
                  id="admin-sched-kelas"
                  compact
                  showSelectedSublabel={false}
                  value={schedClassFilter}
                  onChange={setSchedClassFilter}
                  emptyOptionLabel={`Semua Kelas (${exams.length})`}
                  clearValue="semua"
                  allowClear
                  options={availableClasses.map((cls) => ({
                    value: cls,
                    label: `${cls} (${exams.filter((e) => e.student.kelas === cls).length})`,
                    keywords: cls,
                  }))}
                />
              </div>

              {(schedStatusFilter !== 'semua' ||
                schedTypeFilter !== 'semua' ||
                schedClassFilter !== 'semua' ||
                schedSearchQuery !== '') && (
                <button
                  type="button"
                  onClick={() => {
                    setSchedStatusFilter('semua');
                    setSchedTypeFilter('semua');
                    setSchedClassFilter('semua');
                    setSchedSearchQuery('');
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[44px] rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-sm font-bold text-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 shrink-0" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            <div className="overflow-auto max-h-[540px] border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 z-10">
                  <tr className="bg-slate-100 border-b border-slate-200 text-sm font-bold text-[#0F172A]">
                    <th className="py-3 px-4">Mahasiswa &amp; Status</th>
                    <th className="py-3 px-4">Sidang</th>
                    <th className="py-3 px-4">Jadwal &amp; Ruang</th>
                    <th className="py-3 px-4">Panitera Bertugas</th>
                    <th className="py-3 px-4">Tim Pembimbing &amp; Penguji</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm sm:text-base">
                  {filteredSchedExams.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 px-4 text-center text-slate-600">
                        {exams.length === 0
                          ? 'Belum ada data mahasiswa dan jadwal sidang. Tambahkan akun melalui menu Manajemen Akun Pengguna.'
                          : 'Tidak ada peserta yang sesuai dengan filter penjadwalan saat ini.'}
                      </td>
                    </tr>
                  ) : (
                    filteredSchedExams.map((item) => {
                      const isSelected = item.id === selectedExam?.id;
                      const isSelesai = item.schedule.isScheduled && isExamFullyGraded(item);
                      const isTerjadwal = item.schedule.isScheduled && !isExamFullyGraded(item);
                      const p1 = findLecturer(lecturers, item.pembimbing1Id);
                      const p2 = findLecturer(lecturers, item.pembimbing2Id);
                      const ketua = findLecturer(lecturers, item.ketuaPengujiId);
                      const peng1 = findLecturer(lecturers, item.penguji1Id);
                      const peng2 = findLecturer(lecturers, item.penguji2Id);
                      const pan = item.schedule.paniteraId
                        ? paniteras.find((p) => p.id === item.schedule.paniteraId)
                        : undefined;

                      const rowBgClass = isSelected
                        ? 'bg-sky-100/80'
                        : isSelesai
                          ? 'bg-emerald-50/45 hover:bg-emerald-50/80'
                          : isTerjadwal
                            ? 'bg-sky-50/40 hover:bg-sky-50/75'
                            : 'bg-yellow-50/55 hover:bg-yellow-50/90';

                      return (
                        <tr key={item.id} className={rowBgClass}>
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-[#0F172A]">{item.student.name}</div>
                            <div className="font-mono-tabular text-xs sm:text-sm text-slate-700">
                              {item.student.nim} · Kelas <strong>{item.student.kelas}</strong>
                            </div>
                            <div className="mt-1.5">
                              {isSelesai ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 border border-emerald-400 text-xs font-bold text-emerald-900">
                                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                  <span>Sudah Selesai</span>
                                </span>
                              ) : isTerjadwal ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-100 border border-sky-300 text-xs font-bold text-[#0369A1]">
                                  <Calendar className="w-3.5 h-3.5 shrink-0" />
                                  <span>Terjadwal</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-yellow-100 border border-yellow-400 text-xs font-bold text-yellow-900">
                                  <Clock className="w-3.5 h-3.5 shrink-0" />
                                  <span>Belum Terjadwal</span>
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3.5 px-4 text-sm font-bold text-[#0284C7]">
                            {formatExamTypeLabel(item.examType)}
                          </td>

                          <td className="py-3.5 px-4 text-sm">
                            {item.schedule.isScheduled ? (
                              <div>
                                <div className="font-bold text-[#0F172A]">
                                  {formatIndonesianDate(item.schedule.date)}
                                </div>
                                <div className="font-mono-tabular text-xs text-slate-700">
                                  {item.schedule.time} · {item.schedule.room}
                                </div>
                                {(() => {
                                  const actual = resolveExamActualDuration(
                                    item,
                                    examTimers[item.id]
                                  );
                                  if (actual.status === 'idle') return null;
                                  const sec = computeActualExamElapsedSeconds(actual);
                                  return (
                                    <div className="mt-1">
                                      <span
                                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold font-mono-tabular border ${
                                          actual.status === 'completed'
                                            ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                                            : actual.status === 'running'
                                              ? 'bg-sky-50 border-sky-300 text-[#0369A1]'
                                              : 'bg-amber-50 border-amber-300 text-amber-900'
                                        }`}
                                      >
                                        <Clock className="w-3 h-3 shrink-0" />
                                        <span>
                                          Lama: {formatTimerClock(sec)}
                                          {actual.status === 'completed'
                                            ? ' (Terkunci)'
                                            : actual.status === 'running'
                                              ? ' (Aktif)'
                                              : ' (Jeda)'}
                                        </span>
                                      </span>
                                    </div>
                                  );
                                })()}
                              </div>
                            ) : (
                              <span className="font-semibold text-yellow-900">
                                Belum Dijadwalkan
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 text-sm">
                            {pan ? (
                              <div>
                                <div className="font-bold text-[#0F172A]">{pan.name}</div>
                                <div className="font-mono-tabular text-xs text-slate-600">
                                  NIP. {pan.nip}
                                </div>
                              </div>
                            ) : (
                              <span className="text-xs font-semibold text-yellow-900 italic">
                                Belum Di-plot
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 text-xs space-y-0.5 text-slate-700">
                            <div>
                              <strong>Ketua:</strong> {ketua?.name ?? 'Belum Di-plot'}
                            </div>
                            <div>
                              <strong>P1 / P2:</strong> {peng1?.name ?? '-'} / {peng2?.name ?? '-'}
                            </div>
                            <div className="text-slate-600">
                              <strong>Pembimbing:</strong> {p1?.name ?? '-'} / {p2?.name ?? '-'}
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
                              {isSelected ? 'Sedang Diatur' : 'Atur Jadwal'}
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* FORM PENJADWALAN & PLOTTING PANITERA / DOSEN */}
            <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-[#0284C7] text-white flex items-center justify-center font-bold text-lg shrink-0">
                    <Calendar className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-[#0F172A]">
                      Form Penjadwalan &amp; Plotting Tim Sidang
                    </h3>
                    <p className="text-sm text-slate-600">
                      Atur jadwal, ruangan, Panitera bertugas, Pembimbing, dan Dewan Penguji untuk peserta terpilih
                    </p>
                  </div>
                </div>
                {selectedExam ? (
                  <span className="px-3 py-1 rounded-full bg-[#0284C7] text-white text-xs sm:text-sm font-bold self-start sm:self-auto">
                    {formatExamTypeLabel(selectedExam.examType)}
                  </span>
                ) : null}
              </div>

              {!selectedExam ? (
                <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-8 text-center space-y-4">
                  <p className="text-base font-bold text-[#0F172A]">Belum ada data</p>
                  <p className="text-sm text-slate-600 max-w-md mx-auto">
                    Tambahkan akun Mahasiswa, Dosen, dan Panitera melalui menu{' '}
                    <strong>Manajemen Akun Pengguna</strong> untuk mulai mengatur jadwal dan plotting tim sidang.
                  </p>
                  <button
                    type="button"
                    onClick={() => setAdminSection('accounts')}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-bold transition-colors cursor-pointer"
                  >
                    <Users className="w-4 h-4 shrink-0" />
                    <span>Kelola Akun Pengguna</span>
                  </button>
                </div>
              ) : (
              <>
              {/* Informasi Peserta Terpilih */}
              <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-4">
                <div className="text-xs font-bold text-slate-500">Peserta Terpilih:</div>
                <div className="text-lg font-bold text-[#0F172A] mt-0.5">
                  {selectedExam.student.name} ·{' '}
                  <span className="font-mono-tabular text-[#0284C7]">
                    {selectedExam.student.nim}
                  </span>
                </div>
                <div className="text-sm font-semibold text-slate-600">
                  {selectedExam.student.prodi} · Kelas {selectedExam.student.kelas} ·{' '}
                  {selectedExam.student.semester} · TA {selectedExam.student.academicYear}
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-700 mt-1">
                  <span className="inline-flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                    <span>WA:</span>
                    <strong className="font-mono-tabular">
                      {selectedExam.student.whatsappNumber || 'Belum diisi mahasiswa'}
                    </strong>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Mail className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                    <span>Email:</span>
                    <strong>{selectedExam.student.email || 'Belum diisi mahasiswa'}</strong>
                  </span>
                </div>
                <p className="text-sm text-slate-700 mt-1">
                  Judul: &ldquo;{selectedExam.student.thesisTitle}&rdquo;
                </p>
              </div>

              <form onSubmit={handleSaveAdminSchedule} className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="admin-sched-date"
                      className="flex items-center gap-2 text-base font-bold text-[#0F172A] mb-1.5"
                    >
                      <Calendar className="w-4 h-4 text-[#0284C7]" />
                      <span>Tanggal Sidang</span>
                    </label>
                    <input
                      id="admin-sched-date"
                      type="date"
                      required
                      value={schedDate}
                      onChange={(e) => setSchedDate(e.target.value)}
                      className="w-full min-h-[46px] px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-base text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="admin-sched-time"
                      className="flex items-center gap-2 text-base font-bold text-[#0F172A] mb-1.5"
                    >
                      <Clock className="w-4 h-4 text-[#0284C7]" />
                      <span>Waktu / Jam Sidang</span>
                    </label>
                    <input
                      id="admin-sched-time"
                      type="text"
                      required
                      placeholder="Contoh: 09:00 - 10:05 WIB"
                      value={schedTime}
                      onChange={(e) => setSchedTime(e.target.value)}
                      className="w-full min-h-[46px] px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-base text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="admin-sched-room"
                      className="flex items-center gap-2 text-base font-bold text-[#0F172A] mb-1.5"
                    >
                      <MapPin className="w-4 h-4 text-[#0284C7]" />
                      <span>Ruangan Sidang</span>
                    </label>
                    <input
                      id="admin-sched-room"
                      type="text"
                      required
                      placeholder="R-Lab 1 / Ruang Sidang JTRR"
                      value={schedRoom}
                      onChange={(e) => setSchedRoom(e.target.value)}
                      className="w-full min-h-[46px] px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-base text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="admin-sched-zoom"
                      className="flex items-center gap-2 text-base font-bold text-[#0F172A] mb-1.5"
                    >
                      <Video className="w-4 h-4 text-[#0284C7]" />
                      <span>Link Zoom (Opsional)</span>
                    </label>
                    <input
                      id="admin-sched-zoom"
                      type="url"
                      placeholder="https://zoom.us/j/..."
                      value={schedZoom}
                      onChange={(e) => setSchedZoom(e.target.value)}
                      className="w-full min-h-[46px] px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-base text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                    />
                  </div>
                </div>

                {/* PLOTTING PANITERA BERTUGAS */}
                <div className="bg-amber-50/70 border border-amber-300 rounded-xl p-4 space-y-2">
                  <label
                    htmlFor="admin-plot-panitera"
                    className="flex items-center gap-2 text-base font-bold text-[#0F172A]"
                  >
                    <UserCheck className="w-5 h-5 text-[#D97706] shrink-0" />
                    <span>Plotting Panitera Bertugas</span>
                  </label>
                  <p className="text-xs text-slate-700">
                    Hanya Panitera yang di-plot di sini yang memiliki hak edit timer, bantu input nilai, dan Berita Acara untuk peserta ini.
                  </p>
                  <SearchableSelect
                    id="admin-plot-panitera"
                    value={schedPaniteraId}
                    onChange={setSchedPaniteraId}
                    emptyOptionLabel="-- Belum Di-plot (Pilih Panitera Bertugas) --"
                    clearValue=""
                    allowClear
                    placeholder="-- Pilih Panitera Bertugas --"
                    options={paniteras.map((p) => ({
                      value: p.id,
                      label: p.name,
                      sublabel: `NIP. ${p.nip} · ${p.unit}`,
                      keywords: `${p.nip} ${p.unit}`,
                    }))}
                  />
                </div>

                {/* TIM PEMBIMBING */}
                <div className="bg-[#F8FAFC] border border-slate-300 rounded-xl p-4 space-y-4">
                  <div className="flex items-center gap-2 pb-2 border-b border-slate-200">
                    <Users className="w-5 h-5 text-[#0F172A] shrink-0" />
                    <h4 className="text-base font-bold text-[#0F172A]">
                      Tim Dosen Pembimbing (1 &amp; 2)
                    </h4>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="admin-plot-p1"
                        className="block text-sm font-bold text-[#0F172A] mb-1"
                      >
                        Pembimbing 1
                      </label>
                      <SearchableSelect
                        id="admin-plot-p1"
                        value={schedP1Id}
                        onChange={setSchedP1Id}
                        emptyOptionLabel="-- Belum Di-plot --"
                        clearValue=""
                        allowClear
                        placeholder="-- Pilih Pembimbing 1 --"
                        options={lecturers.map((l) => ({
                          value: l.id,
                          label: l.name,
                          sublabel: `NIP. ${l.nip}${l.expertise ? ` · ${l.expertise}` : ''}`,
                          keywords: `${l.nip} ${l.expertise}`,
                        }))}
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="admin-plot-p2"
                        className="block text-sm font-bold text-[#0F172A] mb-1"
                      >
                        Pembimbing 2
                      </label>
                      <SearchableSelect
                        id="admin-plot-p2"
                        value={schedP2Id}
                        onChange={setSchedP2Id}
                        emptyOptionLabel="-- Belum Di-plot --"
                        clearValue=""
                        allowClear
                        placeholder="-- Pilih Pembimbing 2 --"
                        options={lecturers.map((l) => ({
                          value: l.id,
                          label: l.name,
                          sublabel: `NIP. ${l.nip}${l.expertise ? ` · ${l.expertise}` : ''}`,
                          keywords: `${l.nip} ${l.expertise}`,
                        }))}
                      />
                    </div>
                  </div>
                </div>

                {/* TIM DEWAN PENGUJI */}
                <div className="bg-sky-50/70 border border-sky-200 rounded-xl p-4 space-y-4">
                  <div className="flex items-center gap-2 pb-2 border-b border-sky-200">
                    <ClipboardCheck className="w-5 h-5 text-[#0284C7] shrink-0" />
                    <h4 className="text-base font-bold text-[#0F172A]">
                      Plotting Tim Dewan Penguji (Ketua, Penguji 1 &amp; 2)
                    </h4>
                  </div>

                  <div>
                    <label
                      htmlFor="admin-plot-ketua"
                      className="block text-sm font-bold text-[#0F172A] mb-1"
                    >
                      Ketua Penguji
                    </label>
                    <SearchableSelect
                      id="admin-plot-ketua"
                      value={schedKetuaId}
                      onChange={setSchedKetuaId}
                      emptyOptionLabel="-- Belum Di-plot --"
                      clearValue=""
                      allowClear
                      placeholder="-- Pilih Ketua Penguji --"
                      options={lecturers.map((l) => ({
                        value: l.id,
                        label: l.name,
                        sublabel: `NIP. ${l.nip}${l.expertise ? ` · ${l.expertise}` : ''}`,
                        keywords: `${l.nip} ${l.expertise}`,
                      }))}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="admin-plot-peng1"
                        className="block text-sm font-bold text-[#0F172A] mb-1"
                      >
                        Penguji 1
                      </label>
                      <SearchableSelect
                        id="admin-plot-peng1"
                        value={schedPenguji1Id}
                        onChange={setSchedPenguji1Id}
                        emptyOptionLabel="-- Belum Di-plot --"
                        clearValue=""
                        allowClear
                        placeholder="-- Pilih Penguji 1 --"
                        options={lecturers.map((l) => ({
                          value: l.id,
                          label: l.name,
                          sublabel: `NIP. ${l.nip}${l.expertise ? ` · ${l.expertise}` : ''}`,
                          keywords: `${l.nip} ${l.expertise}`,
                        }))}
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="admin-plot-peng2"
                        className="block text-sm font-bold text-[#0F172A] mb-1"
                      >
                        Penguji 2
                      </label>
                      <SearchableSelect
                        id="admin-plot-peng2"
                        value={schedPenguji2Id}
                        onChange={setSchedPenguji2Id}
                        emptyOptionLabel="-- Belum Di-plot --"
                        clearValue=""
                        allowClear
                        placeholder="-- Pilih Penguji 2 --"
                        options={lecturers.map((l) => ({
                          value: l.id,
                          label: l.name,
                          sublabel: `NIP. ${l.nip}${l.expertise ? ` · ${l.expertise}` : ''}`,
                          keywords: `${l.nip} ${l.expertise}`,
                        }))}
                      />
                    </div>
                  </div>
                </div>

                {singleScheduleConflicts.length > 0 && (
                  <div className="bg-rose-50 border-2 border-rose-300 rounded-xl p-4 space-y-2">
                    <div className="flex items-center gap-2 text-sm font-bold text-rose-900">
                      <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
                      <span>
                        Penyimpanan Diblokir: Bentrok Dosen ({singleScheduleConflicts.length} temuan · Buffer {MIN_LECTURER_BUFFER_MINUTES} Menit)
                      </span>
                    </div>
                    <ul className="space-y-1 text-xs sm:text-sm text-rose-950 list-disc pl-5">
                      {singleScheduleConflicts.map((cf, idx) => (
                        <li key={`${cf.lecturerId}-${idx}`} className="leading-snug">
                          {cf.message}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-3">
                  <button
                    type="submit"
                    className={`flex-1 inline-flex items-center justify-center gap-2.5 px-6 py-3.5 min-h-[50px] rounded-lg text-white text-base font-bold transition-colors cursor-pointer ${
                      singleScheduleConflicts.length > 0
                        ? 'bg-rose-700 hover:bg-rose-800'
                        : 'bg-[#0284C7] hover:bg-[#0369A1]'
                    }`}
                  >
                    <Save className="w-5 h-5 shrink-0" />
                    <span>
                      {singleScheduleConflicts.length > 0
                        ? 'Perbaiki Bentrok Sebelum Simpan'
                        : 'Simpan Jadwal & Plotting'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowInvitationModal(true)}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3.5 min-h-[50px] rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-sm sm:text-base font-bold transition-colors cursor-pointer"
                  >
                    <FileText className="w-5 h-5 shrink-0" />
                    <span>Undangan Jadwal Lengkap</span>
                  </button>
                </div>
              </form>
              </>
              )}
            </section>

            {/* PENGATURAN KAPRODI & TTD RESMI KAPRODI */}
            <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 shadow-xs space-y-5">
              <div className="flex items-center gap-3 pb-4 border-b border-slate-200">
                <div className="w-10 h-10 rounded-lg bg-[#0F172A] text-white flex items-center justify-center shrink-0">
                  <PenTool className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-[#0F172A]">
                    Identitas &amp; TTD Resmi Kaprodi
                  </h3>
                  <p className="text-sm text-slate-600">
                    Otomatis terpasang pada Surat Undangan Dosen Penguji &amp; Laporan Rekapitulasi
                  </p>
                </div>
              </div>

              <form onSubmit={handleSaveKaprodi} className="space-y-4">
                <div>
                  <label
                    htmlFor="admin-kaprodi-select"
                    className="block text-sm font-bold text-[#0F172A] mb-1"
                  >
                    Pilih Kaprodi dari Daftar Dosen (Opsional)
                  </label>
                  <SearchableSelect
                    id="admin-kaprodi-select"
                    value={kaprodiLecturerId}
                    onChange={(val) => {
                      setKaprodiLecturerId(val);
                      const found = lecturers.find((l) => l.id === val);
                      if (found) {
                        setKaprodiName(found.name);
                        setKaprodiNip(found.nip);
                      }
                    }}
                    emptyOptionLabel="-- Input Manual atau Pilih Dosen --"
                    clearValue=""
                    allowClear
                    options={lecturers.map((l) => ({
                      value: l.id,
                      label: l.name,
                      sublabel: `NIP. ${l.nip}`,
                      keywords: `${l.nip} ${l.expertise}`,
                    }))}
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-kaprodi-name"
                    className="block text-sm font-bold text-[#0F172A] mb-1"
                  >
                    Nama &amp; Gelar Kaprodi
                  </label>
                  <input
                    id="admin-kaprodi-name"
                    type="text"
                    required
                    value={kaprodiName}
                    onChange={(e) => setKaprodiName(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-base text-[#0F172A]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-kaprodi-nip"
                    className="block text-sm font-bold text-[#0F172A] mb-1"
                  >
                    NIP Kaprodi
                  </label>
                  <input
                    id="admin-kaprodi-nip"
                    type="text"
                    required
                    value={kaprodiNip}
                    onChange={(e) => setKaprodiNip(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-base font-mono-tabular text-[#0F172A]"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-base font-bold transition-colors cursor-pointer"
                >
                  <Save className="w-4 h-4 shrink-0" />
                  <span>Simpan Identitas Kaprodi</span>
                </button>
              </form>

              <div className="pt-3 border-t border-slate-200 space-y-2">
                {kaprodiConfig.name && kaprodiConfig.nip ? (
                  <>
                    <div className="text-sm font-bold text-[#0F172A]">
                      Tanda Tangan Digital Kaprodi ({kaprodiConfig.name}):
                    </div>
                    <p className="text-xs text-slate-600">
                      TTD disimpan khusus pada NIP Kaprodi (<span className="font-mono-tabular">{kaprodiConfig.nip}</span>) dan langsung tampil otomatis pada Undangan &amp; Rekapitulasi.
                    </p>
                    <SignaturePad
                      key={`kaprodi-${kaprodiConfig.nip}`}
                      formKey={`kaprodi-${kaprodiConfig.nip}`}
                      signerName={kaprodiConfig.name}
                      signerNip={kaprodiConfig.nip}
                      signed={Boolean(userSignatures[kaprodiConfig.nip])}
                      signatureMode={userSignatures[kaprodiConfig.nip]?.signatureMode ?? null}
                      signatureDataUrl={userSignatures[kaprodiConfig.nip]?.signatureDataUrl ?? null}
                      onChange={(payload) => {
                        if (!payload.signed) {
                          clearUserSignature(kaprodiConfig.nip);
                        }
                      }}
                    />
                  </>
                ) : (
                  <div className="rounded-lg bg-[#F8FAFC] border border-slate-200 p-4 text-xs sm:text-sm text-slate-600">
                    Isi dan simpan <strong>Nama &amp; Gelar</strong> serta <strong>NIP Kaprodi</strong> di atas terlebih dahulu untuk mengaktifkan tanda tangan digital Kaprodi.
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* BAGIAN 2: MANAJEMEN AKUN PENGGUNA (DENGAN PAGINATION 5-100) */}
      {/* ================================================================= */}
      {adminSection === 'accounts' && (
        <div className="space-y-6">
          {/* Tab Pemilih Kelompok Akun */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
            <div
              className="flex flex-wrap gap-2.5"
              role="tablist"
              aria-label="Kelompok Akun Pengguna"
            >
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => handleSwitchTab(tab.id)}
                    className={`inline-flex items-center gap-2.5 px-5 py-3 min-h-[48px] rounded-lg border text-base font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-[#0F172A] border-[#0F172A] text-white shadow-xs'
                        : 'bg-[#F8FAFC] border-slate-300 text-[#0F172A] hover:bg-slate-100'
                    }`}
                  >
                    <Icon
                      className={`w-5 h-5 shrink-0 ${isActive ? 'text-sky-300' : 'text-[#0284C7]'}`}
                    />
                    <span>{tab.label}</span>
                    <span
                      className={`font-mono-tabular px-2.5 py-0.5 rounded-full text-xs font-bold ${
                        isActive ? 'bg-white/20 text-white' : 'bg-slate-200 text-[#0F172A]'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* KOLOM KIRI: TAMBAH AKUN SATUAN */}
            <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 shadow-xs">
              <div className="flex items-center gap-3 mb-4 pb-3 border-b border-slate-200">
                <div className="w-10 h-10 rounded-lg bg-[#0284C7] text-white flex items-center justify-center shrink-0">
                  <Plus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-[#0F172A]">
                    Tambah Akun Satuan (
                    {activeTab === 'mahasiswa'
                      ? 'Mahasiswa'
                      : activeTab === 'dosen'
                        ? 'Dosen'
                        : 'Panitera'}
                    )
                  </h3>
                  <p className="text-sm text-slate-600">
                    Isi data akun baru untuk langsung didaftarkan ke sistem
                  </p>
                </div>
              </div>

              {activeTab === 'mahasiswa' && (
                <form onSubmit={handleAddStudent} className="space-y-4">
                  <div>
                    <label
                      htmlFor="admin-add-mhs-name"
                      className="block text-base font-bold text-[#0F172A] mb-1"
                    >
                      Nama Lengkap Mahasiswa
                    </label>
                    <input
                      id="admin-add-mhs-name"
                      type="text"
                      required
                      placeholder="Contoh: Fajar Nugroho"
                      value={mhsName}
                      onChange={(e) => setMhsName(e.target.value)}
                      className="w-full min-h-[46px] px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-base text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="admin-add-mhs-nim"
                      className="block text-base font-bold text-[#0F172A] mb-1"
                    >
                      NIM
                    </label>
                    <input
                      id="admin-add-mhs-nim"
                      type="text"
                      required
                      placeholder="Contoh: P1337430222110"
                      value={mhsNim}
                      onChange={(e) => setMhsNim(e.target.value)}
                      className="w-full min-h-[46px] px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-base font-mono-tabular text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="admin-add-mhs-prodi"
                      className="block text-base font-bold text-[#0F172A] mb-1"
                    >
                      Program Studi
                    </label>
                    <SearchableSelect
                      id="admin-add-mhs-prodi"
                      value={mhsProdi}
                      onChange={() => {}}
                      allowClear={false}
                      showSelectedSublabel={false}
                      options={[
                        {
                          value: SPECIAL_PRODI,
                          label: SPECIAL_PRODI,
                          keywords: 'teknologi radiologi pencitraan sarjana terapan',
                        },
                      ]}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="admin-add-mhs-kelas"
                        className="block text-base font-bold text-[#0F172A] mb-1"
                      >
                        Kelas
                      </label>
                      <SearchableSelect
                        id="admin-add-mhs-kelas"
                        value={mhsKelas}
                        onChange={setMhsKelas}
                        allowCustomValue
                        allowClear
                        clearValue=""
                        showSelectedSublabel={false}
                        placeholder="Contoh: Reguler A, RPL, 3A..."
                        searchPlaceholder="Ketik kelas atau pilih dari daftar..."
                        options={classSuggestions.map((cls) => ({
                          value: cls,
                          label: cls,
                          keywords: cls,
                        }))}
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="admin-add-mhs-ta"
                        className="block text-base font-bold text-[#0F172A] mb-1"
                      >
                        Tahun Akademik
                      </label>
                      <input
                        id="admin-add-mhs-ta"
                        type="text"
                        required
                        placeholder="2026/2027"
                        value={mhsAcademicYear}
                        onChange={(e) => setMhsAcademicYear(e.target.value)}
                        className="w-full min-h-[46px] px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-base font-mono-tabular text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="admin-add-mhs-sem"
                      className="block text-base font-bold text-[#0F172A] mb-1"
                    >
                      Semester
                    </label>
                    <input
                      id="admin-add-mhs-sem"
                      type="text"
                      required
                      placeholder="Contoh: Semester VIII"
                      value={mhsSemester}
                      onChange={(e) => setMhsSemester(e.target.value)}
                      className="w-full min-h-[46px] px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-base text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 min-h-[48px] rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-base font-bold transition-colors cursor-pointer"
                  >
                    <Plus className="w-5 h-5 shrink-0" />
                    <span>Tambah Akun Mahasiswa</span>
                  </button>
                </form>
              )}

              {activeTab === 'dosen' && (
                <form onSubmit={handleAddDosen} className="space-y-4">
                  <div>
                    <label
                      htmlFor="admin-add-dos-name"
                      className="block text-base font-bold text-[#0F172A] mb-1"
                    >
                      Nama Lengkap &amp; Gelar Dosen
                    </label>
                    <input
                      id="admin-add-dos-name"
                      type="text"
                      required
                      placeholder="Contoh: Dr. Kartika Putri, M.Kes"
                      value={dosName}
                      onChange={(e) => setDosName(e.target.value)}
                      className="w-full min-h-[46px] px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-base text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="admin-add-dos-nip"
                      className="block text-base font-bold text-[#0F172A] mb-1"
                    >
                      NIP Dosen
                    </label>
                    <input
                      id="admin-add-dos-nip"
                      type="text"
                      required
                      placeholder="Contoh: 198405142008122003"
                      value={dosNip}
                      onChange={(e) => setDosNip(e.target.value)}
                      className="w-full min-h-[46px] px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-base font-mono-tabular text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="admin-add-dos-exp"
                      className="block text-base font-bold text-[#0F172A] mb-1"
                    >
                      Bidang Keahlian
                    </label>
                    <input
                      id="admin-add-dos-exp"
                      type="text"
                      required
                      value={dosExpertise}
                      onChange={(e) => setDosExpertise(e.target.value)}
                      className="w-full min-h-[46px] px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-base text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="admin-add-dos-role"
                      className="block text-base font-bold text-[#0F172A] mb-1"
                    >
                      Status Pembimbing / Penguji
                    </label>
                    <SearchableSelect
                      id="admin-add-dos-role"
                      value={dosRole}
                      onChange={(val) =>
                        setDosRole((val || 'both') as 'both' | 'pembimbing' | 'penguji')
                      }
                      allowClear={false}
                      showSelectedSublabel={false}
                      options={[
                        {
                          value: 'both',
                          label: 'Pembimbing & Penguji',
                          keywords: 'pembimbing penguji keduanya',
                        },
                        {
                          value: 'pembimbing',
                          label: 'Khusus Pembimbing',
                          keywords: 'pembimbing saja',
                        },
                        {
                          value: 'penguji',
                          label: 'Khusus Penguji',
                          keywords: 'penguji saja',
                        },
                      ]}
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 min-h-[48px] rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-base font-bold transition-colors cursor-pointer"
                  >
                    <Plus className="w-5 h-5 shrink-0" />
                    <span>Tambah Akun Dosen</span>
                  </button>
                </form>
              )}

              {activeTab === 'panitera' && (
                <form onSubmit={handleAddPanitera} className="space-y-4">
                  <div>
                    <label
                      htmlFor="admin-add-pan-name"
                      className="block text-base font-bold text-[#0F172A] mb-1"
                    >
                      Nama Lengkap &amp; Gelar Panitera
                    </label>
                    <input
                      id="admin-add-pan-name"
                      type="text"
                      required
                      placeholder="Contoh: Dwi Lestari, S.ST"
                      value={panName}
                      onChange={(e) => setPanName(e.target.value)}
                      className="w-full min-h-[46px] px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-base text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="admin-add-pan-nip"
                      className="block text-base font-bold text-[#0F172A] mb-1"
                    >
                      NIP / ID Pegawai
                    </label>
                    <input
                      id="admin-add-pan-nip"
                      type="text"
                      required
                      placeholder="Contoh: 198809122014022001"
                      value={panNip}
                      onChange={(e) => setPanNip(e.target.value)}
                      className="w-full min-h-[46px] px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-base font-mono-tabular text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="admin-add-pan-unit"
                      className="block text-base font-bold text-[#0F172A] mb-1"
                    >
                      Unit / Keterangan Tugas
                    </label>
                    <input
                      id="admin-add-pan-unit"
                      type="text"
                      required
                      value={panUnit}
                      onChange={(e) => setPanUnit(e.target.value)}
                      className="w-full min-h-[46px] px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-base text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 min-h-[48px] rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-base font-bold transition-colors cursor-pointer"
                  >
                    <Plus className="w-5 h-5 shrink-0" />
                    <span>Tambah Akun Panitera</span>
                  </button>
                </form>
              )}
            </section>

            {/* KOLOM KANAN: UPLOAD MASSAL (EXCEL) */}
            <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-200">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-[#0F172A] text-white flex items-center justify-center shrink-0">
                    <FileSpreadsheet className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-[#0F172A]">
                      Upload Massal (Impor Excel) —{' '}
                      {activeTab === 'mahasiswa'
                        ? 'Mahasiswa'
                        : activeTab === 'dosen'
                          ? 'Dosen'
                          : 'Panitera'}
                    </h3>
                    <p className="text-sm text-slate-600">
                      Unduh template, pilih file Excel (.xlsx / .xls), lalu periksa pratinjau data sebelum ditambahkan
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-[#F8FAFC] hover:bg-slate-100 border border-slate-300 text-sm font-bold text-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-4 h-4 text-[#0284C7] shrink-0" />
                  <span>Unduh Template Excel</span>
                </button>
              </div>

              <div className="bg-[#F8FAFC] border border-dashed border-slate-300 rounded-xl p-5 space-y-4">
                <div className="text-sm text-slate-700 leading-relaxed space-y-1">
                  {activeTab === 'mahasiswa' && (
                    <div>
                      <strong>Urutan Kolom Template Mahasiswa:</strong>{' '}
                      <span className="font-mono-tabular">
                        Nama Lengkap, NIM, Program Studi, Kelas (sesuai nama kelas, mis. Reguler A / RPL Semarang), Semester, Tahun Akademik, Password (Opsional)
                      </span>
                    </div>
                  )}
                  {activeTab === 'dosen' && (
                    <div>
                      <strong>Urutan Kolom Template Dosen:</strong>{' '}
                      <span className="font-mono-tabular">
                        Nama Lengkap &amp; Gelar, NIP, Bidang Keahlian, Status (Pembimbing / Penguji), Password (Opsional)
                      </span>
                    </div>
                  )}
                  {activeTab === 'panitera' && (
                    <div>
                      <strong>Urutan Kolom Template Panitera:</strong>{' '}
                      <span className="font-mono-tabular">
                        Nama Lengkap &amp; Gelar, NIP/ID Pegawai, Unit Tugas, Password (Opsional)
                      </span>
                    </div>
                  )}
                  <div className="text-xs text-slate-600">
                    Isi kolom <strong>Password</strong> untuk menetapkan kata sandi awal akun secara langsung saat impor. Jika dikosongkan, sistem menggunakan password default (<span className="font-mono-tabular font-semibold">1234</span> atau {activeTab === 'mahasiswa' ? 'NIM' : 'NIP'}).
                  </div>
                </div>

                <input
                  ref={bulkInputRef}
                  type="file"
                  accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                  onChange={handleBulkFileSelected}
                  className="hidden"
                />

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => bulkInputRef.current?.click()}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-base font-bold transition-colors cursor-pointer"
                  >
                    <Upload className="w-5 h-5 shrink-0" />
                    <span>Pilih File Excel dari Perangkat</span>
                  </button>
                </div>
              </div>

              {/* Pratinjau Data Sebelum Impor */}
              {hasBulkPreview && (
                <div className="border-2 border-[#0284C7] rounded-xl p-4 bg-sky-50/50 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div>
                      <div className="text-base font-bold text-[#0F172A]">
                        Pratinjau Data Sebelum Ditambahkan ke Sistem
                      </div>
                      <div className="text-sm text-slate-600 font-mono-tabular">
                        Sumber: {bulkFileName}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                      <button
                        type="button"
                        onClick={() => setShowPreviewPasswords((prev) => !prev)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-white border border-slate-300 text-sm font-bold text-[#0F172A] hover:bg-slate-100 cursor-pointer"
                      >
                        {showPreviewPasswords ? (
                          <>
                            <EyeOff className="w-4 h-4 text-[#0284C7]" />
                            <span>Sembunyikan Password</span>
                          </>
                        ) : (
                          <>
                            <Eye className="w-4 h-4 text-[#0284C7]" />
                            <span>Tampilkan Password</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={clearBulkPreview}
                        className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-white border border-slate-300 text-sm font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                        <span>Batal</span>
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto bg-white border border-slate-200 rounded-lg">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="bg-slate-100 border-b border-slate-200 font-bold text-[#0F172A]">
                          {activeTab === 'mahasiswa' && (
                            <>
                              <th className="py-2.5 px-3">Nama Mahasiswa</th>
                              <th className="py-2.5 px-3">NIM</th>
                              <th className="py-2.5 px-3">Program Studi</th>
                              <th className="py-2.5 px-3">Kelas</th>
                              <th className="py-2.5 px-3">Semester</th>
                              <th className="py-2.5 px-3">Tahun Akademik</th>
                              <th className="py-2.5 px-3">Password</th>
                            </>
                          )}
                          {activeTab === 'dosen' && (
                            <>
                              <th className="py-2.5 px-3">Nama Dosen</th>
                              <th className="py-2.5 px-3">NIP</th>
                              <th className="py-2.5 px-3">Keahlian</th>
                              <th className="py-2.5 px-3">Status Peran</th>
                              <th className="py-2.5 px-3">Password</th>
                            </>
                          )}
                          {activeTab === 'panitera' && (
                            <>
                              <th className="py-2.5 px-3">Nama Panitera</th>
                              <th className="py-2.5 px-3">NIP / ID</th>
                              <th className="py-2.5 px-3">Unit Tugas</th>
                              <th className="py-2.5 px-3">Password</th>
                            </>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {activeTab === 'mahasiswa' &&
                          previewStudents.map((row, idx) => (
                            <tr key={idx}>
                              <td className="py-2.5 px-3 font-semibold text-[#0F172A]">{row.name}</td>
                              <td className="py-2.5 px-3 font-mono-tabular">{row.nim}</td>
                              <td className="py-2.5 px-3">{row.prodi}</td>
                              <td className="py-2.5 px-3 font-semibold text-[#0284C7]">{row.kelas}</td>
                              <td className="py-2.5 px-3">{row.semester}</td>
                              <td className="py-2.5 px-3 font-mono-tabular">{row.academicYear}</td>
                              <td className="py-2.5 px-3 font-mono-tabular text-xs">
                                {row.password ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 font-bold text-emerald-800">
                                    {showPreviewPasswords ? row.password : '••••••••'}
                                  </span>
                                ) : (
                                  <span className="text-slate-500">Default (1234 / NIM)</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        {activeTab === 'dosen' &&
                          previewDosens.map((row, idx) => (
                            <tr key={idx}>
                              <td className="py-2.5 px-3 font-semibold text-[#0F172A]">{row.name}</td>
                              <td className="py-2.5 px-3 font-mono-tabular">{row.nip}</td>
                              <td className="py-2.5 px-3">{row.expertise}</td>
                              <td className="py-2.5 px-3 font-semibold text-[#0284C7]">
                                {formatRoleLabel(row.roleCapability)}
                              </td>
                              <td className="py-2.5 px-3 font-mono-tabular text-xs">
                                {row.password ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 font-bold text-emerald-800">
                                    {showPreviewPasswords ? row.password : '••••••••'}
                                  </span>
                                ) : (
                                  <span className="text-slate-500">Default (1234 / NIP)</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        {activeTab === 'panitera' &&
                          previewPaniteras.map((row, idx) => (
                            <tr key={idx}>
                              <td className="py-2.5 px-3 font-semibold text-[#0F172A]">{row.name}</td>
                              <td className="py-2.5 px-3 font-mono-tabular">{row.nip}</td>
                              <td className="py-2.5 px-3">{row.unit}</td>
                              <td className="py-2.5 px-3 font-mono-tabular text-xs">
                                {row.password ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 font-bold text-emerald-800">
                                    {showPreviewPasswords ? row.password : '••••••••'}
                                  </span>
                                ) : (
                                  <span className="text-slate-500">Default (1234 / NIP)</span>
                                )}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>

                  <button
                    type="button"
                    onClick={handleConfirmBulkImport}
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 min-h-[48px] rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-base font-bold transition-colors cursor-pointer"
                  >
                    <CheckCircle2 className="w-5 h-5 shrink-0" />
                    <span>
                      Tambahkan{' '}
                      {activeTab === 'mahasiswa'
                        ? previewStudents.length
                        : activeTab === 'dosen'
                          ? previewDosens.length
                          : previewPaniteras.length}{' '}
                      Akun ke Sistem
                    </span>
                  </button>
                </div>
              )}
            </section>
          </div>

          {/* TABEL DAFTAR AKUN TERDAFTAR (DENGAN PAGINATION 5, 15, 30, 50, 100) */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h3 className="text-xl font-bold text-[#0F172A]">
                  Daftar Akun Terdaftar —{' '}
                  {activeTab === 'mahasiswa'
                    ? 'Mahasiswa'
                    : activeTab === 'dosen'
                      ? 'Dosen (Pembimbing & Penguji)'
                      : 'Panitera'}
                </h3>
                <p className="text-base text-slate-600">
                  Seluruh akun di bawah aktif tersinkronisasi untuk akses masuk pengguna dan penjadwalan ujian.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2 bg-[#F8FAFC] border border-slate-300 rounded-lg px-3 py-1.5">
                  <span className="text-xs font-bold text-slate-700">Tampilkan:</span>
                  <div className="flex items-center gap-1">
                    {PAGE_SIZE_OPTIONS.map((size) => (
                      <button
                        key={size}
                        type="button"
                        onClick={() => setAccountsPageSize(size)}
                        className={`px-2.5 py-1 rounded text-xs font-mono-tabular font-bold transition-colors cursor-pointer ${
                          accountsPageSize === size
                            ? 'bg-[#0284C7] text-white'
                            : 'bg-white border border-slate-300 text-[#0F172A] hover:bg-slate-100'
                        }`}
                      >
                        {size}
                      </button>
                    ))}
                  </div>
                </div>

                <span className="text-sm font-bold text-[#0284C7] font-mono-tabular shrink-0">
                  {totalAccountItems === 0
                    ? '0 akun'
                    : `Menampilkan ${pageStartIdx + 1}–${pageEndIdx} dari ${totalAccountItems} akun`}
                </span>
              </div>
            </div>

            {/* Pencarian Nama / NIM / NIP & Filter Kelas */}
            <div className="flex flex-col md:flex-row md:items-end gap-3 bg-[#F8FAFC] border border-slate-200 rounded-lg p-3.5">
              <div className="flex-1">
                <label
                  htmlFor="admin-account-search"
                  className="block text-sm font-bold text-[#0F172A] mb-1"
                >
                  {activeTab === 'mahasiswa' ? 'Cari Nama / NIM Mahasiswa' : 'Cari Nama / NIP'}
                </label>
                <div className="relative">
                  <Search className="w-5 h-5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="admin-account-search"
                    type="text"
                    value={accountSearchQuery}
                    onChange={(e) => setAccountSearchQuery(e.target.value)}
                    placeholder={
                      activeTab === 'mahasiswa'
                        ? 'Cari Nama atau NIM mahasiswa...'
                        : 'Cari Nama atau NIP...'
                    }
                    className="w-full min-h-[44px] pl-10 pr-4 py-2 bg-white border border-slate-300 rounded-lg text-base text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                  />
                </div>
              </div>

              {activeTab === 'mahasiswa' && (
                <div className="md:w-64">
                  <label
                    htmlFor="admin-filter-kelas"
                    className="block text-sm font-bold text-[#0F172A] mb-1"
                  >
                    Filter Kelas
                  </label>
                  <SearchableSelect
                    id="admin-filter-kelas"
                    compact
                    showSelectedSublabel={false}
                    value={adminClassFilter}
                    onChange={setAdminClassFilter}
                    emptyOptionLabel={`Semua Kelas (${exams.length})`}
                    clearValue="semua"
                    allowClear
                    options={availableClasses.map((cls) => ({
                      value: cls,
                      label: `${cls} (${exams.filter((e) => e.student.kelas === cls).length})`,
                      keywords: cls,
                    }))}
                  />
                </div>
              )}

              {(accountSearchQuery !== '' || adminClassFilter !== 'semua') && (
                <button
                  type="button"
                  onClick={() => {
                    setAccountSearchQuery('');
                    setAdminClassFilter('semua');
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[44px] rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-sm font-bold text-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 shrink-0" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-200 text-sm font-bold text-[#0F172A]">
                    {activeTab === 'mahasiswa' && (
                      <>
                        <th className="py-3 px-4">Nama Mahasiswa</th>
                        <th className="py-3 px-4">NIM</th>
                        <th className="py-3 px-4">Program Studi, Kelas &amp; Tahun Akademik</th>
                        <th className="py-3 px-4">Status Jadwal</th>
                        <th className="py-3 px-4 text-right">Aksi</th>
                      </>
                    )}
                    {activeTab === 'dosen' && (
                      <>
                        <th className="py-3 px-4">Nama Dosen</th>
                        <th className="py-3 px-4">NIP</th>
                        <th className="py-3 px-4">Bidang Keahlian</th>
                        <th className="py-3 px-4">Status Pembimbing / Penguji</th>
                        <th className="py-3 px-4 text-right">Aksi</th>
                      </>
                    )}
                    {activeTab === 'panitera' && (
                      <>
                        <th className="py-3 px-4">Nama Panitera</th>
                        <th className="py-3 px-4">NIP / ID Pegawai</th>
                        <th className="py-3 px-4">Unit Tugas</th>
                        <th className="py-3 px-4 text-right">Aksi</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-base">
                  {activeTab === 'mahasiswa' && pagedAdminExams.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 px-4 text-center text-slate-600">
                        {exams.length === 0
                          ? 'Belum ada data akun mahasiswa.'
                          : 'Tidak ada akun mahasiswa yang cocok dengan pencarian atau filter kelas saat ini.'}
                      </td>
                    </tr>
                  )}
                  {activeTab === 'mahasiswa' &&
                    pagedAdminExams.map((ex) => {
                      const isSelesai = ex.schedule.isScheduled && isExamFullyGraded(ex);
                      return (
                        <tr key={ex.id} className="hover:bg-slate-50">
                          <td className="py-3.5 px-4 font-bold text-[#0F172A]">{ex.student.name}</td>
                          <td className="py-3.5 px-4 font-mono-tabular text-slate-700">
                            <div>{ex.student.nim}</div>
                            {ex.student.password && (
                              <div className="text-[11px] font-sans font-bold text-emerald-700">
                                Password khusus aktif
                              </div>
                            )}
                            <div
                              className={`mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-sans font-bold border ${
                                userSignatures[ex.student.nim]?.signatureDataUrl
                                  ? 'bg-sky-50 border-sky-200 text-[#0369A1]'
                                  : 'bg-slate-50 border-slate-200 text-slate-500'
                              }`}
                            >
                              {userSignatures[ex.student.nim]?.signatureDataUrl
                                ? 'TTD BA: Sudah Diunggah'
                                : 'TTD BA: Belum'}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-sm text-slate-700">
                            <div className="font-semibold text-[#0F172A]">{ex.student.prodi}</div>
                            <div>
                              Kelas <strong>{ex.student.kelas}</strong> · {ex.student.semester} · TA{' '}
                              <span className="font-mono-tabular font-semibold">
                                {ex.student.academicYear}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-600 mt-1">
                              <span className="inline-flex items-center gap-1">
                                <Phone className="w-3 h-3 text-[#0284C7] shrink-0" />
                                <span className="font-mono-tabular">
                                  {ex.student.whatsappNumber || '-'}
                                </span>
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Mail className="w-3 h-3 text-[#0284C7] shrink-0" />
                                <span>{ex.student.email || '-'}</span>
                              </span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-sm">
                            {isSelesai ? (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-100 border border-emerald-400 text-xs font-bold text-emerald-900">
                                Sudah Selesai
                              </span>
                            ) : ex.schedule.isScheduled ? (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-sky-100 border border-sky-300 text-xs font-bold text-[#0369A1]">
                                Terjadwal
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-yellow-100 border border-yellow-400 text-xs font-bold text-yellow-900">
                                Belum Terjadwal
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  openPasswordModal({
                                    type: 'mahasiswa',
                                    id: ex.id,
                                    label: ex.student.name,
                                    subLabel: `NIM. ${ex.student.nim}`,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-300 text-[#0369A1] text-sm font-bold transition-colors whitespace-nowrap cursor-pointer"
                              >
                                <KeyRound className="w-4 h-4 shrink-0" />
                                <span>Ganti Password</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDeleteTarget({
                                    type: 'mahasiswa',
                                    id: ex.id,
                                    label: ex.student.name,
                                    subLabel: `NIM. ${ex.student.nim}`,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-800 text-sm font-bold transition-colors whitespace-nowrap cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4 shrink-0" />
                                <span>Hapus</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}

                  {activeTab === 'dosen' && pagedAdminLecturers.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 px-4 text-center text-slate-600">
                        {lecturers.length === 0
                          ? 'Belum ada data akun dosen.'
                          : 'Tidak ada akun dosen yang cocok dengan kata kunci pencarian.'}
                      </td>
                    </tr>
                  )}
                  {activeTab === 'dosen' &&
                    pagedAdminLecturers.map((lec) => (
                      <tr key={lec.id} className="hover:bg-slate-50">
                        <td className="py-3.5 px-4 font-bold text-[#0F172A]">{lec.name}</td>
                        <td className="py-3.5 px-4 font-mono-tabular text-slate-700">
                          <div>{lec.nip}</div>
                          {lec.password && (
                            <div className="text-[11px] font-sans font-bold text-emerald-700">
                              Password khusus aktif
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-sm text-slate-700">{lec.expertise}</td>
                        <td className="py-3.5 px-4 text-sm">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-sky-100 border border-sky-300 text-xs font-bold text-[#0369A1]">
                            {formatRoleLabel(lec.roleCapability)}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                openPasswordModal({
                                  type: 'dosen',
                                  id: lec.id,
                                  label: lec.name,
                                  subLabel: `NIP. ${lec.nip}`,
                                })
                              }
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-300 text-[#0369A1] text-sm font-bold transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <KeyRound className="w-4 h-4 shrink-0" />
                              <span>Ganti Password</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({
                                  type: 'dosen',
                                  id: lec.id,
                                  label: lec.name,
                                  subLabel: `NIP. ${lec.nip}`,
                                })
                              }
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-800 text-sm font-bold transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4 shrink-0" />
                              <span>Hapus</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}

                  {activeTab === 'panitera' && pagedAdminPaniteras.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-8 px-4 text-center text-slate-600">
                        {paniteras.length === 0
                          ? 'Belum ada data akun panitera.'
                          : 'Tidak ada akun panitera yang cocok dengan kata kunci pencarian.'}
                      </td>
                    </tr>
                  )}
                  {activeTab === 'panitera' &&
                    pagedAdminPaniteras.map((pan) => (
                      <tr key={pan.id} className="hover:bg-slate-50">
                        <td className="py-3.5 px-4 font-bold text-[#0F172A]">{pan.name}</td>
                        <td className="py-3.5 px-4 font-mono-tabular text-slate-700">
                          <div>{pan.nip}</div>
                          {pan.password && (
                            <div className="text-[11px] font-sans font-bold text-emerald-700">
                              Password khusus aktif
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-sm text-slate-700">{pan.unit}</td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                openPasswordModal({
                                  type: 'panitera',
                                  id: pan.id,
                                  label: pan.name,
                                  subLabel: `NIP/ID. ${pan.nip}`,
                                })
                              }
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-300 text-[#0369A1] text-sm font-bold transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <KeyRound className="w-4 h-4 shrink-0" />
                              <span>Ganti Password</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({
                                  type: 'panitera',
                                  id: pan.id,
                                  label: pan.name,
                                  subLabel: `NIP/ID. ${pan.nip}`,
                                })
                              }
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-800 text-sm font-bold transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4 shrink-0" />
                              <span>Hapus</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>

            {/* Kontrol Halaman Pagination */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2">
              <div className="text-sm text-slate-600 font-mono-tabular">
                Halaman <strong>{safeAccountsPage}</strong> dari <strong>{totalAccountPages}</strong>{' '}
                (Tampil maks. {accountsPageSize} baris per halaman)
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safeAccountsPage <= 1}
                  onClick={() => setAccountsPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-white hover:bg-slate-100 disabled:opacity-50 border border-slate-300 text-sm font-bold text-[#0F172A] cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Sebelumnya</span>
                </button>
                <button
                  type="button"
                  disabled={safeAccountsPage >= totalAccountPages}
                  onClick={() => setAccountsPage((p) => Math.min(totalAccountPages, p + 1))}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-white hover:bg-slate-100 disabled:opacity-50 border border-slate-300 text-sm font-bold text-[#0F172A] cursor-pointer disabled:cursor-not-allowed"
                >
                  <span>Berikutnya</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* MODAL HASIL PLOTTING JADWAL SIDANG UJIAN */}
      <AdminPlottingScheduleModal
        open={showPlottingModal}
        onClose={() => setShowPlottingModal(false)}
      />

      {/* MODAL UNDANGAN DOSEN PENGUJI (JADWAL LENGKAP & TTD KAPRODI) */}
      <AdminInvitationModal
        open={showInvitationModal}
        onClose={() => setShowInvitationModal(false)}
      />

      {/* MODAL LAPORAN REKAPITULASI ADMIN (PDF & EXCEL) */}
      <AdminRecapModal open={showRecapModal} onClose={() => setShowRecapModal(false)} />

      {/* DIALOG GANTI PASSWORD AKUN */}
      {passwordTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/70 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="change-password-title"
        >
          <div className="bg-white border border-slate-300 rounded-xl max-w-md w-full p-6 shadow-2xl space-y-5">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-full bg-sky-100 text-[#0284C7] flex items-center justify-center shrink-0">
                <KeyRound className="w-6 h-6" />
              </div>
              <div>
                <h3 id="change-password-title" className="text-lg font-bold text-[#0F172A]">
                  Ganti Password Pengguna
                </h3>
                <p className="text-sm text-slate-600 mt-0.5">
                  Tetapkan password baru untuk akun berikut:
                </p>
              </div>
            </div>

            <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-3.5">
              <div className="font-bold text-[#0F172A] text-base">{passwordTarget.label}</div>
              <div className="font-mono-tabular text-sm text-slate-600">
                {passwordTarget.subLabel}
              </div>
            </div>

            <form onSubmit={handleSaveNewPassword} className="space-y-4">
              <div>
                <label
                  htmlFor="admin-new-password"
                  className="block text-sm font-bold text-[#0F172A] mb-1"
                >
                  Password Baru (Minimal 4 Karakter)
                </label>
                <div className="relative">
                  <input
                    id="admin-new-password"
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    placeholder="Masukkan password baru..."
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      setPasswordError(null);
                    }}
                    className="w-full min-h-[44px] pl-3.5 pr-11 py-2 bg-white border border-slate-300 rounded-lg text-base text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((prev) => !prev)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
                    aria-label={showNewPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  >
                    {showNewPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="admin-confirm-password"
                  className="block text-sm font-bold text-[#0F172A] mb-1"
                >
                  Konfirmasi Password Baru
                </label>
                <input
                  id="admin-confirm-password"
                  type={showNewPassword ? 'text' : 'password'}
                  required
                  placeholder="Ulangi password baru..."
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setPasswordError(null);
                  }}
                  className="w-full min-h-[44px] px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-base text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                />
              </div>

              {passwordError && (
                <p role="alert" className="text-sm font-bold text-rose-700">
                  {passwordError}
                </p>
              )}

              <div className="flex flex-col sm:flex-row justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setPasswordTarget(null)}
                  className="px-5 py-2.5 min-h-[44px] rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-base font-bold text-[#0F172A] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-base font-bold cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Simpan Password</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DIALOG KONFIRMASI HAPUS AKUN */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/70 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-confirm-title"
        >
          <div className="bg-white border border-slate-300 rounded-xl max-w-md w-full p-6 shadow-2xl space-y-5">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 id="delete-confirm-title" className="text-lg font-bold text-[#0F172A]">
                  Konfirmasi Hapus Akun
                </h3>
                <p className="text-base text-slate-700 mt-1">
                  Apakah Anda yakin ingin menghapus akun berikut dari daftar sistem?
                </p>
              </div>
            </div>

            <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-3.5">
              <div className="font-bold text-[#0F172A] text-base">{deleteTarget.label}</div>
              <div className="font-mono-tabular text-sm text-slate-600">
                {deleteTarget.subLabel}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-5 py-2.5 min-h-[44px] rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-base font-bold text-[#0F172A] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-base font-bold cursor-pointer"
              >
                <Trash2 className="w-4 h-4 shrink-0" />
                <span>Hapus Akun</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
