import {
  ExamRecord,
  ExamTimerSegmentKey,
  ExaminerSlotEvaluation,
  GuidanceCriteria,
  KaprodiConfig,
  Lecturer,
  PaniteraOfficer,
  SkripsiRubric,
} from '../types/exam';

export const INSTITUTION_LOGO_PATH = '/assets/aistudio/1_c0dece82.png';

export const SYSTEM_TITLE = 'E-XPOSE';
export const SYSTEM_SUBTITLE =
  'Electronic Exam, Proposal, Scheduling, and Evaluation';

export const SPECIAL_PRODI =
  'Program Studi Teknologi Radiologi Pencitraan Program Sarjana Terapan';
export const OFFICIAL_JURUSAN = 'Teknik Radiodiagnostik dan Radioterapi';
export const DEFAULT_ACADEMIC_YEAR = '2026/2027';

export const DEFAULT_EXAM_DURATION_SECONDS = 65 * 60; // 65 menit (total agenda sidang)
export const DEFAULT_SEGMENT_DURATION_SECONDS = 15 * 60; // 15 menit per sesi

export const EXAM_TIMER_SEGMENTS: {
  key: ExamTimerSegmentKey;
  label: string;
  shortLabel: string;
  defaultMinutes: number;
}[] = [
  { key: 'presentasi', label: 'Presentasi', shortLabel: 'Presentasi', defaultMinutes: 15 },
  { key: 'ketuaPenguji', label: 'Ketua Penguji', shortLabel: 'Ketua', defaultMinutes: 15 },
  { key: 'penguji1', label: 'Penguji 1', shortLabel: 'Penguji 1', defaultMinutes: 15 },
  { key: 'penguji2', label: 'Penguji 2', shortLabel: 'Penguji 2', defaultMinutes: 15 },
  {
    key: 'diskusiKeputusan',
    label: 'Diskusi & Keputusan',
    shortLabel: 'Rapat / Keputusan',
    defaultMinutes: 5,
  },
];

export const DEFAULT_KAPRODI_CONFIG: KaprodiConfig = {
  name: '',
  nip: '',
  lecturerId: '',
};

// Agenda Rapat Dewan Penguji (Total 65 menit) sesuai Pedoman Penulisan Skripsi TA 2026/2027
export const EXAM_AGENDA_SKRIPSI = [
  { no: 1, kegiatan: 'Pembukaan oleh Ketua Penguji', durasi: '2,5 menit', menit: 2.5 },
  { no: 2, kegiatan: 'Presentasi oleh Mahasiswa', durasi: '15 menit', menit: 15 },
  {
    no: 3,
    kegiatan: 'Tanya jawab (15 menit per penguji × 3 penguji)',
    durasi: '45 menit',
    menit: 45,
  },
  { no: 4, kegiatan: 'Berita acara dan penutup', durasi: '2,5 menit', menit: 2.5 },
] as const;

// Keterangan Konversi Nilai — Kelas Reguler
export const GRADE_CONVERSION_REGULER = [
  { range: '≥ 85', lambang: 'A', angkaMutu: '4,00', numericPoint: 4.0, predicate: 'Sangat Baik' },
  { range: '76 – 84', lambang: 'AB', angkaMutu: '3,50', numericPoint: 3.5, predicate: 'Baik Sekali' },
  { range: '69 – 75', lambang: 'B', angkaMutu: '3,00', numericPoint: 3.0, predicate: 'Baik' },
  { range: '65 – 68', lambang: 'BC', angkaMutu: '2,50', numericPoint: 2.5, predicate: 'Cukup Baik' },
  { range: '56 – 64', lambang: 'C', angkaMutu: '2,00', numericPoint: 2.0, predicate: 'Cukup' },
  { range: '41 – 55', lambang: 'D', angkaMutu: '1,00', numericPoint: 1.0, predicate: 'Kurang' },
  { range: '0 – 40', lambang: 'E', angkaMutu: '0,00', numericPoint: 0.0, predicate: 'Sangat Kurang' },
] as const;

