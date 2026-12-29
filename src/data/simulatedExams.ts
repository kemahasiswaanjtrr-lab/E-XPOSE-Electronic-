import {
  DEFAULT_ACADEMIC_YEAR,
  DEFAULT_SEGMENT_DURATION_SECONDS,
  INITIAL_PANITERAS,
  LECTURERS,
  SPECIAL_PRODI,
  createDefaultGuidanceCriteria,
  createDefaultSkripsiRubric,
  createEmptyExaminerSlot,
  createStampSignatureDataUrl,
} from './initialData';
import {
  ExamActualDuration,
  ExamOutcomeStatus,
  ExamRecord,
  ExamTimerSegmentKey,
  ExamTimerSegmentState,
  ExamTimerState,
  ExamType,
} from '../types/exam';

type SimStatus = 'selesai' | 'berjalan' | 'terjadwal' | 'belum';
type SimKelas = 'REG' | 'RPL JT' | 'RPL Stikes 17';

interface SimBlueprint {
  id: string;
  studentId: string;
  name: string;
  nim: string;
  kelas: SimKelas;
  status: SimStatus;
  examType: ExamType;
  gender: 'M' | 'F';
  thesisTitle: string;
  hasManuscript?: boolean;
}

const PHOTO_MALE_1 = '/src/assets/images/student_photo_ahmad_1797333675399.jpg';
const PHOTO_MALE_2 = '/src/assets/images/student_photo_bagas_1797333677350.jpg';
const PHOTO_FEMALE = '/src/assets/images/student_photo_siti_1797333674565.jpg';

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function shiftDateKey(offsetDays: number, nowMs: number = Date.now()): string {
  const d = new Date(nowMs);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + offsetDays);
  return toLocalDateKey(d);
}

function formatWibDateTime(dateKey: string, hour: number, minute: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'Mei',
    'Jun',
    'Jul',
    'Agu',
    'Sep',
    'Okt',
    'Nov',
    'Des',
  ];
  const mon = months[(m || 1) - 1] ?? 'Des';
  return `${String(d || 1).padStart(2, '0')} ${mon} ${y}, ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} WIB`;
}

/**
 * Dataset dummy realistis khusus namespace S.Tr.Rad (D IV) E-XPOSE:
 * - 10 Mahasiswa kelas REG
 * - 15 Mahasiswa kelas RPL JT
 * - 15 Mahasiswa kelas RPL Stikes 17
 * Total: 40 Mahasiswa tersebar realistis pada:
 * - 12 Mengajukan Proposal (belum dijadwalkan; sebagian sudah unggah naskah Word)
 * -  5 Ujian Proposal (terjadwal)
 * -  3 Ujian Proposal (sedang berjalan)
 * -  6 Ujian Akhir / Sidang Hasil (terjadwal)
 * -  4 Ujian Akhir / Sidang Hasil (sedang berjalan)
 * - 10 Ujian Akhir / Sidang Hasil (sudah selesai, nilai & Berita Acara siap)
 */
