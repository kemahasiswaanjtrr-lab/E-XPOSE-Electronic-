import React from 'react';
import {
  ClipboardCheck,
  GraduationCap,
  LogOut,
  ShieldCheck,
  UserCheck,
  UserCog,
  Users,
} from 'lucide-react';
import {
  INSTITUTION_LOGO_PATH,
  SPECIAL_PRODI,
  SYSTEM_ADMIN,
  SYSTEM_SUBTITLE,
  SYSTEM_TITLE,
} from '../data/initialData';
import { useExam } from '../context/ExamContext';
import { UserRole } from '../types/exam';
import { SearchableSelect } from './SearchableSelect';

const ROLES: {
  id: UserRole;
  label: string;
  shortDesc: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'admin',
    label: 'Admin',
    shortDesc: 'Akun, Jadwal & Rekap',
    icon: UserCog,
  },
  {
    id: 'panitera',
    label: 'Panitera',
    shortDesc: 'Timer, Bantu Nilai & BA',
    icon: ShieldCheck,
  },
  {
    id: 'mahasiswa',
    label: 'Mahasiswa',
    shortDesc: 'Daftar, Foto & Word',
    icon: GraduationCap,
  },
  {
    id: 'penguji',
    label: 'Penguji',
    shortDesc: 'Koreksi Word & Nilai',
    icon: ClipboardCheck,
  },
  {
    id: 'pembimbing',
    label: 'Pembimbing',
    shortDesc: 'Input Nilai Bimbingan',
    icon: Users,
  },
];

const ROLE_DISPLAY_NAME: Record<UserRole, string> = {
  admin: 'Admin',
  panitera: 'Panitera',
  mahasiswa: 'Mahasiswa',
  penguji: 'Penguji',
  pembimbing: 'Pembimbing',
};