// Keterangan Konversi Nilai — Kelas RPL
export const GRADE_CONVERSION_RPL = [
  { range: '85 – 100', lambang: 'A', angkaMutu: '4,00', numericPoint: 4.0, predicate: 'Sangat Baik' },
  { range: '80 – 84', lambang: 'A-', angkaMutu: '3,7', numericPoint: 3.7, predicate: 'Baik Sekali' },
  { range: '75 – 79', lambang: 'B+', angkaMutu: '3,3', numericPoint: 3.3, predicate: 'Baik Plus' },
  { range: '70 – 74', lambang: 'B', angkaMutu: '3', numericPoint: 3.0, predicate: 'Baik' },
  { range: '65 – 69', lambang: 'B-', angkaMutu: '2,7', numericPoint: 2.7, predicate: 'Cukup Baik' },
  { range: '60 – 64', lambang: 'C+', angkaMutu: '2,3', numericPoint: 2.3, predicate: 'Cukup Plus' },
  { range: '55 – 59', lambang: 'C', angkaMutu: '2', numericPoint: 2.0, predicate: 'Cukup' },
  { range: '40 – 54', lambang: 'D', angkaMutu: '1', numericPoint: 1.0, predicate: 'Kurang' },
  { range: '< 40', lambang: 'E', angkaMutu: '0', numericPoint: 0.0, predicate: 'Sangat Kurang' },
] as const;

export const SKRIPSI_RUBRIC_LABELS = {
  tataPenulisan: [
    'Sistematika penulisan sesuai buku pedoman',
    'Kesinambungan antar alinea',
    'Ada tidaknya pengulangan kata/kalimat yang tidak perlu',
    'Penggunaan bahasa Indonesia yang benar (EYD)',
    'Cara penulisan rujukan / daftar pustaka',
  ],
  bagianAwal: [
    'Kejelasan latar belakang dan perumusan masalah penelitian',
    'Ketepatan tujuan dan manfaat penelitian',
    'Kemutakhiran serta relevansi tinjauan pustaka',
    'Kejelasan kerangka teori, kerangka konsep, dan hipotesis/pertanyaan penelitian',
  ],
  metodologi: [
    'Ketepatan jenis dan rancangan/desain penelitian',
    'Kejelasan populasi, sampel/subjek, variabel, dan definisi operasional',
    'Ketepatan instrumen, teknik pengumpulan data, pengolahan, dan analisis data',
  ],
  hasilBahasan: [
    'Kelengkapan dan kejelasan penyajian hasil penelitian (tabel, citra, dan narasi)',
    'Kedalaman analisis hasil penelitian dan pengolahan data',
    'Ketajaman pembahasan dalam mengaitkan hasil dengan teori serta pustaka mutakhir',
  ],
  simpulanSaran: [
    'Ketepatan simpulan dalam menjawab tujuan penelitian secara ringkas dan jelas',
    'Kelayakan dan keterterapan saran bagi pelayanan radiologi, institusi, dan peneliti selanjutnya',
  ],
  presentasi: [
    'Ketepatan waktu penyajian',
    'Kejelasan mengemukakan intisari penelitian',
    'Kelancaran orasi',
    'Ketepatan dalam menjawab pertanyaan',
    'Kemampuan mengemukakan argumentasi',
    'Kelengkapan data pendukung penelitian',
    'Penampilan dan sikap',
  ],
} as const;

export const GUIDANCE_RUBRIC_ITEMS: {
  key: keyof GuidanceCriteria;
  code: string;
  section: 'Proses Bimbingan' | 'Sikap';
  label: string;
  weightPercent: number;
  weight: number;
}[] = [
  {
    key: 'konsultasi',
    code: 'a.',
    section: 'Proses Bimbingan',
    label: 'Konsultasi dengan pembimbing (keteraturan dan minat, dll)',
    weightPercent: 10,
    weight: 0.1,
  },
  {
    key: 'responSaran',
    code: 'b.',
    section: 'Proses Bimbingan',
    label: 'Respon terhadap saran pembimbing (kepatuhan, defensitas)',
    weightPercent: 30,
    weight: 0.3,
  },
  {
    key: 'kesiapanMateri',
    code: 'c.',
    section: 'Proses Bimbingan',
    label: 'Kesiapan Konsultasi Materi',
    weightPercent: 10,
    weight: 0.1,
  },
  {
    key: 'kemampuanDiskusi',
    code: 'd.',
    section: 'Proses Bimbingan',
    label: 'Kemampuan berdiskusi tentang masalah penelitian (alasan tepat)',
    weightPercent: 30,
    weight: 0.3,
  },
  {
    key: 'sikap',
    code: '',
    section: 'Sikap',
    label: 'Sikap mahasiswa dalam proses bimbingan',
    weightPercent: 20,
    weight: 0.2,
  },
];