const STUDENT_BLUEPRINTS: SimBlueprint[] = [
  // === REG (10 Mahasiswa) ===
  {
    id: 'exam-d4-01',
    studentId: 'mhs-01',
    name: 'Ahmad Fauzi',
    nim: 'P1337430222001',
    kelas: 'REG',
    status: 'selesai',
    examType: 'Skripsi',
    gender: 'M',
    thesisTitle: 'Analisis Kualitas Citra Radiografi Thorax pada Variasi Faktor Eksposi kVp',
  },
  {
    id: 'exam-d4-02',
    studentId: 'mhs-02',
    name: 'Nadia Kusuma Wardani',
    nim: 'P1337430222002',
    kelas: 'REG',
    status: 'berjalan',
    examType: 'Skripsi',
    gender: 'F',
    thesisTitle: 'Perbandingan Signal-to-Noise Ratio Citra MRI Lumbal Sekuens T2W FSE dan STIR pada Kasus HNP',
  },
  {
    id: 'exam-d4-03',
    studentId: 'mhs-03',
    name: 'Bagas Pratama',
    nim: 'P1337430222003',
    kelas: 'REG',
    status: 'berjalan',
    examType: 'Proposal',
    gender: 'M',
    thesisTitle: 'Evaluasi Ketepatan Lapangan Radiasi Penyinaran Kanker Nasofaring dengan Teknik IMRT',
  },
  {
    id: 'exam-d4-04',
    studentId: 'mhs-04',
    name: 'Raisa Putri Maharani',
    nim: 'P1337430222004',
    kelas: 'REG',
    status: 'terjadwal',
    examType: 'Skripsi',
    gender: 'F',
    thesisTitle: 'Optimasi Dosis Radiasi CT-Scan Kepala Pediatrik Menggunakan Protokol Iterative Reconstruction',
  },
  {
    id: 'exam-d4-05',
    studentId: 'mhs-05',
    name: 'Dimas Aditya Saputra',
    nim: 'P1337430222005',
    kelas: 'REG',
    status: 'selesai',
    examType: 'Skripsi',
    gender: 'M',
    thesisTitle: 'Uji Kesesuaian Output Tabung dan Half Value Layer Pesawat Sinar-X Mobile di Ruang ICU',
  },
  {
    id: 'exam-d4-06',
    studentId: 'mhs-06',
    name: 'Salsabila Az Zahra',
    nim: 'P1337430222006',
    kelas: 'REG',
    status: 'terjadwal',
    examType: 'Proposal',
    gender: 'F',
    thesisTitle: 'Pengaruh Variasi Slice Thickness terhadap Visualisasi Nodul Paru pada CT Thorax Low-Dose',
  },
  {
    id: 'exam-d4-07',
    studentId: 'mhs-07',
    name: 'Fajar Nugraha',
    nim: 'P1337430222007',
    kelas: 'REG',
    status: 'terjadwal',
    examType: 'Skripsi',
    gender: 'M',
    thesisTitle: 'Evaluasi Artefak Logam pada Citra CT-Scan Pelvis Menggunakan Algoritma MAR',
  },
  {
    id: 'exam-d4-08',
    studentId: 'mhs-08',
    name: 'Anisa Rahma Dewi',
    nim: 'P1337430222008',
    kelas: 'REG',
    status: 'belum',
    examType: 'Proposal',
    gender: 'F',
    hasManuscript: true,
    thesisTitle: 'Perancangan Alat Bantu Fiksasi Radiografi Genu Proyeksi Merchant untuk Pasien Geriatri',
  },
  {
    id: 'exam-d4-09',
    studentId: 'mhs-09',
    name: 'Muhammad Rafi Pratama',
    nim: 'P1337430222009',
    kelas: 'REG',
    status: 'belum',
    examType: 'Proposal',
    gender: 'M',
    hasManuscript: false,
    thesisTitle: 'Analisis Penerimaan Dosis Efektif Radiografer pada Prosedur Fluoroskopi C-Arm Ortopedi',
  },
  {
    id: 'exam-d4-10',
    studentId: 'mhs-10',
    name: 'Citra Ayu Lestari',
    nim: 'P1337430222010',
    kelas: 'REG',
    status: 'belum',
    examType: 'Proposal',
    gender: 'F',
    hasManuscript: true,
    thesisTitle: 'Korelasi Nilai Exposure Index dengan Indeks Massa Tubuh pada Radiografi Abdomen AP',
  },

  // === RPL JT (15 Mahasiswa) ===
  {
    id: 'exam-d4-11',
    studentId: 'mhs-11',
    name: 'Siti Nurhaliza',
    nim: 'P1337430223001',
    kelas: 'RPL JT',
    status: 'selesai',
    examType: 'Skripsi',
    gender: 'F',
    thesisTitle: 'Optimasi Dosis Radiasi CT-Scan Kepala Pediatrik Menggunakan Protokol Low-Dose',
  },
  {
    id: 'exam-d4-12',
    studentId: 'mhs-12',
    name: 'Rizky Ramadhan Putra',
    nim: 'P1337430223002',
    kelas: 'RPL JT',
    status: 'selesai',
    examType: 'Skripsi',
    gender: 'M',
    thesisTitle: 'Analisis Nilai CTDIvol dan Size-Specific Dose Estimate pada Pemeriksaan CT Abdomen Kontras',
  },
  {
    id: 'exam-d4-13',
    studentId: 'mhs-13',
    name: 'Hendra Kurniawan',
    nim: 'P1337430223003',
    kelas: 'RPL JT',
    status: 'berjalan',
    examType: 'Skripsi',
    gender: 'M',
    thesisTitle: 'Evaluasi Sistem PACS terhadap Waktu Tunggu Pelaporan Hasil Radiografi IGD',
  },
  {
    id: 'exam-d4-14',
    studentId: 'mhs-14',
    name: 'Tri Utami Wulandari',
    nim: 'P1337430223004',
    kelas: 'RPL JT',
    status: 'berjalan',
    examType: 'Skripsi',
    gender: 'F',
    thesisTitle: 'Perbandingan Informasi Anatomis MRI Brain DWI dan FLAIR pada Kasus Stroke Iskemik Akut',
  },
  {
    id: 'exam-d4-15',
    studentId: 'mhs-15',
    name: 'Agus Setiawan',
    nim: 'P1337430223005',
    kelas: 'RPL JT',
    status: 'berjalan',
    examType: 'Proposal',
    gender: 'M',
    thesisTitle: 'Audit Penerapan Kolimasi pada Pemeriksaan Radiografi Ekstremitas Atas di Instalasi Radiologi',
  },
  {
    id: 'exam-d4-16',
    studentId: 'mhs-16',
    name: 'Endah Puspita Sari',
    nim: 'P1337430223006',
    kelas: 'RPL JT',
    status: 'selesai',
    examType: 'Skripsi',
    gender: 'F',
    thesisTitle: 'Analisis Kepatuhan Proteksi Radiasi Pendamping Pasien pada Ruang Radiografi Konvensional',
  },
  {
    id: 'exam-d4-17',
    studentId: 'mhs-17',
    name: 'Budi Santoso',
    nim: 'P1337430223007',
    kelas: 'RPL JT',
    status: 'selesai',
    examType: 'Skripsi',
    gender: 'M',
    thesisTitle: 'Penentuan Diagnostic Reference Level Lokal pada Pemeriksaan CT-Scan Thorax Dewasa',
  },
  {
    id: 'exam-d4-18',
    studentId: 'mhs-18',
    name: 'Retno Wulandari',
    nim: 'P1337430223008',
    kelas: 'RPL JT',
    status: 'terjadwal',
    examType: 'Skripsi',
    gender: 'F',
    thesisTitle: 'Evaluasi Efektivitas Apron Timbal Menggunakan Pemeriksaan Radiografi dan Fluoroskopi',
  },
  {
    id: 'exam-d4-19',
    studentId: 'mhs-19',
    name: 'Slamet Riyadi',
    nim: 'P1337430223009',
    kelas: 'RPL JT',
    status: 'terjadwal',
    examType: 'Skripsi',
    gender: 'M',
    thesisTitle: 'Perbandingan Kualitas Citra Mammografi Digital pada Variasi Kompresi Payudara',
  },
  {
    id: 'exam-d4-20',
    studentId: 'mhs-20',
    name: 'Yulianti Kartika',
    nim: 'P1337430223010',
    kelas: 'RPL JT',
    status: 'terjadwal',
    examType: 'Proposal',
    gender: 'F',
    thesisTitle: 'Analisis Tingkat Kepuasan Pasien terhadap Komunikasi Efektif Radiografer pada Pemeriksaan MRI',
  },
  {
    id: 'exam-d4-21',
    studentId: 'mhs-21',
    name: 'Aris Munandar',
    nim: 'P1337430223011',
    kelas: 'RPL JT',
    status: 'terjadwal',
    examType: 'Proposal',
    gender: 'M',
    thesisTitle: 'Kajian Dosis Radiasi Sekunder di Sekitar Ruangan CT-Scan 64-Slice',
  },
  {
    id: 'exam-d4-22',
    studentId: 'mhs-22',
    name: 'Sri Mulyani',
    nim: 'P1337430223012',
    kelas: 'RPL JT',
    status: 'belum',
    examType: 'Proposal',
    gender: 'F',
    hasManuscript: true,
    thesisTitle: 'Analisis Reject Film/Image Digital Radiography di Instalasi Radiologi RSUD Tipe B',
  },
  {
    id: 'exam-d4-23',
    studentId: 'mhs-23',
    name: 'Dedi Irawan',
    nim: 'P1337430223013',
    kelas: 'RPL JT',
    status: 'belum',
    examType: 'Proposal',
    gender: 'M',
    hasManuscript: false,
    thesisTitle: 'Optimasi Protokol CT Angiografi Serebral dengan Teknik Bolus Tracking',
  },
  {
    id: 'exam-d4-24',
    studentId: 'mhs-24',
    name: 'Wulan Nuraini',
    nim: 'P1337430223014',
    kelas: 'RPL JT',
    status: 'belum',
    examType: 'Proposal',
    gender: 'F',
    hasManuscript: true,
    thesisTitle: 'Evaluasi Ergonomi Kerja Radiografer saat Pengoperasian Pesawat X-Ray Portable di ICU',
  },
  {
    id: 'exam-d4-25',
    studentId: 'mhs-25',
    name: 'Joko Susilo',
    nim: 'P1337430223015',
    kelas: 'RPL JT',
    status: 'belum',
    examType: 'Proposal',
    gender: 'M',
    hasManuscript: false,
    thesisTitle: 'Analisis Kualitas Citra Panoramik Digital pada Pasien dengan Restorasi Gigi',
  },

  // === RPL Stikes 17 (15 Mahasiswa) ===
  {
    id: 'exam-d4-26',
    studentId: 'mhs-26',
    name: 'Dewi Anggraini',
    nim: 'P1337430224001',
    kelas: 'RPL Stikes 17',
    status: 'selesai',
    examType: 'Skripsi',
    gender: 'F',
    thesisTitle: 'Uji Kualitas Harian Linear Accelerator (LINAC) Menggunakan Perangkat EPID',
  },
  {
    id: 'exam-d4-27',
    studentId: 'mhs-27',
    name: 'Wahyu Hidayat',
    nim: 'P1337430224002',
    kelas: 'RPL Stikes 17',
    status: 'selesai',
    examType: 'Skripsi',
    gender: 'M',
    thesisTitle: 'Perbandingan Akurasi Pengukuran Volume Tumor pada CT Simulasi 3D dan 4D',
  },
  {
    id: 'exam-d4-28',
    studentId: 'mhs-28',
    name: 'Fitria Nurjanah',
    nim: 'P1337430224003',
    kelas: 'RPL Stikes 17',
    status: 'selesai',
    examType: 'Skripsi',
    gender: 'F',
    thesisTitle: 'Analisis Waktu Tunggu Pemeriksaan USG Abdomen di Unit Rawat Jalan',
  },
  {
    id: 'exam-d4-29',
    studentId: 'mhs-29',
    name: 'Andi Wijaya',
    nim: 'P1337430224004',
    kelas: 'RPL Stikes 17',
    status: 'selesai',
    examType: 'Skripsi',
    gender: 'M',
    thesisTitle: 'Evaluasi Kinerja Grid Ratio pada Radiografi Pelvis Dewasa Menggunakan Phantom',
  },
  {
    id: 'exam-d4-30',
    studentId: 'mhs-30',
    name: 'Rini Astuti',
    nim: 'P1337430224005',
    kelas: 'RPL Stikes 17',
    status: 'berjalan',
    examType: 'Skripsi',
    gender: 'F',
    thesisTitle: 'Pengaruh Pitch terhadap Noise dan Dosis CT-Scan Abdomen pada Phantom Air',
  },
  {
    id: 'exam-d4-31',
    studentId: 'mhs-31',
    name: 'Galih Permana',
    nim: 'P1337430224006',
    kelas: 'RPL Stikes 17',
    status: 'berjalan',
    examType: 'Proposal',
    gender: 'M',
    thesisTitle: 'Analisis Pergeseran Setup Pasien Kanker Serviks pada Penyinaran 3D-CRT',
  },
  {
    id: 'exam-d4-32',
    studentId: 'mhs-32',
    name: 'Melati Kusuma',
    nim: 'P1337430224007',
    kelas: 'RPL Stikes 17',
    status: 'terjadwal',
    examType: 'Skripsi',
    gender: 'F',
    thesisTitle: 'Evaluasi Penerapan Sistem Informasi Radiologi (RIS) terhadap Akurasi Data Pasien',
  },
  {
    id: 'exam-d4-33',
    studentId: 'mhs-33',
    name: 'Taufik Rahman',
    nim: 'P1337430224008',
    kelas: 'RPL Stikes 17',
    status: 'terjadwal',
    examType: 'Skripsi',
    gender: 'M',
    thesisTitle: 'Uji Homogenitas dan Uniformitas Citra CT-Scan pada Variasi Filter Rekonstruksi',
  },
  {
    id: 'exam-d4-34',
    studentId: 'mhs-34',
    name: 'Putri Intan Sari',
    nim: 'P1337430224009',
    kelas: 'RPL Stikes 17',
    status: 'terjadwal',
    examType: 'Proposal',
    gender: 'F',
    thesisTitle: 'Kajian Keselamatan Radiasi pada Pemeriksaan Radiografi Dental Periapikal',
  },
  {
    id: 'exam-d4-35',
    studentId: 'mhs-35',
    name: 'Bayu Prasetyo',
    nim: 'P1337430224010',
    kelas: 'RPL Stikes 17',
    status: 'terjadwal',
    examType: 'Proposal',
    gender: 'M',
    thesisTitle: 'Perbandingan Sudut Penyudutan Tabung Proyeksi Aksial Clavicula pada Trauma',
  },
  {
    id: 'exam-d4-36',
    studentId: 'mhs-36',
    name: 'Novianti Lestari',
    nim: 'P1337430224011',
    kelas: 'RPL Stikes 17',
    status: 'belum',
    examType: 'Proposal',
    gender: 'F',
    hasManuscript: true,
    thesisTitle: 'Analisis Faktor Pengulangan Citra pada Pemeriksaan Radiografi Vertebra Lumbal',
  },
  {
    id: 'exam-d4-37',
    studentId: 'mhs-37',
    name: 'Eka Saputra',
    nim: 'P1337430224012',
    kelas: 'RPL Stikes 17',
    status: 'belum',
    examType: 'Proposal',
    gender: 'M',
    hasManuscript: false,
    thesisTitle: 'Optimasi Media Kontras Iodium pada Pemeriksaan CT Urografi Fase Ekskresi',
  },
  {
    id: 'exam-d4-38',
    studentId: 'mhs-38',
    name: 'Kartika Dewi',
    nim: 'P1337430224013',
    kelas: 'RPL Stikes 17',
    status: 'belum',
    examType: 'Proposal',
    gender: 'F',
    hasManuscript: true,
    thesisTitle: 'Evaluasi Kesiapan Ruang Pemeriksaan MRI 1.5 Tesla terhadap Standar Zona Keamanan',
  },
  {
    id: 'exam-d4-39',
    studentId: 'mhs-39',
    name: 'Rendi Kurniawan',
    nim: 'P1337430224014',
    kelas: 'RPL Stikes 17',
    status: 'belum',
    examType: 'Proposal',
    gender: 'M',
    hasManuscript: false,
    thesisTitle: 'Analisis Kualitas Citra Fluoroskopi C-Arm pada Berbagai Mode Dosis Rendah',
  },
  {
    id: 'exam-d4-40',
    studentId: 'mhs-40',
    name: 'Desi Ratnasari',
    nim: 'P1337430224015',
    kelas: 'RPL Stikes 17',
    status: 'belum',
    examType: 'Proposal',
    gender: 'F',
    hasManuscript: true,
    thesisTitle: 'Perancangan Panduan Digital Edukasi Persiapan Pemeriksaan CT-Scan Abdomen Kontras',
  },
];