export function RoleSwitcherBar() {
  const {
    authSession,
    logout,
    activeRole,
    setActiveRole,
    exams,
    selectedExamId,
    setSelectedExamId,
    selectedExam,
    lecturers,
    paniteras,
    activePaniteraId,
    setActivePaniteraId,
    activePanitera,
    activePengujiId,
    setActivePengujiId,
    activePembimbingId,
    setActivePembimbingId,
  } = useExam();

  const isAdmin = authSession?.isAdmin ?? false;
  const effectiveRole = isAdmin ? activeRole : (authSession?.role ?? activeRole);

  const currentLecturer =
    effectiveRole === 'penguji'
      ? lecturers.find((l) => l.id === activePengujiId)
      : effectiveRole === 'pembimbing'
        ? lecturers.find((l) => l.id === activePembimbingId)
        : undefined;

  return (
    <div className="no-print">
      {/* Institutional Top Header — Tema Nusantara-Radiologi */}
      <header className="nusantara-header-accent text-white border-b border-emerald-800/40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-center gap-4">
            {/* Logo Kemenkes Poltekkes Semarang */}
            <div className="w-14 h-14 rounded-xl bg-white p-1.5 flex items-center justify-center shrink-0 border border-slate-200 shadow-xs">
              <img
                src={INSTITUTION_LOGO_PATH}
                alt="Logo Kemenkes Poltekkes Semarang"
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white leading-tight">
                {SYSTEM_TITLE}
              </h1>
              <p className="text-sm text-sky-200 font-medium leading-snug">
                {SYSTEM_SUBTITLE}
              </p>
              <p className="text-xs text-slate-300 leading-snug mt-0.5">
                {SPECIAL_PRODI} · Jurusan Teknik Radiodiagnostik dan Radioterapi · Poltekkes Kemenkes Semarang
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Active Logged-In Identity Display */}
            <div className="bg-slate-800/90 border border-slate-700 rounded-lg px-4 py-2 text-sm">
              <div className="flex items-center gap-2 text-slate-300">
                <UserCheck className="w-4 h-4 text-[#D97706] shrink-0" />
                <span className="font-medium text-white">
                  {effectiveRole === 'admin' && SYSTEM_ADMIN.name}
                  {effectiveRole === 'panitera' && (activePanitera?.name ?? authSession?.displayName ?? 'Belum ada Panitera')}
                  {effectiveRole === 'mahasiswa' && (selectedExam?.student.name ?? authSession?.displayName ?? 'Belum ada Mahasiswa')}
                  {(effectiveRole === 'penguji' || effectiveRole === 'pembimbing') &&
                    (currentLecturer?.name ?? authSession?.displayName ?? 'Belum ada Dosen')}
                </span>
                <span className="px-2 py-0.5 rounded bg-sky-900/80 border border-sky-700 text-xs font-bold text-sky-200">
                  {ROLE_DISPLAY_NAME[effectiveRole]}
                </span>
              </div>
              <div className="font-mono-tabular text-xs text-slate-300 mt-0.5">
                {effectiveRole === 'admin' && `NIP. ${SYSTEM_ADMIN.nip} · ${SYSTEM_ADMIN.unit}`}
                {effectiveRole === 'panitera' &&
                  (activePanitera
                    ? `NIP. ${activePanitera.nip} · ${activePanitera.unit}`
                    : 'Belum ada akun panitera terdaftar')}
                {effectiveRole === 'mahasiswa' &&
                  (selectedExam
                    ? `NIM. ${selectedExam.student.nim} · Kelas ${selectedExam.student.kelas} · TA ${selectedExam.student.academicYear}`
                    : 'Belum ada akun mahasiswa terdaftar')}
                {(effectiveRole === 'penguji' || effectiveRole === 'pembimbing') &&
                  (currentLecturer
                    ? `NIP. ${currentLecturer.nip}${currentLecturer.expertise ? ` · ${currentLecturer.expertise}` : ''}`
                    : 'Belum ada akun dosen terdaftar')}
              </div>
            </div>

            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-rose-700 hover:bg-rose-800 border border-rose-600 text-sm font-bold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
        <div className="nusantara-border-ribbon w-full" aria-hidden="true" />
      </header>

      {/* Role Switcher Bar — Hanya Tampil untuk Admin (admita) */}
      {isAdmin && (
        <div className="bg-white/95 backdrop-blur-[2px] border-b border-emerald-200/80 shadow-xs">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
            <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
              <div className="flex flex-col gap-2 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#0F172A]">
                    Panel Akses Terpusat Administrator (Seluruh Peran Pengguna)
                  </span>
                  <span className="text-sm text-slate-600">
                    Pilih peran di bawah untuk mengelola dan meninjau layanan tiap pengguna
                  </span>
                </div>

                <div
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5"
                  role="tablist"
                  aria-label="Pilih Peran Pengguna"
                >
                  {ROLES.map((role) => {
                    const Icon = role.icon;
                    const isActive = activeRole === role.id;
                    return (
                      <button
                        key={role.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => setActiveRole(role.id)}
                        className={`flex items-center gap-3 px-3.5 py-3 min-h-[52px] rounded-lg border text-left transition-all cursor-pointer ${
                          isActive
                            ? 'bg-[#0284C7] border-[#0369A1] text-white shadow-sm'
                            : 'bg-[#F8FAFC] border-slate-300 text-[#0F172A] hover:bg-slate-100 hover:border-slate-400'
                        }`}
                      >
                        <Icon
                          className={`w-5 h-5 shrink-0 ${
                            isActive ? 'text-white' : 'text-[#0284C7]'
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="text-base font-bold leading-tight whitespace-nowrap truncate">
                            {role.label}
                          </div>
                          <div
                            className={`text-xs mt-0.5 leading-tight truncate ${
                              isActive ? 'text-sky-100' : 'text-slate-600'
                            }`}
                          >
                            {role.shortDesc}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Active Account Selector for Admin Inspection */}
              <div className="xl:w-80 shrink-0 bg-[#F8FAFC] border border-slate-300 rounded-lg p-3">
                {activeRole === 'admin' && (
                  <div>
                    <div className="text-sm font-bold text-[#0F172A] mb-1">
                      Mode Administrator Sistem:
                    </div>
                    <div className="text-xs text-slate-700 leading-snug">
                      Kelola akun <strong>{exams.length} Mahasiswa</strong>,{' '}
                      <strong>{lecturers.length} Dosen</strong>, dan{' '}
                      <strong>{paniteras.length} Panitera</strong>.
                    </div>
                  </div>
                )}

                {activeRole === 'panitera' && (
                  <div>
                    <label
                      htmlFor="active-panitera-select"
                      className="block text-sm font-bold text-[#0F172A] mb-1"
                    >
                      Akun Panitera Aktif (NIP):
                    </label>
                    {paniteras.length === 0 ? (
                      <div className="text-xs text-slate-600 py-2">
                        Belum ada akun panitera. Tambahkan melalui panel Admin.
                      </div>
                    ) : (
                      <SearchableSelect
                        id="active-panitera-select"
                        compact
                        allowClear={false}
                        showSelectedSublabel={false}
                        value={activePaniteraId}
                        onChange={setActivePaniteraId}
                        options={paniteras.map((pan) => ({
                          value: pan.id,
                          label: pan.name,
                          sublabel: `NIP. ${pan.nip} · ${pan.unit}`,
                          keywords: `${pan.nip} ${pan.unit}`,
                        }))}
                      />
                    )}
                  </div>
                )}

                {activeRole === 'mahasiswa' && (
                  <div>
                    <label
                      htmlFor="active-student-select"
                      className="block text-sm font-bold text-[#0F172A] mb-1"
                    >
                      Akun Mahasiswa Aktif (NIM):
                    </label>
                    {exams.length === 0 ? (
                      <div className="text-xs text-slate-600 py-2">
                        Belum ada akun mahasiswa. Tambahkan melalui panel Admin.
                      </div>
                    ) : (
                      <SearchableSelect
                        id="active-student-select"
                        compact
                        allowClear={false}
                        showSelectedSublabel={false}
                        value={selectedExamId}
                        onChange={setSelectedExamId}
                        options={exams.map((ex) => ({
                          value: ex.id,
                          label: `${ex.student.nim} — ${ex.student.name}`,
                          sublabel: `Kelas ${ex.student.kelas} · ${ex.student.prodi}`,
                          keywords: `${ex.student.nim} ${ex.student.name} ${ex.student.kelas}`,
                        }))}
                      />
                    )}
                  </div>
                )}

                {activeRole === 'penguji' && (
                  <div>
                    <label
                      htmlFor="active-penguji-select"
                      className="block text-sm font-bold text-[#0F172A] mb-1"
                    >
                      Akun Dosen Penguji Aktif (NIP):
                    </label>
                    {lecturers.length === 0 ? (
                      <div className="text-xs text-slate-600 py-2">
                        Belum ada akun dosen. Tambahkan melalui panel Admin.
                      </div>
                    ) : (
                      <SearchableSelect
                        id="active-penguji-select"
                        compact
                        allowClear={false}
                        showSelectedSublabel={false}
                        value={activePengujiId}
                        onChange={setActivePengujiId}
                        options={lecturers.map((lec) => ({
                          value: lec.id,
                          label: lec.name,
                          sublabel: `NIP. ${lec.nip}${lec.expertise ? ` · ${lec.expertise}` : ''}`,
                          keywords: `${lec.nip} ${lec.expertise}`,
                        }))}
                      />
                    )}
                  </div>
                )}

                {activeRole === 'pembimbing' && (
                  <div>
                    <label
                      htmlFor="active-pembimbing-select"
                      className="block text-sm font-bold text-[#0F172A] mb-1"
                    >
                      Akun Dosen Pembimbing Aktif (NIP):
                    </label>
                    {lecturers.length === 0 ? (
                      <div className="text-xs text-slate-600 py-2">
                        Belum ada akun dosen. Tambahkan melalui panel Admin.
                      </div>
                    ) : (
                      <SearchableSelect
                        id="active-pembimbing-select"
                        compact
                        allowClear={false}
                        showSelectedSublabel={false}
                        value={activePembimbingId}
                        onChange={setActivePembimbingId}
                        options={lecturers.map((lec) => ({
                          value: lec.id,
                          label: lec.name,
                          sublabel: `NIP. ${lec.nip}${lec.expertise ? ` · ${lec.expertise}` : ''}`,
                          keywords: `${lec.nip} ${lec.expertise}`,
                        }))}
                      />
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