export function createDefaultSkripsiRubric(seedScore = 85): SkripsiRubric {
  const s = Math.max(0, Math.min(100, Math.round(seedScore)));
  return {
    tataPenulisan: [s, s, s, s, s],
    isiKaryaTulis: {
      bagianAwal: [s, s, s, s],
      metodologi: [s, s, s],
      hasilBahasan: [s, s, s],
      simpulanSaran: [s, s],
    },
    presentasi: [s, s, s, s, s, s, s],
  };
}

export function createDefaultGuidanceCriteria(seedScore = 85): GuidanceCriteria {
  const s = Math.max(0, Math.min(100, Math.round(seedScore)));
  return {
    konsultasi: s,
    responSaran: s,
    kesiapanMateri: s,
    kemampuanDiskusi: s,
    sikap: s,
  };
}

export const SYSTEM_ADMIN = {
  id: 'sys-admin-1',
  name: 'Administrator E-XPOSE',
  nip: '197001011995031001',
  unit: 'Pengelola Akun & Data Master JTRR',
};

export const INITIAL_PANITERAS: PaniteraOfficer[] = [
  {
    id: 'pan-1',
    name: 'Dra. Sri Wahyuni, M.Kes',
    nip: '197205181998032002',
    unit: 'Panitera Akademik JTRR · Teknologi Radiologi Pencitraan',
    isActive: true,
  },
  {
    id: 'pan-2',
    name: 'Bambang Sutrisno, S.ST., M.Kes',
    nip: '197804112002121003',
    unit: 'Panitera Akademik JTRR · Teknologi Radiologi Pencitraan',
    isActive: true,
  },
  {
    id: 'pan-3',
    name: 'Ratna Dwi Lestari, S.ST., M.Tr.ID',
    nip: '198407232009122004',
    unit: 'Panitera Akademik JTRR · Koordinator Sidang Proposal',
    isActive: true,
  },
  {
    id: 'pan-4',
    name: 'Eko Prasetyo, S.KM., M.Kes',
    nip: '198111092006041005',
    unit: 'Panitera Akademik JTRR · Koordinator Sidang Hasil',
    isActive: true,
  },
  {
    id: 'pan-5',
    name: 'Fitri Handayani, S.ST., M.Kes',
    nip: '198703152011012006',
    unit: 'Panitera Akademik JTRR · Administrasi Berita Acara',
    isActive: true,
  },
];

export const ADMIN_OFFICER = INITIAL_PANITERAS[0];