interface CompletedPreset {
  daysAgo: number;
  room: string;
  time: string;
  durationSeconds: number;
  ketuaScore: number;
  penguji1Score: number;
  penguji2Score: number;
  guidance1: number;
  guidance2: number;
  outcome: ExamOutcomeStatus;
  revisionDays: number;
}

const COMPLETED_PRESETS: CompletedPreset[] = [
  {
    daysAgo: -4,
    room: 'Ruang Sidang Utama Lt. 2 JTRR',
    time: '08:00 - 09:05 WIB',
    durationSeconds: 56 * 60 + 20,
    ketuaScore: 88,
    penguji1Score: 86,
    penguji2Score: 85,
    guidance1: 90,
    guidance2: 88,
    outcome: 'Lulus Dengan Revisi',
    revisionDays: 14,
  },
  {
    daysAgo: -3,
    room: 'R-Lab 1 / Ruang Sidang JTRR',
    time: '09:30 - 10:35 WIB',
    durationSeconds: 61 * 60 + 45,
    ketuaScore: 89,
    penguji1Score: 87,
    penguji2Score: 88,
    guidance1: 91,
    guidance2: 89,
    outcome: 'Lulus Tanpa Revisi',
    revisionDays: 0,
  },
  {
    daysAgo: -3,
    room: 'R-Seminar A Lt. 3',
    time: '11:00 - 12:05 WIB',
    durationSeconds: 58 * 60 + 10,
    ketuaScore: 84,
    penguji1Score: 82,
    penguji2Score: 83,
    guidance1: 86,
    guidance2: 85,
    outcome: 'Lulus Dengan Revisi',
    revisionDays: 14,
  },
  {
    daysAgo: -2,
    room: 'R-Lab Fisika Radiasi',
    time: '08:30 - 09:35 WIB',
    durationSeconds: 54 * 60 + 30,
    ketuaScore: 86,
    penguji1Score: 85,
    penguji2Score: 84,
    guidance1: 88,
    guidance2: 87,
    outcome: 'Lulus Dengan Revisi',
    revisionDays: 14,
  },
  {
    daysAgo: -2,
    room: 'R-CT Scan Simulasi JTRR',
    time: '13:00 - 14:05 WIB',
    durationSeconds: 63 * 60 + 15,
    ketuaScore: 90,
    penguji1Score: 88,
    penguji2Score: 89,
    guidance1: 92,
    guidance2: 90,
    outcome: 'Lulus Tanpa Revisi',
    revisionDays: 0,
  },
  {
    daysAgo: -1,
    room: 'R-Seminar B Lt. 3',
    time: '09:00 - 10:05 WIB',
    durationSeconds: 59 * 60 + 5,
    ketuaScore: 83,
    penguji1Score: 81,
    penguji2Score: 82,
    guidance1: 85,
    guidance2: 84,
    outcome: 'Lulus Dengan Revisi',
    revisionDays: 14,
  },
  {
    daysAgo: -1,
    room: 'R-MRI Edukasi JTRR',
    time: '10:30 - 11:35 WIB',
    durationSeconds: 60 * 60 + 40,
    ketuaScore: 87,
    penguji1Score: 86,
    penguji2Score: 85,
    guidance1: 89,
    guidance2: 87,
    outcome: 'Lulus Dengan Revisi',
    revisionDays: 14,
  },
  {
    daysAgo: -1,
    room: 'Ruang Sidang Utama Lt. 2 JTRR',
    time: '13:30 - 14:35 WIB',
    durationSeconds: 57 * 60 + 50,
    ketuaScore: 85,
    penguji1Score: 84,
    penguji2Score: 86,
    guidance1: 87,
    guidance2: 86,
    outcome: 'Lulus Dengan Revisi',
    revisionDays: 14,
  },
  {
    daysAgo: -1,
    room: 'R-Lab 2 / Ruang Seminar Radioterapi',
    time: '14:45 - 15:50 WIB',
    durationSeconds: 62 * 60 + 25,
    ketuaScore: 88,
    penguji1Score: 87,
    penguji2Score: 88,
    guidance1: 90,
    guidance2: 88,
    outcome: 'Lulus Tanpa Revisi',
    revisionDays: 0,
  },
  {
    daysAgo: -1,
    room: 'R-Lab Proteksi Dosis',
    time: '15:15 - 16:20 WIB',
    durationSeconds: 55 * 60 + 18,
    ketuaScore: 82,
    penguji1Score: 80,
    penguji2Score: 81,
    guidance1: 84,
    guidance2: 83,
    outcome: 'Lulus Dengan Revisi',
    revisionDays: 14,
  },
];

