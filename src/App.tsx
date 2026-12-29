import { ExamProvider, useExam } from './context/ExamContext';
import { DocumentPreviewModal } from './components/DocumentPreviewModal';
import { ExamStepper } from './components/ExamStepper';
import { LoginView } from './components/LoginView';
import { RoleSwitcherBar } from './components/RoleSwitcherBar';
import { SidangTabBar } from './components/SidangTabBar';
import { ToastContainer } from './components/ToastContainer';
import { AdminManageView } from './components/views/AdminManageView';
import { MahasiswaView } from './components/views/MahasiswaView';
import { PaniteraView } from './components/views/PaniteraView';
import { PembimbingView } from './components/views/PembimbingView';
import { PengujiView } from './components/views/PengujiView';
import { SPECIAL_PRODI, SYSTEM_SUBTITLE, SYSTEM_TITLE } from './data/initialData';
import { D4_CAMPUS_BACKGROUND_PATH } from './data/programIsolation';

function EmptyRoleNotice({
  title,
  description,
  isAdmin,
  onBackToAdmin,
}: {
  title: string;
  description: string;
  isAdmin: boolean;
  onBackToAdmin: () => void;
}) {
  return (
    <section className="bg-white/95 backdrop-blur-[2px] border border-slate-200 rounded-2xl p-8 sm:p-10 text-center space-y-4 shadow-xs">
      <h2 className="text-xl sm:text-2xl font-bold text-[#0F172A]">{title}</h2>
      <p className="text-sm sm:text-base text-slate-600 max-w-xl mx-auto leading-relaxed">
        {description}
      </p>
      {isAdmin && (
        <div className="pt-2">
          <button
            type="button"
            onClick={onBackToAdmin}
            className="inline-flex items-center justify-center px-5 py-2.5 min-h-[44px] rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm sm:text-base font-bold transition-colors cursor-pointer"
          >
            Kembali ke Panel Admin
          </button>
        </div>
      )}
    </section>
  );
}

function MainWorkspace() {
  const { authSession, activeRole, setActiveRole, selectedExam, activePanitera, lecturers } =
    useExam();

  if (!authSession) {
    return (
      <>
        <LoginView />
        <ToastContainer />
      </>
    );
  }

  const effectiveRole = authSession.isAdmin ? activeRole : authSession.role;
  const goToAdmin = () => setActiveRole('admin');

  return (
    <div className="relative min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Latar belakang gedung RADIOLOGI khusus alur S.Tr.Rad (D IV), dikecualikan saat cetak/PDF */}
      <div
        aria-hidden="true"
        className="no-print fixed inset-0 z-0 pointer-events-none select-none overflow-hidden"
      >
        <img
          src={D4_CAMPUS_BACKGROUND_PATH}
          alt=""
          className="w-full h-full object-cover object-center opacity-[0.26]"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-white/70 via-[#F4FAFC]/58 to-[#F0FAF5]/68" />
        <div className="absolute inset-0 nusantara-surface-subtle opacity-90" />
      </div>

      <div className="relative z-10 min-h-screen flex flex-col">
        <RoleSwitcherBar />

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 no-print">
          {effectiveRole !== 'admin' && selectedExam && (
            <>
              <ExamStepper exam={selectedExam} />
              {effectiveRole !== 'mahasiswa' && effectiveRole !== 'pembimbing' && <SidangTabBar />}
            </>
          )}

          {effectiveRole === 'admin' && authSession.isAdmin && <AdminManageView />}

          {effectiveRole === 'panitera' &&
            (!activePanitera ? (
              <EmptyRoleNotice
                title="Belum ada data Panitera"
                description="Tambahkan minimal satu akun Panitera melalui menu Manajemen Akun di Panel Admin untuk mengakses tampilan ini."
                isAdmin={authSession.isAdmin}
                onBackToAdmin={goToAdmin}
              />
            ) : !selectedExam ? (
              <EmptyRoleNotice
                title="Belum ada data ujian"
                description="Tambahkan akun Mahasiswa dan atur jadwal sidang melalui Panel Admin terlebih dahulu."
                isAdmin={authSession.isAdmin}
                onBackToAdmin={goToAdmin}
              />
            ) : (
              <PaniteraView />
            ))}

          {effectiveRole === 'mahasiswa' &&
            (!selectedExam ? (
              <EmptyRoleNotice
                title="Belum ada data Mahasiswa"
                description="Tambahkan akun Mahasiswa melalui menu Manajemen Akun di Panel Admin untuk meninjau layanan peserta ujian."
                isAdmin={authSession.isAdmin}
                onBackToAdmin={goToAdmin}
              />
            ) : (
              <MahasiswaView />
            ))}

          {effectiveRole === 'penguji' &&
            (lecturers.length === 0 ? (
              <EmptyRoleNotice
                title="Belum ada data Dosen Penguji"
                description="Tambahkan akun Dosen melalui menu Manajemen Akun di Panel Admin terlebih dahulu."
                isAdmin={authSession.isAdmin}
                onBackToAdmin={goToAdmin}
              />
            ) : !selectedExam ? (
              <EmptyRoleNotice
                title="Belum ada data ujian"
                description="Tambahkan akun Mahasiswa dan jadwal sidang melalui Panel Admin agar dewan penguji dapat melakukan evaluasi."
                isAdmin={authSession.isAdmin}
                onBackToAdmin={goToAdmin}
              />
            ) : (
              <PengujiView />
            ))}

          {effectiveRole === 'pembimbing' &&
            (lecturers.length === 0 ? (
              <EmptyRoleNotice
                title="Belum ada data Dosen Pembimbing"
                description="Tambahkan akun Dosen melalui menu Manajemen Akun di Panel Admin terlebih dahulu."
                isAdmin={authSession.isAdmin}
                onBackToAdmin={goToAdmin}
              />
            ) : !selectedExam ? (
              <EmptyRoleNotice
                title="Belum ada data ujian"
                description="Tambahkan akun Mahasiswa dan jadwal sidang melalui Panel Admin agar pembimbing dapat mengisi nilai bimbingan."
                isAdmin={authSession.isAdmin}
                onBackToAdmin={goToAdmin}
              />
            ) : (
              <PembimbingView />
            ))}
        </main>

        <footer className="no-print border-t border-emerald-200/70 bg-white/95 backdrop-blur-[2px] mt-8 radiology-contour-footer">
          <div className="nusantara-border-ribbon w-full" aria-hidden="true" />
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm text-slate-600">
            <div>
              <strong className="text-[#0C354D]">{SYSTEM_TITLE}</strong> · {SYSTEM_SUBTITLE} — JTRR Poltekkes Kemenkes Semarang
            </div>
            <div className="font-semibold text-emerald-800">{SPECIAL_PRODI}</div>
          </div>
        </footer>
      </div>

      <DocumentPreviewModal />
      <ToastContainer />
    </div>
  );
}

export default function App() {
  return (
    <ExamProvider>
      <MainWorkspace />
    </ExamProvider>
  );
}