export const LECTURERS: Lecturer[] = [
  {
    id: 'lec-1',
    name: 'Dr. Bagus Dwi Tamtomo, M.Tr.Kes',
    nip: '197604122001121001',
    expertise: 'Radiodiagnostik & Kualitas Citra Digital',
    roleCapability: ['penguji', 'pembimbing'],
    isActive: true,
  },
  {
    id: 'lec-2',
    name: 'Dr. Siti Maimunah, S.Si., M.Sc',
    nip: '197908212005012003',
    expertise: 'Fisika Radiasi & Proteksi Dosis',
    roleCapability: ['penguji', 'pembimbing'],
    isActive: true,
  },
  {
    id: 'lec-3',
    name: 'Arif Rahman Hakim, S.ST., M.Kes',
    nip: '198311052008121002',
    expertise: 'CT-Scan & MRI Lanjut',
    roleCapability: ['penguji', 'pembimbing'],
    isActive: true,
  },
  {
    id: 'lec-4',
    name: 'Endang Kusumawati, S.ST., M.Tr.ID',
    nip: '198103192006042001',
    expertise: 'Teknik Radiografi Konvensional & Pediatrik',
    roleCapability: ['penguji', 'pembimbing'],
    isActive: true,
  },
  {
    id: 'lec-5',
    name: 'Hendra Wijaya, S.KM., M.Kes',
    nip: '197409141999031004',
    expertise: 'Radioterapi & Dosimetri Klinis',
    roleCapability: ['penguji', 'pembimbing'],
    isActive: true,
  },
  {
    id: 'lec-6',
    name: 'Rina Puspitasari, S.ST., M.Kes',
    nip: '198602272010122005',
    expertise: 'Manajemen Pelayanan Radiologi',
    roleCapability: ['penguji', 'pembimbing'],
    isActive: true,
  },
  {
    id: 'lec-7',
    name: 'Dr. Wahyu Nugroho, S.ST., M.Tr.ID',
    nip: '197712082003121002',
    expertise: 'Ultrasonografi & Kedokteran Nuklir',
    roleCapability: ['penguji', 'pembimbing'],
    isActive: true,
  },
  {
    id: 'lec-8',
    name: 'Lestari Wulandari, S.Si., M.Kes',
    nip: '198506142009122003',
    expertise: 'Jaminan Mutu & Uji Kesesuaian Pesawat Sinar-X',
    roleCapability: ['penguji', 'pembimbing'],
    isActive: true,
  },
  {
    id: 'lec-9',
    name: 'Teguh Santoso, S.ST., M.Sc',
    nip: '198209302008011006',
    expertise: 'Informatika Citra Medis & PACS',
    roleCapability: ['penguji', 'pembimbing'],
    isActive: true,
  },
];