interface OngoingPreset {
  room: string;
  time: string;
  activeSegment: ExamTimerSegmentKey;
  elapsedSeconds: number;
  segmentRemainingSeconds: number;
  segmentStatus: 'running' | 'paused';
  ketuaSudahNilai: boolean;
}

const ONGOING_PRESETS: OngoingPreset[] = [
  {
    room: 'Ruang Sidang Utama Lt. 2 JTRR',
    time: '08:00 - 09:05 WIB',
    activeSegment: 'penguji1',
    elapsedSeconds: 34 * 60 + 20,
    segmentRemainingSeconds: 8 * 60 + 40,
    segmentStatus: 'running',
    ketuaSudahNilai: true,
  },
  {
    room: 'R-Lab 1 / Ruang Sidang JTRR',
    time: '08:15 - 09:20 WIB',
    activeSegment: 'presentasi',
    elapsedSeconds: 11 * 60 + 45,
    segmentRemainingSeconds: 3 * 60 + 15,
    segmentStatus: 'running',
    ketuaSudahNilai: false,
  },
  {
    room: 'R-CT Scan Simulasi JTRR',
    time: '08:30 - 09:35 WIB',
    activeSegment: 'ketuaPenguji',
    elapsedSeconds: 22 * 60 + 10,
    segmentRemainingSeconds: 7 * 60 + 50,
    segmentStatus: 'running',
    ketuaSudahNilai: false,
  },
  {
    room: 'R-MRI Edukasi JTRR',
    time: '08:45 - 09:50 WIB',
    activeSegment: 'diskusiKeputusan',
    elapsedSeconds: 61 * 60 + 35,
    segmentRemainingSeconds: 3 * 60 + 25,
    segmentStatus: 'running',
    ketuaSudahNilai: true,
  },
  {
    room: 'R-Seminar A Lt. 3',
    time: '09:00 - 10:05 WIB',
    activeSegment: 'ketuaPenguji',
    elapsedSeconds: 26 * 60 + 5,
    segmentRemainingSeconds: 3 * 60 + 55,
    segmentStatus: 'paused',
    ketuaSudahNilai: false,
  },
  {
    room: 'R-Seminar B Lt. 3',
    time: '09:15 - 10:20 WIB',
    activeSegment: 'presentasi',
    elapsedSeconds: 9 * 60 + 12,
    segmentRemainingSeconds: 5 * 60 + 48,
    segmentStatus: 'running',
    ketuaSudahNilai: false,
  },
  {
    room: 'R-Lab Fisika Radiasi',
    time: '09:30 - 10:35 WIB',
    activeSegment: 'penguji1',
    elapsedSeconds: 38 * 60 + 50,
    segmentRemainingSeconds: 6 * 60 + 10,
    segmentStatus: 'running',
    ketuaSudahNilai: true,
  },
];

