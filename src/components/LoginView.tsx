import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  GraduationCap,
  Lock,
  LogIn,
  MapPin,
  Monitor,
  ShieldCheck,
  Timer,
  User,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  EXAM_TIMER_SEGMENTS,
  INSTITUTION_LOGO_PATH,
  SYSTEM_SUBTITLE,
  SYSTEM_TITLE,
} from '../data/initialData';
import {
  D4_CAMPUS_BACKGROUND_PATH,
  PROGRAM_MODULES,
  ProgramLevel,
} from '../data/programIsolation';
import { useExam } from '../context/ExamContext';
import { D3UnderDevelopmentView } from './D3UnderDevelopmentView';
import { SuperAdminPanel } from './SuperAdminPanel';
import {
  buildDynamicExamAgenda,
  computeActualExamElapsedSeconds,
  findLecturer,
  formatExamTypeLabel,
  formatIndonesianDate,
  formatTimerClock,
  normalizeExamTimerState,
  resolveExamActualDuration,
} from '../utils/pdfUtils';
import {
  buildMonitoringList,
  getExamRealtimePhase,
  sortExamsRealtime,
} from '../utils/scheduleUtils';

type LandingTab = 'login' | 'monitoring';

export function LoginView() {
  const {
    landingProgramGate,
    setLandingProgramGate,
    login,
    exams,
    lecturers,
    paniteras,
    examTimers,
  } = useExam();

  const selectedProgram = landingProgramGate;
  const [landingTab, setLandingTab] = useState<LandingTab>('login');
  const [monitoringListTab, setMonitoringListTab] = useState<
    'all' | 'examined' | 'upcoming' | 'unscheduled'
  >('all');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [preferredLecturerRole, setPreferredLecturerRole] = useState<'penguji' | 'pembimbing'>(
    'penguji'
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showSuperAdminGate, setShowSuperAdminGate] = useState(false);

  const handleSelectProgram = (level: ProgramLevel) => {
    setShowSuperAdminGate(false);
    setLandingProgramGate(level);
    setErrorMsg(null);
    if (level === 'D4') {
      setLandingTab('login');
    }
  };

  const handleBackToGateway = () => {
    setShowSuperAdminGate(false);
    setLandingProgramGate(null);
    setLandingTab('login');
    setErrorMsg(null);
  };

  // Live tick for Monitoring Penjadwalan active timers (D IV only)
  useEffect(() => {
    if (selectedProgram !== 'D4' || landingTab !== 'monitoring') return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [selectedProgram, landingTab]);

  const matchedLecturer = useMemo(() => {
    const q = username.trim().toLowerCase();
    if (!q) return undefined;
    return lecturers.find(
      (l) => l.nip.toLowerCase() === q || l.name.toLowerCase() === q
    );
  }, [username, lecturers]);

  const showRoleSelector =
    matchedLecturer !== undefined &&
    matchedLecturer.roleCapability.includes('penguji') &&
    matchedLecturer.roleCapability.includes('pembimbing');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const result = login(username, password, preferredLecturerRole);
    if (!result.ok) {
      setErrorMsg(result.error || 'Gagal masuk. Periksa kembali kredensial Anda.');
    }
  };

  const rotationTick = Math.floor(nowMs / 12000);

  const ongoingExams = useMemo(
    () =>
      sortExamsRealtime(
        exams.filter(
          (exam) => getExamRealtimePhase(exam, examTimers[exam.id], nowMs) === 'ongoing'
        ),
        examTimers,
        nowMs
      ),
    [exams, examTimers, nowMs]
  );

  const examinedExams = useMemo(
    () =>
      sortExamsRealtime(
        exams.filter(
          (exam) => getExamRealtimePhase(exam, examTimers[exam.id], nowMs) === 'completed'
        ),
        examTimers,
        nowMs
      ),
    [exams, examTimers, nowMs]
  );

  const scheduledUpcomingExams = useMemo(
    () =>
      sortExamsRealtime(
        exams.filter(
          (exam) => getExamRealtimePhase(exam, examTimers[exam.id], nowMs) === 'upcoming'
        ),
        examTimers,
        nowMs
      ),
    [exams, examTimers, nowMs]
  );

  const unscheduledExams = useMemo(
    () =>
      exams
        .filter((exam) => !exam.schedule.isScheduled)
        .sort((a, b) => a.student.name.localeCompare(b.student.name, 'id')),
    [exams]
  );

  const monitoringResult = useMemo(
    () =>
      buildMonitoringList({
        exams,
        examTimers,
        tab: monitoringListTab,
        nowMs,
        rotationTick,
      }),
    [exams, examTimers, monitoringListTab, nowMs, rotationTick]
  );

  const rightPanelItems = monitoringResult.items;

  const activeGridTotalPages = Math.max(1, Math.ceil(ongoingExams.length / 9));
  const activeGridPage = ongoingExams.length > 9 ? rotationTick % activeGridTotalPages : 0;
  const visibleOngoingExams =
    ongoingExams.length <= 9
      ? ongoingExams
      : ongoingExams.slice(activeGridPage * 9, activeGridPage * 9 + 9);

  const isMonitoring = !showSuperAdminGate && selectedProgram === 'D4' && landingTab === 'monitoring';

  return (
    <div
      className={
        isMonitoring
          ? 'relative min-h-screen lg:h-screen lg:overflow-hidden bg-[#F8FAFC] flex flex-col'
          : 'relative min-h-screen bg-[#F8FAFC] flex flex-col justify-between'
      }
    >
      {/* Latar belakang global gedung RADIOLOGI (<50% opacity) seragam untuk dasbor awal, D IV, D III, & Super Admin */}
      <div
        aria-hidden="true"
        className="no-print fixed inset-0 z-0 pointer-events-none select-none overflow-hidden"
      >
        <img
          src={D4_CAMPUS_BACKGROUND_PATH}
          alt=""
          className="w-full h-full object-cover object-center opacity-[0.26]"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-white/70 via-[#F4FAFC]/56 to-[#F0FAF5]/68" />
        <div className="absolute inset-0 nusantara-surface-subtle opacity-90" />
      </div>

      {/* Header Institusi + Panel Navigasi Atas (Tema Nusantara-Radiologi Global) */}
      <header className="relative z-10 text-white shrink-0 nusantara-header-accent border-b border-emerald-800/40">
        <div
          className={`mx-auto px-4 sm:px-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 ${
            isMonitoring ? 'max-w-[1840px] py-3 lg:py-2' : 'max-w-7xl lg:px-8 py-4 gap-4'
          }`}
        >
          <div className={`flex items-center ${isMonitoring ? 'gap-3' : 'gap-4'}`}>
            <div
              className={`rounded-xl bg-white p-1.5 flex items-center justify-center shrink-0 border border-slate-200 ${
                isMonitoring ? 'w-12 h-12 lg:w-11 lg:h-11' : 'w-14 h-14'
              }`}
            >
              <img
                src={INSTITUTION_LOGO_PATH}
                alt="Logo Kemenkes Poltekkes Semarang"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <h1
                className={`font-bold tracking-tight text-white leading-tight ${
                  isMonitoring ? 'text-lg sm:text-xl lg:text-lg' : 'text-xl sm:text-2xl'
                }`}
              >
                {SYSTEM_TITLE}
              </h1>
              <p
                className={`text-sky-200 font-medium leading-snug truncate ${
                  isMonitoring ? 'text-xs sm:text-sm lg:text-xs' : 'text-sm'
                }`}
              >
                {SYSTEM_SUBTITLE}
              </p>
              <p
                className={`text-slate-300 leading-snug truncate ${
                  isMonitoring ? 'text-[11px] hidden sm:block' : 'text-xs mt-0.5'
                }`}
              >
                Jurusan Teknik Radiodiagnostik dan Radioterapi · Poltekkes Kemenkes Semarang
              </p>
            </div>
          </div>

          <nav
            aria-label="Menu Utama E-XPOSE"
            className="flex flex-wrap items-center gap-2.5 shrink-0"
          >
            {selectedProgram === 'D4' && !showSuperAdminGate && (
              <>
                {landingTab === 'login' && (
                  <button
                    type="button"
                    onClick={handleBackToGateway}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-200 font-bold transition-colors cursor-pointer whitespace-nowrap px-4 py-2.5 min-h-[44px] text-sm sm:text-base"
                    title="Kembali ke pilihan jenjang D IV / D III"
                  >
                    <ArrowLeft className="w-4 h-4 shrink-0" />
                    <span>Pilihan Jenjang</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setLandingTab('login')}
                  className={`inline-flex items-center gap-2 rounded-lg border font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    isMonitoring
                      ? 'px-4 py-2 min-h-[40px] text-sm'
                      : 'px-5 py-2.5 min-h-[44px] text-sm sm:text-base'
                  } ${
                    landingTab === 'login'
                      ? 'bg-[#0284C7] border-sky-400 text-white shadow-xs'
                      : 'bg-slate-800/80 border-slate-700 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  <LogIn className="w-4 h-4 shrink-0" />
                  <span>Log in</span>
                </button>

                <button
                  type="button"
                  onClick={() => setLandingTab('monitoring')}
                  className={`inline-flex items-center gap-2 rounded-lg border font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    isMonitoring
                      ? 'px-4 py-2 min-h-[40px] text-sm'
                      : 'px-5 py-2.5 min-h-[44px] text-sm sm:text-base'
                  } ${
                    landingTab === 'monitoring'
                      ? 'bg-[#0284C7] border-sky-400 text-white shadow-xs'
                      : 'bg-slate-800/80 border-slate-700 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  <Monitor className="w-4 h-4 shrink-0" />
                  <span>Monitoring Penjadwalan</span>
                  {ongoingExams.length > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-xs font-mono-tabular">
                      {ongoingExams.length}
                    </span>
                  )}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setShowSuperAdminGate((prev) => !prev)}
              className={`inline-flex items-center gap-2 rounded-lg border font-bold transition-colors cursor-pointer whitespace-nowrap ${
                isMonitoring
                  ? 'px-4 py-2 min-h-[40px] text-sm'
                  : 'px-4 py-2.5 min-h-[44px] text-sm sm:text-base'
              } ${
                showSuperAdminGate
                  ? 'bg-[#0284C7] border-sky-400 text-white shadow-xs'
                  : 'bg-slate-800/90 border-slate-600 text-sky-200 hover:bg-slate-700 hover:text-white'
              }`}
              title="Buka Gerbang Login & Panel Pemantauan Super Admin E-XPOSE"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Admin</span>
            </button>
          </nav>
        </div>
        <div className="nusantara-border-ribbon w-full" aria-hidden="true" />
      </header>

      {/* Konten Utama: Gerbang Super Admin vs Pilihan Jenjang vs D III vs D IV (Log in & Monitoring) */}
      {showSuperAdminGate ? (
        <SuperAdminPanel onBack={() => setShowSuperAdminGate(false)} />
      ) : selectedProgram === null ? (
        <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-12">
          <div className="relative z-10 max-w-2xl w-full bg-white/95 backdrop-blur-[2px] border border-sky-200/80 rounded-2xl overflow-hidden shadow-sm">
            <div className="nusantara-border-ribbon w-full" aria-hidden="true" />
            <div className="p-6 sm:p-10 space-y-7">
              <div className="text-center space-y-2.5">
                <div className="inline-flex flex-col items-center gap-0.5 px-3.5 py-1.5 rounded-lg bg-sky-50 border border-sky-200 text-[#0369A1]">
                  <span className="text-xs sm:text-sm font-bold leading-snug">
                    Jurusan Teknik Radiodiagnostik dan Radioterapi
                  </span>
                  <span className="text-[11px] sm:text-xs font-semibold text-emerald-800 leading-snug">
                    Poltekkes Kemenkes Semarang
                  </span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold text-[#0F172A]">
                  Pilih Jenjang Pendidikan
                </h2>
                <p className="text-sm sm:text-base text-slate-600 max-w-lg mx-auto">
                  Silakan pilih jenjang pendidikan Anda untuk mengakses layanan pendaftaran, penjadwalan, dan evaluasi tugas akhir E-XPOSE.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
                <button
                  type="button"
                  onClick={() => handleSelectProgram('D4')}
                  className="group text-left bg-sky-50/85 hover:bg-sky-100/85 border-2 border-sky-200 hover:border-[#0284C7] rounded-xl p-5 sm:p-6 transition-all duration-150 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-200 cursor-pointer flex flex-col justify-between gap-4 min-h-[144px]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="w-11 h-11 rounded-xl bg-[#0284C7] group-hover:bg-[#0369A1] text-white flex items-center justify-center shrink-0 shadow-xs transition-colors">
                      <GraduationCap className="w-5 h-5" />
                    </div>
                    <ChevronRight className="w-5 h-5 text-[#0284C7] group-hover:text-[#0369A1] group-hover:translate-x-0.5 transition-all shrink-0 mt-1" />
                  </div>

                  <div>
                    <div className="text-xl font-bold text-[#0F172A] group-hover:text-[#0C354D]">
                      {PROGRAM_MODULES.D4.label}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-snug">
                      Program Sarjana Terapan · Teknologi Radiologi Pencitraan
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectProgram('D3')}
                  className="group text-left bg-emerald-50/85 hover:bg-emerald-100/85 border-2 border-emerald-200 hover:border-[#059669] rounded-xl p-5 sm:p-6 transition-all duration-150 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-200 cursor-pointer flex flex-col justify-between gap-4 min-h-[144px]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="w-11 h-11 rounded-xl bg-[#059669] group-hover:bg-[#047857] text-white flex items-center justify-center shrink-0 shadow-xs transition-colors">
                      <BookOpen className="w-5 h-5" />
                    </div>
                    <ChevronRight className="w-5 h-5 text-emerald-600 group-hover:text-[#047857] group-hover:translate-x-0.5 transition-all shrink-0 mt-1" />
                  </div>

                  <div>
                    <div className="text-xl font-bold text-[#0F172A] group-hover:text-emerald-950">
                      {PROGRAM_MODULES.D3.label}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-snug">
                      Program Diploma III · Kampus Semarang &amp; Purwokerto
                    </p>
                  </div>
                </button>
              </div>
            </div>
          </div>
        </main>
      ) : selectedProgram === 'D3' ? (
        <D3UnderDevelopmentView onBack={handleBackToGateway} />
      ) : landingTab === 'login' ? (
        <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
          <div className="max-w-xl w-full space-y-5">
            <div className="bg-white/95 backdrop-blur-[2px] border border-sky-200/80 rounded-2xl overflow-hidden shadow-sm">
              <div className="nusantara-border-ribbon w-full" aria-hidden="true" />
              <div className="p-6 sm:p-8 space-y-6">
              <div className="flex items-start gap-3.5 pb-4 border-b border-slate-200">
                <div className="w-11 h-11 rounded-xl bg-[#0284C7] text-white flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-xl sm:text-2xl font-bold text-[#0F172A]">
                      Masuk ke E-XPOSE
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-md bg-sky-50 border border-sky-300 text-[#0369A1] text-xs font-bold">
                      {PROGRAM_MODULES.D4.label}
                    </span>
                  </div>
                  <p className="text-base text-slate-600 mt-1">
                    Gunakan akun terdaftar (Username / NIM / NIP) dan kata sandi Anda untuk mengakses layanan ujian.
                  </p>
                </div>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="p-4 rounded-xl bg-rose-50 border-2 border-rose-300 text-rose-950 flex items-start gap-3"
                >
                  <AlertCircle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
                  <span className="text-sm sm:text-base font-bold leading-snug">
                    {errorMsg}
                  </span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <label
                    htmlFor="login-username"
                    className="block text-base font-bold text-[#0F172A] mb-1.5"
                  >
                    Username / NIM / NIP
                  </label>
                  <div className="relative">
                    <User className="w-5 h-5 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-username"
                      type="text"
                      required
                      autoComplete="username"
                      placeholder="Masukkan Username, NIM, atau NIP..."
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full min-h-[48px] pl-11 pr-4 py-2.5 bg-white border border-slate-300 rounded-lg text-base text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-base font-bold text-[#0F172A] mb-1.5"
                  >
                    Kata Sandi (Password)
                  </label>
                  <div className="relative">
                    <Lock className="w-5 h-5 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      placeholder="Masukkan kata sandi..."
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full min-h-[48px] pl-11 pr-12 py-2.5 bg-white border border-slate-300 rounded-lg text-base text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-slate-600 hover:bg-slate-100 cursor-pointer"
                      aria-label={showPassword ? 'Sembunyikan sandi' : 'Tampilkan sandi'}
                    >
                      {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>

                {showRoleSelector && (
                  <div className="bg-sky-50 border border-sky-200 rounded-xl p-4 space-y-2">
                    <div className="text-sm font-bold text-[#0F172A]">
                      Dosen Terdeteksi ({matchedLecturer.name}) — Masuk sebagai:
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setPreferredLecturerRole('penguji')}
                        className={`px-4 py-2.5 min-h-[44px] rounded-lg border text-sm font-bold cursor-pointer transition-colors ${
                          preferredLecturerRole === 'penguji'
                            ? 'bg-[#0284C7] border-[#0369A1] text-white'
                            : 'bg-white border-slate-300 text-[#0F172A] hover:bg-slate-100'
                        }`}
                      >
                        Pilih Penguji
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreferredLecturerRole('pembimbing')}
                        className={`px-4 py-2.5 min-h-[44px] rounded-lg border text-sm font-bold cursor-pointer transition-colors ${
                          preferredLecturerRole === 'pembimbing'
                            ? 'bg-[#0284C7] border-[#0369A1] text-white'
                            : 'bg-white border-slate-300 text-[#0F172A] hover:bg-slate-100'
                        }`}
                      >
                        Pilih Pembimbing
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-2.5 px-6 py-3.5 min-h-[52px] rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-lg font-bold transition-colors cursor-pointer shadow-xs"
                >
                  <LogIn className="w-5 h-5 shrink-0" />
                  <span>Masuk</span>
                </button>
              </form>
              </div>
            </div>
          </div>
        </main>
      ) : (
        <main className="relative z-10 flex-1 min-h-0 max-w-[1840px] w-full mx-auto px-4 sm:px-6 lg:px-6 py-4 lg:py-2.5 flex flex-col gap-3 lg:overflow-hidden">
          {/* Bar Ringkas Monitoring Penjadwalan (1 Baris Proporsional Layar 16:9) */}
          <section className="shrink-0 bg-white border border-slate-200 rounded-xl px-4 py-3 lg:py-2 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#0284C7] flex items-center gap-1.5">
                <Monitor className="w-3.5 h-3.5 shrink-0" />
                <span>Monitoring Penjadwalan &amp; Pelaksanaan Sidang Real-Time</span>
              </div>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 mt-0.5">
                <h2 className="text-base sm:text-lg font-bold text-[#0F172A] leading-snug">
                  Ujian Sedang Berlangsung &amp; Peserta Sudah Teruji
                </h2>
                <span className="text-xs text-slate-600 hidden xl:inline">
                  Menampilkan jadwal plotting Admin, dewan penguji, panitera, serta durasi sidang berjalan.
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 shrink-0">
              <div className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-center min-w-[84px]">
                <div className="text-[11px] font-semibold text-sky-200 leading-tight">
                  Sedang Sidang
                </div>
                <div className="font-mono-tabular text-lg font-bold text-white leading-tight">
                  {ongoingExams.length}
                </div>
              </div>
              <div className="bg-sky-50 border border-sky-300 rounded-lg px-2.5 py-1.5 text-center min-w-[84px]">
                <div className="text-[11px] font-semibold text-[#0369A1] leading-tight">
                  Terjadwal
                </div>
                <div className="font-mono-tabular text-lg font-bold text-[#0284C7] leading-tight">
                  {scheduledUpcomingExams.length}
                </div>
              </div>
              <div className="bg-emerald-50 border border-emerald-300 rounded-lg px-2.5 py-1.5 text-center min-w-[84px]">
                <div className="text-[11px] font-semibold text-emerald-800 leading-tight">
                  Sudah Teruji
                </div>
                <div className="font-mono-tabular text-lg font-bold text-emerald-900 leading-tight">
                  {examinedExams.length}
                </div>
              </div>
              <div className="bg-amber-50 border border-amber-300 rounded-lg px-2.5 py-1.5 text-center min-w-[84px]">
                <div className="text-[11px] font-semibold text-amber-800 leading-tight">
                  Belum Jadwal
                </div>
                <div className="font-mono-tabular text-lg font-bold text-amber-900 leading-tight">
                  {unscheduledExams.length}
                </div>
              </div>
            </div>
          </section>

          {/* Split Layar Lebar 16:9: Kiri (Grid 3x3 Kotak Sesi Aktif hingga 9 Sesi) | Kanan (Daftar Jadwal Gaya Kartu Undangan Penguji) */}
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 lg:overflow-hidden">
            {/* 1. Panel Kiri: Sesi Aktif yang Sedang Ujian (Grid 3 kolom x 3 baris) */}
            <section className="lg:col-span-8 flex flex-col min-h-0 bg-white border border-slate-200 rounded-xl p-3.5 lg:p-3 shadow-xs">
              <div className="shrink-0 flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-200">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#0284C7] text-white flex items-center justify-center shrink-0">
                    <Activity className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-[#0F172A] leading-tight truncate">
                      Sidang Sedang Berlangsung
                    </h3>
                    <p className="text-xs text-slate-600 truncate">
                      9 Sesi Aktif: Peserta, Dewan Penguji, Panitera, dan Durasi Berjalan
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-md bg-sky-50 border border-sky-200 text-xs font-bold text-[#0369A1] font-mono-tabular shrink-0">
                  {ongoingExams.length > 9
                    ? `${visibleOngoingExams.length}/${ongoingExams.length} Sesi (Hal. ${activeGridPage + 1}/${activeGridTotalPages})`
                    : `${ongoingExams.length} Sesi Aktif`}
                </span>
              </div>

              {ongoingExams.length === 0 ? (
                <div className="flex-1 min-h-[220px] rounded-xl bg-[#F8FAFC] border border-slate-200 p-6 flex flex-col items-center justify-center text-center gap-2">
                  <Timer className="w-8 h-8 text-slate-400" />
                  <div className="text-base font-bold text-[#0F172A]">
                    Belum Ada Sidang yang Sedang Berlangsung Saat Ini
                  </div>
                  <p className="text-sm text-slate-600 max-w-lg">
                    Kartu sidang aktif akan otomatis tampil hingga 9 ruang dalam grid 3×3 begitu jam ujian tiba, atau Panitera / Ketua Penguji memulai timer ujian atau penilaian penguji.
                  </p>
                </div>
              ) : (
                <div className="flex-1 min-h-0 lg:overflow-y-auto pr-0.5">
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2 content-start items-stretch">
                    {visibleOngoingExams.map((exam) => {
                      const rawTimer = examTimers[exam.id];
                      const normTimer = normalizeExamTimerState(exam.id, rawTimer);
                      const activeSegKey = normTimer.activeSegment;
                      const activeSegMeta =
                        EXAM_TIMER_SEGMENTS.find((s) => s.key === activeSegKey) ??
                        EXAM_TIMER_SEGMENTS[0];
                      const activeSegState = normTimer.segments[activeSegKey];
                      const actualDuration = resolveExamActualDuration(exam, normTimer);
                      const elapsedSec = computeActualExamElapsedSeconds(actualDuration, nowMs);
                      const agendaInfo = buildDynamicExamAgenda(normTimer);
                      const ketua = findLecturer(lecturers, exam.ketuaPengujiId);
                      const p1 = findLecturer(lecturers, exam.penguji1Id);
                      const p2 = findLecturer(lecturers, exam.penguji2Id);
                      const panitera = paniteras.find((p) => p.id === exam.schedule.paniteraId);
                      const isRunning = activeSegState.status === 'running';
                      const isPaused = activeSegState.status === 'paused';
                      const isFinished = activeSegState.status === 'finished';

                      return (
                        <div
                          key={exam.id}
                          className={`rounded-xl border-2 p-2.5 flex flex-col justify-between gap-1.5 min-w-0 min-h-[154px] ${
                            isFinished
                              ? 'bg-rose-50/75 border-rose-400'
                              : isRunning
                                ? 'bg-sky-50/75 border-[#0284C7]'
                                : 'bg-amber-50/65 border-amber-300'
                          }`}
                        >
                          {/* Baris Atas: Status + Nama + Jam Timer */}
                          <div className="flex items-start justify-between gap-2 min-w-0">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold border shrink-0 leading-none ${
                                    isFinished
                                      ? 'bg-rose-100 border-rose-300 text-rose-900'
                                      : isRunning
                                        ? 'bg-emerald-100 border-emerald-300 text-emerald-900'
                                        : isPaused
                                          ? 'bg-amber-100 border-amber-300 text-amber-900'
                                          : 'bg-sky-100 border-sky-300 text-[#0369A1]'
                                  }`}
                                >
                                  <span>
                                    {isFinished
                                      ? 'Waktu Habis'
                                      : isRunning
                                        ? activeSegMeta.shortLabel
                                        : isPaused
                                          ? `Jeda: ${activeSegMeta.shortLabel}`
                                          : 'Berjalan'}
                                  </span>
                                </span>
                                <span className="text-[10.5px] font-bold text-[#0284C7] truncate">
                                  {formatExamTypeLabel(exam.examType)}
                                </span>
                              </div>

                              <h4
                                className="text-[13px] font-bold text-[#0F172A] mt-0.5 leading-tight truncate"
                                title={exam.student.name}
                              >
                                {exam.student.name}
                              </h4>
                              <div
                                className="text-[11px] font-mono-tabular text-slate-700 truncate leading-tight"
                                title={`NIM ${exam.student.nim} · Kelas ${exam.student.kelas}`}
                              >
                                {exam.student.nim} · {exam.student.kelas}
                              </div>
                            </div>

                            <div
                              className="bg-[#0F172A] text-white rounded-lg px-2 py-1 text-center shrink-0 min-w-[78px]"
                              title={`Durasi Lama Sidang Berjalan · Tahap: ${activeSegMeta.label}`}
                            >
                              <div className="text-[9px] uppercase tracking-wide text-sky-200 font-bold leading-tight whitespace-nowrap">
                                {activeSegMeta.shortLabel}
                              </div>
                              <div className="font-mono-tabular text-sm font-extrabold leading-tight">
                                {formatTimerClock(elapsedSec)}
                              </div>
                            </div>
                          </div>

                          {/* Info Ruang, Jadwal & Panitera */}
                          <div className="bg-white/95 border border-slate-200 rounded-lg px-2 py-1 space-y-0.5 text-[11px] leading-tight min-w-0">
                            <div
                              className="flex items-center gap-1.5 text-slate-700 min-w-0"
                              title={`${formatIndonesianDate(exam.schedule.date)} · ${exam.schedule.time} · ${exam.schedule.room}`}
                            >
                              <MapPin className="w-3 h-3 text-[#0284C7] shrink-0" />
                              <span className="truncate">
                                <span className="font-semibold text-[#0F172A]">
                                  {exam.schedule.room}
                                </span>{' '}
                                · <span className="font-mono-tabular">{exam.schedule.time}</span>
                              </span>
                            </div>
                            <div
                              className="flex items-center gap-1.5 text-slate-700 min-w-0"
                              title={`Panitera: ${panitera?.name ?? 'Belum Di-plot'}`}
                            >
                              <UserCheck className="w-3 h-3 text-[#D97706] shrink-0" />
                              <span className="truncate">
                                <strong>Panitera:</strong> {panitera?.name ?? 'Belum Di-plot'}
                              </span>
                            </div>
                          </div>

                          {/* Tim Dewan Penguji */}
                          <div className="bg-white/95 border border-slate-200 rounded-lg px-2 py-1 space-y-0 text-[11px] leading-snug min-w-0">
                            <div className="flex items-center gap-1 text-[9.5px] font-bold text-[#0F172A] uppercase tracking-wide">
                              <Users className="w-2.5 h-2.5 text-[#0284C7] shrink-0" />
                              <span>Tim Penguji</span>
                            </div>
                            <div className="truncate" title={ketua?.name ?? 'Belum Di-plot'}>
                              <strong>Ketua:</strong> {ketua?.name ?? 'Belum Di-plot'}
                            </div>
                            <div className="truncate" title={p1?.name ?? 'Belum Di-plot'}>
                              <strong>Penguji 1:</strong> {p1?.name ?? 'Belum Di-plot'}
                            </div>
                            <div className="truncate" title={p2?.name ?? 'Belum Di-plot'}>
                              <strong>Penguji 2:</strong> {p2?.name ?? 'Belum Di-plot'}
                            </div>
                          </div>

                          {/* Footer Durasi Berjalan */}
                          <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono-tabular text-slate-700 pt-0.5 leading-none">
                            <span className="inline-flex items-center gap-1 min-w-0 truncate">
                              <span
                                className={
                                  actualDuration.status === 'completed'
                                    ? 'font-bold text-emerald-800'
                                    : actualDuration.status === 'running'
                                      ? 'font-bold text-[#0284C7]'
                                      : actualDuration.status === 'paused'
                                        ? 'font-bold text-amber-800'
                                        : 'text-slate-600'
                                }
                              >
                                Berjalan: {formatTimerClock(elapsedSec)}
                              </span>
                              {actualDuration.status === 'completed' && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-100 border border-emerald-300 text-emerald-900 text-[9px] font-sans font-bold leading-none shrink-0">
                                  Terkunci
                                </span>
                              )}
                              {actualDuration.status === 'paused' && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-900 text-[9px] font-sans font-bold leading-none shrink-0">
                                  Jeda
                                </span>
                              )}
                            </span>
                            <span className="shrink-0">Agenda: {agendaInfo.totalMinutes} mnt</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

            {/* 2. Panel Kanan: Daftar Jadwal & Peserta Teruji (Gaya Kartu Undangan Penguji Padat, Maks. 10 Baris) */}
            <section className="lg:col-span-4 flex flex-col min-h-0 bg-white border border-slate-200 rounded-xl p-3 lg:p-3 shadow-xs">
              <div className="shrink-0 space-y-1.5 pb-2 mb-2 border-b border-slate-200">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-[#0F172A] text-white flex items-center justify-center shrink-0">
                      <Calendar className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-base font-bold text-[#0F172A] leading-tight truncate">
                        Daftar Jadwal &amp; Peserta Teruji
                      </h3>
                      <p className="text-[11px] text-slate-600 truncate">
                        {monitoringResult.isRotated
                          ? `Maks. 10 item · Rotasi ${monitoringResult.rotationPage + 1}/${monitoringResult.totalRotationPages} (Prioritas Hari Berjalan)`
                          : 'Maks. 10 item · Prioritas Hari Berjalan & Urutan Jam Real-Time'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Filter Status dengan Warna Legenda Konsisten */}
                <div className="grid grid-cols-4 gap-1 bg-slate-100 p-1 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setMonitoringListTab('all')}
                    className={`px-1.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap truncate ${
                      monitoringListTab === 'all'
                        ? 'bg-white text-[#0F172A] shadow-xs'
                        : 'text-slate-600 hover:text-[#0F172A]'
                    }`}
                  >
                    Semua ({scheduledUpcomingExams.length + examinedExams.length + unscheduledExams.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setMonitoringListTab('examined')}
                    className={`px-1.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap truncate ${
                      monitoringListTab === 'examined'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-emerald-800 hover:bg-emerald-100/70'
                    }`}
                  >
                    Teruji ({examinedExams.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setMonitoringListTab('upcoming')}
                    className={`px-1.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap truncate ${
                      monitoringListTab === 'upcoming'
                        ? 'bg-[#0284C7] text-white shadow-xs'
                        : 'text-[#0369A1] hover:bg-sky-100/70'
                    }`}
                  >
                    Jadwal ({scheduledUpcomingExams.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setMonitoringListTab('unscheduled')}
                    className={`px-1.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap truncate ${
                      monitoringListTab === 'unscheduled'
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'text-amber-900 hover:bg-amber-100/70'
                    }`}
                  >
                    Belum ({unscheduledExams.length})
                  </button>
                </div>
              </div>

              {rightPanelItems.length === 0 ? (
                <div className="flex-1 min-h-[180px] rounded-xl bg-[#F8FAFC] border border-slate-200 p-5 flex items-center justify-center text-center text-sm text-slate-600">
                  Belum ada data peserta pada kategori status yang dipilih.
                </div>
              ) : (
                <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 space-y-1.5">
                  {rightPanelItems.map(({ exam, status }, idx) => {
                    const ketua = findLecturer(lecturers, exam.ketuaPengujiId);
                    const p1 = findLecturer(lecturers, exam.penguji1Id);
                    const p2 = findLecturer(lecturers, exam.penguji2Id);
                    const pem1 = findLecturer(lecturers, exam.pembimbing1Id);
                    const pem2 = findLecturer(lecturers, exam.pembimbing2Id);
                    const panitera = paniteras.find((p) => p.id === exam.schedule.paniteraId);

                    const blockTheme =
                      status === 'examined'
                        ? {
                            card: 'bg-emerald-50/90 border-emerald-300',
                            header: 'bg-emerald-100/90 border-emerald-200 text-emerald-950',
                            badge: 'bg-emerald-700 text-white',
                            label: 'Sudah Teruji',
                          }
                        : status === 'upcoming'
                          ? {
                              card: 'bg-sky-50/90 border-sky-300',
                              header: 'bg-sky-100/90 border-sky-200 text-[#0F172A]',
                              badge: 'bg-[#0284C7] text-white',
                              label: 'Terjadwal',
                            }
                          : {
                              card: 'bg-amber-50/90 border-amber-300',
                              header: 'bg-amber-100/90 border-amber-200 text-amber-950',
                              badge: 'bg-amber-600 text-white',
                              label: 'Belum Terjadwal',
                            };

                    return (
                      <article
                        key={exam.id}
                        className={`rounded-lg border overflow-hidden ${blockTheme.card}`}
                      >
                        {/* Kepala Kartu Padat */}
                        <div
                          className={`px-2.5 py-1 border-b flex items-center justify-between gap-2 ${blockTheme.header}`}
                        >
                          <div
                            className="min-w-0 flex items-center gap-1.5 text-[11px] leading-tight"
                            title={`${exam.student.name} · NIM. ${exam.student.nim} · Kelas ${exam.student.kelas} · ${formatExamTypeLabel(exam.examType)}`}
                          >
                            <span className="font-mono-tabular font-bold shrink-0">{idx + 1}.</span>
                            <span className="font-bold text-[#0F172A] truncate">
                              {exam.student.name}
                            </span>
                            <span className="font-mono-tabular text-[10px] text-slate-700 shrink-0 hidden sm:inline">
                              · {exam.student.nim} ({exam.student.kelas} ·{' '}
                              {exam.examType === 'Proposal' ? 'Proposal' : 'Hasil'})
                            </span>
                          </div>
                          <span
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 leading-none ${blockTheme.badge}`}
                          >
                            {status === 'examined' ? (
                              <CheckCircle2 className="w-2.5 h-2.5 shrink-0" />
                            ) : status === 'upcoming' ? (
                              <Calendar className="w-2.5 h-2.5 shrink-0" />
                            ) : (
                              <Clock className="w-2.5 h-2.5 shrink-0" />
                            )}
                            <span>{blockTheme.label}</span>
                          </span>
                        </div>

                        {/* Isi Kartu Padat 3 Baris (Muat hingga 10 Mahasiswa ke Bawah) */}
                        <div className="px-2.5 py-1 space-y-0.5 text-[10.5px] leading-tight text-[#0F172A]">
                          <div className="flex items-center justify-between gap-2 min-w-0">
                            <div
                              className="truncate font-semibold"
                              title={
                                exam.schedule.isScheduled
                                  ? `${formatIndonesianDate(exam.schedule.date)} · ${exam.schedule.time} · ${exam.schedule.room}`
                                  : 'Menunggu Plotting Jadwal Admin'
                              }
                            >
                              {exam.schedule.isScheduled ? (
                                <>
                                  {formatIndonesianDate(exam.schedule.date)} ·{' '}
                                  <span className="font-mono-tabular">{exam.schedule.time}</span> ·{' '}
                                  {exam.schedule.room}
                                </>
                              ) : (
                                <span className="text-amber-900">
                                  Menunggu Plotting Jadwal Admin
                                </span>
                              )}
                            </div>
                            <div
                              className="truncate shrink-0 max-w-[42%] text-slate-700"
                              title={`Panitera: ${panitera?.name ?? 'Belum Di-plot'}`}
                            >
                              <strong>Panitera:</strong> {panitera?.name ?? 'Belum Di-plot'}
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-x-2 gap-y-0 text-[10px] leading-tight text-slate-800">
                            <div className="truncate" title={ketua?.name ?? 'Belum Di-plot'}>
                              <strong>Ketua:</strong> {ketua?.name ?? 'Belum Di-plot'}
                            </div>
                            <div className="truncate" title={p1?.name ?? 'Belum Di-plot'}>
                              <strong>P1:</strong> {p1?.name ?? 'Belum Di-plot'}
                            </div>
                            <div className="truncate" title={p2?.name ?? 'Belum Di-plot'}>
                              <strong>P2:</strong> {p2?.name ?? 'Belum Di-plot'}
                            </div>
                            <div
                              className="truncate text-slate-700"
                              title={`${pem1?.name ?? 'Belum Di-plot'} / ${pem2?.name ?? 'Belum Di-plot'}`}
                            >
                              <strong>Pemb.:</strong> {pem1?.name ?? '-'} / {pem2?.name ?? '-'}
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </main>
      )}

      <footer
        className={`relative z-10 border-t border-emerald-200/70 bg-white/95 backdrop-blur-[2px] text-center text-slate-600 shrink-0 radiology-contour-footer ${
          isMonitoring ? 'text-xs' : 'text-sm'
        }`}
      >
        <div className="nusantara-border-ribbon w-full" aria-hidden="true" />
        <div className={isMonitoring ? 'py-2 lg:py-1.5 px-4' : 'py-4 px-4'}>
          <strong className="text-[#0C354D]">{SYSTEM_TITLE}</strong> · {SYSTEM_SUBTITLE} — Jurusan Teknik Radiodiagnostik dan Radioterapi, Poltekkes Kemenkes Semarang
        </div>
      </footer>
    </div>
  );
}