export function createStampSignatureDataUrl(name: string, nip: string): string {
  const safeName = name.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const initials = name
    .split(' ')
    .filter((w) => w.length > 0 && !w.includes('.') && !w.includes(','))
    .slice(0, 2)
    .map((w) => w[0])
    .join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="120" viewBox="0 0 360 120">
    <rect x="2" y="2" width="356" height="116" rx="6" fill="#F8FAFC" stroke="#0284C7" stroke-width="1.5" stroke-dasharray="4 3"/>
    <circle cx="48" cy="60" r="26" fill="#0F172A"/>
    <text x="48" y="67" font-family="sans-serif" font-size="18" font-weight="700" fill="#FFFFFF" text-anchor="middle">${initials || 'TTD'}</text>
    <path d="M96 58 C 115 24, 140 82, 162 48 C 180 22, 200 72, 224 44 C 242 28, 268 62, 295 45" fill="none" stroke="#0F172A" stroke-width="2.8" stroke-linecap="round"/>
    <text x="96" y="88" font-family="sans-serif" font-size="12" font-weight="700" fill="#0F172A">${safeName}</text>
    <text x="96" y="105" font-family="monospace" font-size="11" fill="#475569">NIP. ${nip} · Stempel Digital Terverifikasi</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function createEmptyExaminerSlot(): ExaminerSlotEvaluation {
  return {
    proposal: {
      revisionNotes: '',
      revisionPages: '',
      status: '',
      revisionDays: 14,
      signed: false,
      signatureMode: null,
      signatureDataUrl: null,
      submitted: false,
      submittedAt: null,
    },
    skripsi: {
      revisionNotes: '',
      revisionPages: '',
      examScore: null,
      criteria: {
        presentasi: 85,
        penguasaanMateri: 85,
        argumentasi: 85,
        tataTulis: 85,
      },
      rubric: createDefaultSkripsiRubric(85),
      status: '',
      revisionDays: 14,
      signed: false,
      signatureMode: null,
      signatureDataUrl: null,
      submitted: false,
      submittedAt: null,
    },
    correctionFile: {
      uploaded: false,
      fileName: '',
      fileSize: '',
      uploadedAt: '',
    },
  };
}

export const INITIAL_EXAMS: ExamRecord[] = [
  {
    id: 'exam-ahmad',
    isRegistered: true,
    registeredAt: '14 Des 2026, 09:30 WIB',
    student: {
      id: 'mhs-1',
      name: 'Ahmad Fauzi',
      nim: 'P1337430222045',
      prodi: SPECIAL_PRODI,
      kelas: 'Reguler',
      semester: 'Semester VIII',
      academicYear: DEFAULT_ACADEMIC_YEAR,
      photoUrl: '/src/assets/images/student_photo_ahmad_1797333675399.jpg',
      photoVerified: true,
      photoFileName: 'pasfoto_ahmad_fauzi.jpg',
      photoFileSize: '185 KB',
      thesisTitle:
        'Analisis Kualitas Citra Radiografi Thorax pada Variasi Faktor Eksposi kVp',
    },
    examType: 'Skripsi',
    schedule: {
      isScheduled: false,
      date: '2026-12-18',
      time: '09:00 - 11:00 WIB',
      room: 'R-Lab 1 / Ruang Sidang JTRR',
      zoomLink: 'https://zoom.us/j/94820173842',
      invitationNumber: 'PP.04.03/JTRR/0142/2026',
      beritaAcaraNumber: '',
      invitationIssued: false,
    },
    pembimbing1Id: '',
    pembimbing2Id: '',
    ketuaPengujiId: '',
    penguji1Id: '',
    penguji2Id: '',
    manuscript: {
      uploaded: false,
      fileName: '',
      fileSize: '',
      uploadedAt: '',
      abstractText:
        'Penelitian ini menganalisis kualitas citra radiografi thorax proyeksi PA pada variasi tegangan tabung (kVp) dari 65 kVp hingga 90 kVp dengan mempertahankan nilai mAs optimal. Evaluasi dilakukan menggunakan pengukuran Signal-to-Noise Ratio (SNR), Contrast-to-Noise Ratio (CNR), serta penilaian visual oleh dokter spesialis radiologi pada phantom thorax.',
    },
    guidanceScores: {
      pembimbing1: {
        submitted: false,
        score: null,
        criteria: createDefaultGuidanceCriteria(85),
        notes: '',
        signed: false,
        signatureMode: null,
        signatureDataUrl: null,
        submittedAt: null,
      },
      pembimbing2: {
        submitted: false,
        score: null,
        criteria: createDefaultGuidanceCriteria(86),
        notes: '',
        signed: false,
        signatureMode: null,
        signatureDataUrl: null,
        submittedAt: null,
      },
    },
    examinerEvaluations: {
      ketuaPenguji: createEmptyExaminerSlot(),
      penguji1: createEmptyExaminerSlot(),
      penguji2: createEmptyExaminerSlot(),
    },
  },
  {
    id: 'exam-siti',
    isRegistered: true,
    registeredAt: '13 Des 2026, 11:00 WIB',
    student: {
      id: 'mhs-2',
      name: 'Siti Nurhaliza',
      nim: 'P1337430222018',
      prodi: SPECIAL_PRODI,
      kelas: 'RPL',
      semester: 'Semester VIII',
      academicYear: DEFAULT_ACADEMIC_YEAR,
      photoUrl: '/src/assets/images/student_photo_siti_1797333674565.jpg',
      photoVerified: true,
      photoFileName: 'pasfoto_siti_nurhaliza.jpg',
      photoFileSize: '192 KB',
      thesisTitle:
        'Optimasi Dosis Radiasi CT-Scan Kepala Pediatrik Menggunakan Protokol Low-Dose',
    },
    examType: 'Skripsi',
    schedule: {
      isScheduled: true,
      date: '2026-12-17',
      time: '13:00 - 15:00 WIB',
      room: 'Ruang Sidang Utama Lt. 2 JTRR',
      zoomLink: 'https://zoom.us/j/98123450912',
      invitationNumber: 'PP.04.03/JTRR/0139/2026',
      beritaAcaraNumber: '',
      invitationIssued: true,
      paniteraId: 'pan-1',
    },
    pembimbing1Id: 'lec-2',
    pembimbing2Id: 'lec-3',
    ketuaPengujiId: 'lec-1',
    penguji1Id: 'lec-4',
    penguji2Id: 'lec-5',
    manuscript: {
      uploaded: true,
      fileName: 'Skripsi_Siti_Nurhaliza_P1337430222018.docx',
      fileSize: '2.4 MB',
      uploadedAt: '15 Des 2026, 10:15 WIB',
      abstractText:
        'Kajian eksperimental menggunakan phantom kepala pediatrik menunjukkan bahwa penurunan parameter arus tabung (mAs) sebesar 25% dengan rekonstruksi iteratif mampu menurunkan nilai CTDIvol secara bermakna tanpa mengurangi ketajaman diferensiasi substansia alba dan grisea.',
    },
    guidanceScores: {
      pembimbing1: {
        submitted: true,
        score: 89,
        criteria: {
          konsultasi: 90,
          responSaran: 89,
          kesiapanMateri: 88,
          kemampuanDiskusi: 90,
          sikap: 88,
        },
        notes:
          'Sangat tekun dalam pengambilan data di instalasi radiologi dan konsisten dalam revisi.',
        signed: true,
        signatureMode: 'stamp',
        signatureDataUrl: createStampSignatureDataUrl(
          'Dr. Siti Maimunah, S.Si., M.Sc',
          '197908212005012003'
        ),
        submittedAt: '15 Des 2026, 14:20 WIB',
      },
      pembimbing2: {
        submitted: true,
        score: 87,
        criteria: {
          konsultasi: 88,
          responSaran: 87,
          kesiapanMateri: 86,
          kemampuanDiskusi: 87,
          sikap: 87,
        },
        notes:
          'Analisis statistik CTDIvol dan DLP tersaji sistematis sesuai pedoman penulisan skripsi JTRR.',
        signed: true,
        signatureMode: 'stamp',
        signatureDataUrl: createStampSignatureDataUrl(
          'Arif Rahman Hakim, S.ST., M.Kes',
          '198311052008121002'
        ),
        submittedAt: '15 Des 2026, 15:05 WIB',
      },
    },
    examinerEvaluations: {
      ketuaPenguji: {
        proposal: createEmptyExaminerSlot().proposal,
        skripsi: {
          revisionNotes:
            '1. Lengkapi tabel perbandingan nilai CTDIvol standar BAPETEN pada Bab IV.',
          revisionPages: 'Hal. 42–46',
          examScore: 87,
          criteria: {
            presentasi: 88,
            penguasaanMateri: 87,
            argumentasi: 87,
            tataTulis: 86,
          },
          rubric: createDefaultSkripsiRubric(87),
          status: 'Lulus Dengan Revisi',
          revisionDays: 14,
          signed: true,
          signatureMode: 'stamp',
          signatureDataUrl: createStampSignatureDataUrl(
            'Dr. Bagus Dwi Tamtomo, M.Tr.Kes',
            '197604122001121001'
          ),
          submitted: true,
          submittedAt: '16 Des 2026, 11:10 WIB',
        },
        correctionFile: {
          uploaded: true,
          fileName: 'Koreksi_KetuaPenguji_Siti_Nurhaliza.docx',
          fileSize: '2.5 MB',
          uploadedAt: '16 Des 2026, 11:12 WIB',
          notes: 'Sudah diberi komentar track-changes pada Bab IV.',
        },
      },
      penguji1: {
        proposal: createEmptyExaminerSlot().proposal,
        skripsi: {
          revisionNotes:
            '2. Perjelas keterangan akurasi kalibrasi phantom pediatrik pada metode penelitian.',
          revisionPages: 'Hal. 28–31',
          examScore: 86,
          criteria: {
            presentasi: 87,
            penguasaanMateri: 86,
            argumentasi: 85,
            tataTulis: 86,
          },
          rubric: createDefaultSkripsiRubric(86),
          status: 'Lulus Dengan Revisi',
          revisionDays: 14,
          signed: true,
          signatureMode: 'stamp',
          signatureDataUrl: createStampSignatureDataUrl(
            'Endang Kusumawati, S.ST., M.Tr.ID',
            '198103192006042001'
          ),
          submitted: true,
          submittedAt: '16 Des 2026, 11:18 WIB',
        },
        correctionFile: {
          uploaded: true,
          fileName: 'Koreksi_Penguji1_Siti_Nurhaliza.docx',
          fileSize: '2.4 MB',
          uploadedAt: '16 Des 2026, 11:20 WIB',
          notes: 'Catatan metode kalibrasi disisipkan pada Bab III.',
        },
      },
      penguji2: {
        proposal: createEmptyExaminerSlot().proposal,
        skripsi: {
          revisionNotes:
            '3. Rapikan sitasi pustaka tahun terbaru pada Bab II dan kesimpulan.',
          revisionPages: 'Hal. 15, 54',
          examScore: 85,
          criteria: {
            presentasi: 86,
            penguasaanMateri: 85,
            argumentasi: 84,
            tataTulis: 85,
          },
          rubric: createDefaultSkripsiRubric(85),
          status: 'Lulus Dengan Revisi',
          revisionDays: 14,
          signed: true,
          signatureMode: 'stamp',
          signatureDataUrl: createStampSignatureDataUrl(
            'Hendra Wijaya, S.KM., M.Kes',
            '197409141999031004'
          ),
          submitted: true,
          submittedAt: '16 Des 2026, 11:25 WIB',
        },
        correctionFile: {
          uploaded: true,
          fileName: 'Koreksi_Penguji2_Siti_Nurhaliza.docx',
          fileSize: '2.4 MB',
          uploadedAt: '16 Des 2026, 11:27 WIB',
          notes: 'Format daftar pustaka telah ditandai.',
        },
      },
    },
  },
  {
    id: 'exam-bagas',
    isRegistered: true,
    registeredAt: '15 Des 2026, 08:45 WIB',
    student: {
      id: 'mhs-3',
      name: 'Bagas Pratama',
      nim: 'P1337430222062',
      prodi: SPECIAL_PRODI,
      kelas: 'Reguler',
      semester: 'Semester VII',
      academicYear: DEFAULT_ACADEMIC_YEAR,
      photoUrl: '/src/assets/images/student_photo_bagas_1797333677350.jpg',
      photoVerified: true,
      photoFileName: 'pasfoto_bagas_pratama.jpg',
      photoFileSize: '176 KB',
      thesisTitle:
        'Evaluasi Ketepatan Lapangan Radiasi Penyinaran Kanker Nasofaring dengan Teknik IMRT',
    },
    examType: 'Proposal',
    schedule: {
      isScheduled: false,
      date: '2026-12-21',
      time: '10:00 - 11:30 WIB',
      room: 'R-Lab 2 / Ruang Seminar Radioterapi',
      zoomLink: '',
      invitationNumber: 'PP.04.03/JTRR/0148/2026',
      beritaAcaraNumber: '',
      invitationIssued: false,
    },
    pembimbing1Id: '',
    pembimbing2Id: '',
    ketuaPengujiId: '',
    penguji1Id: '',
    penguji2Id: '',
    manuscript: {
      uploaded: false,
      fileName: '',
      fileSize: '',
      uploadedAt: '',
      abstractText:
        'Proposal penelitian ini merancang evaluasi pergeseran lapangan radiasi (setup error) pada pasien kanker nasofaring menggunakan Electronic Portal Imaging Device (EPID) pada teknik Intensity Modulated Radiation Therapy (IMRT).',
    },
    guidanceScores: {
      pembimbing1: {
        submitted: false,
        score: null,
        criteria: createDefaultGuidanceCriteria(84),
        notes: '',
        signed: false,
        signatureMode: null,
        signatureDataUrl: null,
        submittedAt: null,
      },
      pembimbing2: {
        submitted: false,
        score: null,
        criteria: createDefaultGuidanceCriteria(85),
        notes: '',
        signed: false,
        signatureMode: null,
        signatureDataUrl: null,
        submittedAt: null,
      },
    },
    examinerEvaluations: {
      ketuaPenguji: createEmptyExaminerSlot(),
      penguji1: createEmptyExaminerSlot(),
      penguji2: createEmptyExaminerSlot(),
    },
  },
];