const UPCOMING_ROOMS = [
  'Ruang Sidang Utama Lt. 2 JTRR',
  'R-Lab 1 / Ruang Sidang JTRR',
  'R-Lab 2 / Ruang Seminar Radioterapi',
  'R-CT Scan Simulasi JTRR',
  'R-MRI Edukasi JTRR',
  'R-Seminar A Lt. 3',
  'R-Seminar B Lt. 3',
  'R-Lab Fisika Radiasi',
];

const UPCOMING_TIMES = [
  '08:00 - 09:05 WIB',
  '09:30 - 10:35 WIB',
  '11:00 - 12:05 WIB',
  '13:30 - 14:35 WIB',
];

function pickDistinctPlotting(scheduleSeq: number) {
  const n = LECTURERS.length; // 9 dosen
  const p1Idx = scheduleSeq % n;
  const p2Idx = (scheduleSeq + 1) % n;
  const ketuaIdx = (scheduleSeq + 2) % n;
  const peng1Idx = (scheduleSeq + 3) % n;
  const peng2Idx = (scheduleSeq + 4) % n;
  const panIdx = scheduleSeq % INITIAL_PANITERAS.length; // 5 panitera (index 0 = Dra. Sri Wahyuni, M.Kes)

  return {
    pembimbing1: LECTURERS[p1Idx],
    pembimbing2: LECTURERS[p2Idx],
    ketuaPenguji: LECTURERS[ketuaIdx],
    penguji1: LECTURERS[peng1Idx],
    penguji2: LECTURERS[peng2Idx],
    panitera: INITIAL_PANITERAS[panIdx],
  };
}

function createInitialActualDuration(
  preset: CompletedPreset | null,
  ongoingPreset: OngoingPreset | null,
  nowMs: number
): ExamActualDuration | undefined {
  if (preset) {
    const endedAt = nowMs + preset.daysAgo * 86400 * 1000;
    const startedAt = endedAt - preset.durationSeconds * 1000;
    return {
      status: 'completed',
      startedAtEpochMs: startedAt,
      lastResumedEpochMs: null,
      accumulatedSeconds: preset.durationSeconds,
      endedAtEpochMs: endedAt,
      finalDurationSeconds: preset.durationSeconds,
      stoppedReason: 'skripsi_3_penguji',
    };
  }
  if (ongoingPreset) {
    const startedAt = nowMs - ongoingPreset.elapsedSeconds * 1000;
    if (ongoingPreset.segmentStatus === 'paused') {
      return {
        status: 'paused',
        startedAtEpochMs: startedAt,
        lastResumedEpochMs: null,
        accumulatedSeconds: ongoingPreset.elapsedSeconds,
        endedAtEpochMs: null,
        finalDurationSeconds: null,
      };
    }
    return {
      status: 'running',
      startedAtEpochMs: startedAt,
      lastResumedEpochMs: nowMs,
      accumulatedSeconds: ongoingPreset.elapsedSeconds,
      endedAtEpochMs: null,
      finalDurationSeconds: null,
    };
  }
  return undefined;
}

export function buildSimulatedExams(nowMs: number = Date.now()): ExamRecord[] {
  const todayKey = shiftDateKey(0, nowMs);
  let completedCounter = 0;
  let ongoingCounter = 0;
  let upcomingCounter = 0;
  let scheduleSeq = 0;

  return STUDENT_BLUEPRINTS.map((bp, idx) => {
    const seq = idx + 1;
    const slug = bp.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    const photoUrl =
      bp.gender === 'F'
        ? PHOTO_FEMALE
        : seq % 2 === 1
          ? PHOTO_MALE_1
          : PHOTO_MALE_2;

    const baseRegDate = shiftDateKey(-5 - (idx % 6), nowMs);
    const registeredAt = formatWibDateTime(baseRegDate, 8 + (idx % 8), (idx * 7) % 60);
    const emailSlug = bp.name.toLowerCase().replace(/[^a-z0-9]+/g, '.');
    const waNumber = `0812${String(34000000 + seq * 137).slice(0, 8)}`;

    const baseGuidance = {
      pembimbing1: {
        submitted: false,
        score: null as number | null,
        criteria: createDefaultGuidanceCriteria(85),
        notes: '',
        signed: false,
        signatureMode: null as null | 'stamp',
        signatureDataUrl: null as string | null,
        submittedAt: null as string | null,
      },
      pembimbing2: {
        submitted: false,
        score: null as number | null,
        criteria: createDefaultGuidanceCriteria(86),
        notes: '',
        signed: false,
        signatureMode: null as null | 'stamp',
        signatureDataUrl: null as string | null,
        submittedAt: null as string | null,
      },
    };

    if (bp.status === 'belum') {
      const hasDoc = Boolean(bp.hasManuscript);
      return {
        id: bp.id,
        isRegistered: true,
        registeredAt,
        student: {
          id: bp.studentId,
          name: bp.name,
          nim: bp.nim,
          prodi: SPECIAL_PRODI,
          kelas: bp.kelas,
          semester: 'Semester VII',
          academicYear: DEFAULT_ACADEMIC_YEAR,
          photoUrl,
          photoVerified: hasDoc,
          photoFileName: `pasfoto_${slug}.jpg`,
          photoFileSize: `${170 + ((seq * 7) % 90)} KB`,
          thesisTitle: bp.thesisTitle,
          whatsappNumber: waNumber,
          email: `${emailSlug}@student.poltekkes-smg.ac.id`,
          isActive: true,
        },
        examType: 'Proposal',
        schedule: {
          isScheduled: false,
          date: shiftDateKey(5 + (idx % 5), nowMs),
          time: '09:00 - 10:05 WIB',
          room: 'R-Lab 1 / Ruang Sidang JTRR',
          zoomLink: '',
          invitationNumber: `PP.04.03/JTRR/${String(140 + seq).padStart(4, '0')}/2026`,
          beritaAcaraNumber: '',
          invitationIssued: false,
          paniteraId: '',
        },
        pembimbing1Id: '',
        pembimbing2Id: '',
        ketuaPengujiId: '',
        penguji1Id: '',
        penguji2Id: '',
        manuscript: {
          uploaded: hasDoc,
          fileName: hasDoc ? `Proposal_${slug}_${bp.nim}.docx` : '',
          fileSize: hasDoc ? `${(1.4 + ((seq * 3) % 12) / 10).toFixed(1)} MB` : '',
          uploadedAt: hasDoc ? formatWibDateTime(shiftDateKey(-2, nowMs), 10 + (seq % 5), 20) : '',
          abstractText: `Proposal penelitian berjudul "${bp.thesisTitle}" diajukan pada ${SPECIAL_PRODI} untuk tahap verifikasi berkas dan penjadwalan seminar proposal.`,
        },
        guidanceScores: baseGuidance,
        examinerEvaluations: {
          ketuaPenguji: createEmptyExaminerSlot(),
          penguji1: createEmptyExaminerSlot(),
          penguji2: createEmptyExaminerSlot(),
        },
      };
    }

    const plotted = pickDistinctPlotting(scheduleSeq++);
    const invNo = `PP.04.03/JTRR/${String(100 + seq).padStart(4, '0')}/2026`;
    const fileLabel = bp.examType === 'Proposal' ? 'Proposal' : 'Skripsi';
    const manuscript = {
      uploaded: true,
      fileName: `${fileLabel}_${slug}_${bp.nim}.docx`,
      fileSize: `${(1.8 + ((seq * 3) % 14) / 10).toFixed(1)} MB`,
      uploadedAt: formatWibDateTime(shiftDateKey(-3, nowMs), 9 + (seq % 6), 15),
      abstractText: `Naskah ${fileLabel.toLowerCase()} "${bp.thesisTitle}" telah melalui validasi format pedoman penulisan tugas akhir JTRR Poltekkes Kemenkes Semarang beserta analisis data kuantitatif dan tinjauan pustaka mutakhir.`,
    };

    if (bp.status === 'selesai') {
      const preset = COMPLETED_PRESETS[completedCounter % COMPLETED_PRESETS.length];
      completedCounter++;
      const examDateKey = shiftDateKey(preset.daysAgo, nowMs);
      const baNo = `BA/PP.04.03/JTRR/${String(200 + completedCounter).padStart(4, '0')}/2026`;
      const submittedStampTime = formatWibDateTime(examDateKey, 14, 10 + completedCounter * 3);
      const guidanceStampTime = formatWibDateTime(
        shiftDateKey(preset.daysAgo - 1, nowMs),
        15,
        20
      );

      const ketuaSlot = createEmptyExaminerSlot();
      ketuaSlot.skripsi = {
        revisionNotes: '1. Lengkapi tabel analisis dosis dan perbandingan referensi standar nasional pada Bab IV.',
        revisionPages: 'Hal. 41–45',
        examScore: preset.ketuaScore,
        criteria: {
          presentasi: Math.min(100, preset.ketuaScore + 1),
          penguasaanMateri: preset.ketuaScore,
          argumentasi: preset.ketuaScore,
          tataTulis: Math.max(60, preset.ketuaScore - 1),
        },
        rubric: createDefaultSkripsiRubric(preset.ketuaScore),
        status: preset.outcome,
        revisionDays: preset.revisionDays,
        signed: true,
        signatureMode: 'stamp',
        signatureDataUrl: createStampSignatureDataUrl(
          plotted.ketuaPenguji.name,
          plotted.ketuaPenguji.nip
        ),
        submitted: true,
        submittedAt: submittedStampTime,
      };
      ketuaSlot.correctionFile = {
        uploaded: true,
        fileName: `Koreksi_Ketua_${slug}.docx`,
        fileSize: '2.4 MB',
        uploadedAt: submittedStampTime,
        notes: 'Catatan perbaikan telah disematkan melalui track-changes.',
      };

      const p1Slot = createEmptyExaminerSlot();
      p1Slot.skripsi = {
        revisionNotes: '2. Pertajam penjelasan metode kalibrasi dan uji statistik pada Bab III serta pembahasan.',
        revisionPages: 'Hal. 26–32',
        examScore: preset.penguji1Score,
        criteria: {
          presentasi: Math.min(100, preset.penguji1Score + 1),
          penguasaanMateri: preset.penguji1Score,
          argumentasi: Math.max(60, preset.penguji1Score - 1),
          tataTulis: preset.penguji1Score,
        },
        rubric: createDefaultSkripsiRubric(preset.penguji1Score),
        status: preset.outcome,
        revisionDays: preset.revisionDays,
        signed: true,
        signatureMode: 'stamp',
        signatureDataUrl: createStampSignatureDataUrl(
          plotted.penguji1.name,
          plotted.penguji1.nip
        ),
        submitted: true,
        submittedAt: submittedStampTime,
      };
      p1Slot.correctionFile = {
        uploaded: true,
        fileName: `Koreksi_Penguji1_${slug}.docx`,
        fileSize: '2.3 MB',
        uploadedAt: submittedStampTime,
        notes: 'Saran metodologi ditambahkan pada Bab III.',
      };

      const p2Slot = createEmptyExaminerSlot();
      p2Slot.skripsi = {
        revisionNotes: '3. Rapikan tata penulisan daftar pustaka dan keterangan gambar citra radiografi.',
        revisionPages: 'Hal. 14, 52',
        examScore: preset.penguji2Score,
        criteria: {
          presentasi: Math.min(100, preset.penguji2Score + 1),
          penguasaanMateri: preset.penguji2Score,
          argumentasi: Math.max(60, preset.penguji2Score - 1),
          tataTulis: preset.penguji2Score,
        },
        rubric: createDefaultSkripsiRubric(preset.penguji2Score),
        status: preset.outcome,
        revisionDays: preset.revisionDays,
        signed: true,
        signatureMode: 'stamp',
        signatureDataUrl: createStampSignatureDataUrl(
          plotted.penguji2.name,
          plotted.penguji2.nip
        ),
        submitted: true,
        submittedAt: submittedStampTime,
      };
      p2Slot.correctionFile = {
        uploaded: true,
        fileName: `Koreksi_Penguji2_${slug}.docx`,
        fileSize: '2.3 MB',
        uploadedAt: submittedStampTime,
        notes: 'Sitasi dan tata tulis telah ditandai.',
      };

      return {
        id: bp.id,
        isRegistered: true,
        registeredAt,
        student: {
          id: bp.studentId,
          name: bp.name,
          nim: bp.nim,
          prodi: SPECIAL_PRODI,
          kelas: bp.kelas,
          semester: 'Semester VIII',
          academicYear: DEFAULT_ACADEMIC_YEAR,
          photoUrl,
          photoVerified: true,
          photoFileName: `pasfoto_${slug}.jpg`,
          photoFileSize: `${180 + (seq % 50)} KB`,
          thesisTitle: bp.thesisTitle,
          whatsappNumber: waNumber,
          email: `${emailSlug}@student.poltekkes-smg.ac.id`,
          isActive: true,
        },
        examType: 'Skripsi',
        schedule: {
          isScheduled: true,
          date: examDateKey,
          time: preset.time,
          room: preset.room,
          zoomLink: `https://zoom.us/j/98123${String(4500 + seq)}`,
          invitationNumber: invNo,
          beritaAcaraNumber: baNo,
          invitationIssued: true,
          paniteraId: plotted.panitera.id,
        },
        pembimbing1Id: plotted.pembimbing1.id,
        pembimbing2Id: plotted.pembimbing2.id,
        ketuaPengujiId: plotted.ketuaPenguji.id,
        penguji1Id: plotted.penguji1.id,
        penguji2Id: plotted.penguji2.id,
        manuscript,
        guidanceScores: {
          pembimbing1: {
            submitted: true,
            score: preset.guidance1,
            criteria: createDefaultGuidanceCriteria(preset.guidance1),
            notes: 'Mahasiswa aktif berkonsultasi dan konsisten menyelesaikan seluruh tahapan revisi bimbingan.',
            signed: true,
            signatureMode: 'stamp',
            signatureDataUrl: createStampSignatureDataUrl(
              plotted.pembimbing1.name,
              plotted.pembimbing1.nip
            ),
            submittedAt: guidanceStampTime,
          },
          pembimbing2: {
            submitted: true,
            score: preset.guidance2,
            criteria: createDefaultGuidanceCriteria(preset.guidance2),
            notes: 'Analisis data dan penulisan telah sesuai buku pedoman tugas akhir JTRR.',
            signed: true,
            signatureMode: 'stamp',
            signatureDataUrl: createStampSignatureDataUrl(
              plotted.pembimbing2.name,
              plotted.pembimbing2.nip
            ),
            submittedAt: guidanceStampTime,
          },
        },
        examinerEvaluations: {
          ketuaPenguji: ketuaSlot,
          penguji1: p1Slot,
          penguji2: p2Slot,
        },
        actualDuration: createInitialActualDuration(preset, null, nowMs),
      };
    }

    if (bp.status === 'berjalan') {
      const onPreset = ONGOING_PRESETS[ongoingCounter % ONGOING_PRESETS.length];
      ongoingCounter++;

      const guidanceReady = bp.examType === 'Skripsi';
      const ketuaSlot = createEmptyExaminerSlot();
      if (onPreset.ketuaSudahNilai) {
        if (bp.examType === 'Proposal') {
          ketuaSlot.proposal = {
            revisionNotes: 'Pertajam ruang lingkup sampel penelitian pada Bab III.',
            revisionPages: 'Hal. 18–20',
            status: 'Diterima (Dapat Diteruskan)',
            revisionDays: 14,
            signed: true,
            signatureMode: 'stamp',
            signatureDataUrl: createStampSignatureDataUrl(
              plotted.ketuaPenguji.name,
              plotted.ketuaPenguji.nip
            ),
            submitted: true,
            submittedAt: formatWibDateTime(todayKey, 9, 15),
          };
        } else {
          ketuaSlot.skripsi = {
            revisionNotes: 'Perjelas pembahasan nilai dosis pada tabel perbandingan hasil.',
            revisionPages: 'Hal. 38–40',
            examScore: 86,
            criteria: {
              presentasi: 87,
              penguasaanMateri: 86,
              argumentasi: 86,
              tataTulis: 85,
            },
            rubric: createDefaultSkripsiRubric(86),
            status: 'Lulus Dengan Revisi',
            revisionDays: 14,
            signed: true,
            signatureMode: 'stamp',
            signatureDataUrl: createStampSignatureDataUrl(
              plotted.ketuaPenguji.name,
              plotted.ketuaPenguji.nip
            ),
            submitted: true,
            submittedAt: formatWibDateTime(todayKey, 9, 25),
          };
        }
      }

      return {
        id: bp.id,
        isRegistered: true,
        registeredAt,
        student: {
          id: bp.studentId,
          name: bp.name,
          nim: bp.nim,
          prodi: SPECIAL_PRODI,
          kelas: bp.kelas,
          semester: bp.examType === 'Proposal' ? 'Semester VII' : 'Semester VIII',
          academicYear: DEFAULT_ACADEMIC_YEAR,
          photoUrl,
          photoVerified: true,
          photoFileName: `pasfoto_${slug}.jpg`,
          photoFileSize: `${178 + (seq % 45)} KB`,
          thesisTitle: bp.thesisTitle,
          whatsappNumber: waNumber,
          email: `${emailSlug}@student.poltekkes-smg.ac.id`,
          isActive: true,
        },
        examType: bp.examType,
        schedule: {
          isScheduled: true,
          date: todayKey,
          time: onPreset.time,
          room: onPreset.room,
          zoomLink: `https://zoom.us/j/94000${String(1000 + seq)}`,
          invitationNumber: invNo,
          beritaAcaraNumber: '',
          invitationIssued: true,
          paniteraId: plotted.panitera.id,
        },
        pembimbing1Id: plotted.pembimbing1.id,
        pembimbing2Id: plotted.pembimbing2.id,
        ketuaPengujiId: plotted.ketuaPenguji.id,
        penguji1Id: plotted.penguji1.id,
        penguji2Id: plotted.penguji2.id,
        manuscript,
        guidanceScores: guidanceReady
          ? {
              pembimbing1: {
                submitted: true,
                score: 88,
                criteria: createDefaultGuidanceCriteria(88),
                notes: 'Layak maju ujian sidang akhir dengan kesiapan materi baik.',
                signed: true,
                signatureMode: 'stamp',
                signatureDataUrl: createStampSignatureDataUrl(
                  plotted.pembimbing1.name,
                  plotted.pembimbing1.nip
                ),
                submittedAt: formatWibDateTime(shiftDateKey(-1, nowMs), 16, 0),
              },
              pembimbing2: {
                submitted: true,
                score: 86,
                criteria: createDefaultGuidanceCriteria(86),
                notes: 'Sistematika penyusunan dan data telah lengkap.',
                signed: true,
                signatureMode: 'stamp',
                signatureDataUrl: createStampSignatureDataUrl(
                  plotted.pembimbing2.name,
                  plotted.pembimbing2.nip
                ),
                submittedAt: formatWibDateTime(shiftDateKey(-1, nowMs), 16, 15),
              },
            }
          : baseGuidance,
        examinerEvaluations: {
          ketuaPenguji: ketuaSlot,
          penguji1: createEmptyExaminerSlot(),
          penguji2: createEmptyExaminerSlot(),
        },
        actualDuration: createInitialActualDuration(null, onPreset, nowMs),
      };
    }

    // bp.status === 'terjadwal'
    const upIdx = upcomingCounter++;
    const futureOffset = 1 + Math.floor(upIdx / 3); // +1 .. +4 hari ke depan
    const futureDateKey = shiftDateKey(futureOffset, nowMs);
    const upRoom = UPCOMING_ROOMS[upIdx % UPCOMING_ROOMS.length];
    const upTime = UPCOMING_TIMES[upIdx % UPCOMING_TIMES.length];

    return {
      id: bp.id,
      isRegistered: true,
      registeredAt,
      student: {
        id: bp.studentId,
        name: bp.name,
        nim: bp.nim,
        prodi: SPECIAL_PRODI,
        kelas: bp.kelas,
        semester: bp.examType === 'Proposal' ? 'Semester VII' : 'Semester VIII',
        academicYear: DEFAULT_ACADEMIC_YEAR,
        photoUrl,
        photoVerified: true,
        photoFileName: `pasfoto_${slug}.jpg`,
        photoFileSize: `${175 + (seq % 40)} KB`,
        thesisTitle: bp.thesisTitle,
        whatsappNumber: waNumber,
        email: `${emailSlug}@student.poltekkes-smg.ac.id`,
        isActive: true,
      },
      examType: bp.examType,
      schedule: {
        isScheduled: true,
        date: futureDateKey,
        time: upTime,
        room: upRoom,
        zoomLink: upIdx % 2 === 0 ? `https://zoom.us/j/95510${String(2000 + seq)}` : '',
        invitationNumber: invNo,
        beritaAcaraNumber: '',
        invitationIssued: true,
        paniteraId: plotted.panitera.id,
      },
      pembimbing1Id: plotted.pembimbing1.id,
      pembimbing2Id: plotted.pembimbing2.id,
      ketuaPengujiId: plotted.ketuaPenguji.id,
      penguji1Id: plotted.penguji1.id,
      penguji2Id: plotted.penguji2.id,
      manuscript,
      guidanceScores:
        bp.examType === 'Skripsi' && upIdx % 2 === 0
          ? {
              pembimbing1: {
                submitted: true,
                score: 87,
                criteria: createDefaultGuidanceCriteria(87),
                notes: 'Siap mengikuti sidang akhir sesuai jadwal.',
                signed: true,
                signatureMode: 'stamp',
                signatureDataUrl: createStampSignatureDataUrl(
                  plotted.pembimbing1.name,
                  plotted.pembimbing1.nip
                ),
                submittedAt: formatWibDateTime(todayKey, 8, 30),
              },
              pembimbing2: baseGuidance.pembimbing2,
            }
          : baseGuidance,
      examinerEvaluations: {
        ketuaPenguji: createEmptyExaminerSlot(),
        penguji1: createEmptyExaminerSlot(),
        penguji2: createEmptyExaminerSlot(),
      },
    };
  });
}

function buildSegmentState(
  status: ExamTimerSegmentState['status'],
  remainingSeconds: number,
  nowMs: number
): ExamTimerSegmentState {
  return {
    durationSeconds: DEFAULT_SEGMENT_DURATION_SECONDS,
    remainingSecondsAtPause: remainingSeconds,
    status,
    lastStartedEpochMs: status === 'running' ? nowMs : null,
    alertDismissed: status === 'finished',
    updatedAtEpochMs: nowMs,
  };
}

export function buildInitialExamTimers(
  exams: ExamRecord[],
  nowMs: number = Date.now()
): Record<string, ExamTimerState> {
  const timers: Record<string, ExamTimerState> = {};
  let ongoingIdx = 0;

  for (const exam of exams) {
    if (exam.actualDuration?.status === 'completed') {
      const segments: Record<ExamTimerSegmentKey, ExamTimerSegmentState> = {
        presentasi: buildSegmentState('finished', 0, nowMs),
        ketuaPenguji: buildSegmentState('finished', 0, nowMs),
        penguji1: buildSegmentState('finished', 0, nowMs),
        penguji2: buildSegmentState('finished', 0, nowMs),
        diskusiKeputusan: {
          ...buildSegmentState('finished', 0, nowMs),
          durationSeconds: 5 * 60,
        },
      };
      timers[exam.id] = {
        examId: exam.id,
        activeSegment: 'diskusiKeputusan',
        segments,
        durationSeconds: 5 * 60,
        remainingSecondsAtPause: 0,
        status: 'finished',
        lastStartedEpochMs: null,
        alertDismissed: true,
        updatedAtEpochMs: nowMs,
        actualDuration: exam.actualDuration,
      };
      continue;
    }

    if (
      exam.actualDuration &&
      (exam.actualDuration.status === 'running' || exam.actualDuration.status === 'paused')
    ) {
      const preset = ONGOING_PRESETS[ongoingIdx % ONGOING_PRESETS.length];
      ongoingIdx++;
      const order: ExamTimerSegmentKey[] = [
        'presentasi',
        'ketuaPenguji',
        'penguji1',
        'penguji2',
        'diskusiKeputusan',
      ];
      const activeIdx = order.indexOf(preset.activeSegment);
      const segments = {} as Record<ExamTimerSegmentKey, ExamTimerSegmentState>;

      order.forEach((key, sIdx) => {
        const segDur = key === 'diskusiKeputusan' ? 5 * 60 : DEFAULT_SEGMENT_DURATION_SECONDS;
        if (sIdx < activeIdx) {
          segments[key] = { ...buildSegmentState('finished', 0, nowMs), durationSeconds: segDur };
        } else if (sIdx === activeIdx) {
          segments[key] = {
            ...buildSegmentState(preset.segmentStatus, preset.segmentRemainingSeconds, nowMs),
            durationSeconds: segDur,
          };
        } else {
          segments[key] = { ...buildSegmentState('idle', segDur, nowMs), durationSeconds: segDur };
        }
      });

      const activeState = segments[preset.activeSegment];
      timers[exam.id] = {
        examId: exam.id,
        activeSegment: preset.activeSegment,
        segments,
        durationSeconds: activeState.durationSeconds,
        remainingSecondsAtPause: activeState.remainingSecondsAtPause,
        status: activeState.status,
        lastStartedEpochMs: activeState.lastStartedEpochMs,
        alertDismissed: false,
        updatedAtEpochMs: nowMs,
        actualDuration: exam.actualDuration,
      };
    }
  }

  return timers;
}
