import { BookOpenCheck, ClipboardList } from 'lucide-react';
import { useExam } from '../context/ExamContext';
import { ExamType } from '../types/exam';

export function SidangTabBar() {
  const {
    authSession,
    activeRole,
    activeSidangTab,
    setActiveSidangTab,
    exams,
    selectedExam,
    activePengujiId,
    activePembimbingId,
  } = useExam();

  const effectiveRole = authSession?.isAdmin ? activeRole : authSession?.role;

  const getScopedExams = () => {
    if (effectiveRole === 'penguji') {
      return exams.filter(
        (item) =>
          item.schedule.isScheduled &&
          (item.ketuaPengujiId === activePengujiId ||
            item.penguji1Id === activePengujiId ||
            item.penguji2Id === activePengujiId)
      );
    }
    if (effectiveRole === 'pembimbing') {
      return exams.filter(
        (item) =>
          item.schedule.isScheduled &&
          (item.pembimbing1Id === activePembimbingId ||
            item.pembimbing2Id === activePembimbingId)
      );
    }
    if (effectiveRole === 'mahasiswa' && authSession && !authSession.isAdmin) {
      return selectedExam ? [selectedExam] : [];
    }
    return exams;
  };

  const scopedExams = getScopedExams();
  const proposalCount = scopedExams.filter((item) => item.examType === 'Proposal').length;
  const skripsiCount = scopedExams.filter((item) => item.examType === 'Skripsi').length;

  const tabs: {
    id: ExamType;
    label: string;
    subtitle: string;
    count: number;
    icon: typeof ClipboardList;
  }[] = [
    {
      id: 'Proposal',
      label: 'Sidang Proposal',
      subtitle: 'Kelompok data & evaluasi Sidang Proposal (tanpa nilai angka)',
      count: proposalCount,
      icon: ClipboardList,
    },
    {
      id: 'Skripsi',
      label: 'Sidang Hasil',
      subtitle: 'Kelompok data & penilaian Sidang Hasil / Ujian Skripsi',
      count: skripsiCount,
      icon: BookOpenCheck,
    },
  ];

  return (
    <section
      aria-label="Pemilih Jenis Sidang"
      className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 mb-6 shadow-xs no-print"
    >
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-[#0F172A]">
            Mode &amp; Kelompok Data Sidang
          </h2>
          <p className="text-sm text-slate-600">
            Pilih jenis sidang di bawah untuk mengelola data <strong>Sidang Proposal</strong> dan{' '}
            <strong>Sidang Hasil</strong> secara terpisah.
          </p>
        </div>

        <div
          className="grid grid-cols-1 sm:grid-cols-2 gap-3 lg:w-[540px]"
          role="tablist"
          aria-label="Pilih Kelompok Sidang"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeSidangTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveSidangTab(tab.id)}
                className={`flex items-center justify-between gap-3 px-4 py-3 min-h-[54px] rounded-xl border text-left transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#0284C7] border-[#0369A1] text-white shadow-xs'
                    : 'bg-[#F8FAFC] border-slate-300 text-[#0F172A] hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-5 h-5 shrink-0 ${
                      isActive ? 'text-white' : 'text-[#0284C7]'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-base font-bold leading-tight">{tab.label}</div>
                    <div
                      className={`text-xs mt-0.5 leading-snug line-clamp-1 ${
                        isActive ? 'text-sky-100' : 'text-slate-600'
                      }`}
                    >
                      {tab.subtitle}
                    </div>
                  </div>
                </div>
                <span
                  className={`font-mono-tabular px-2.5 py-1 rounded-full text-sm font-bold shrink-0 ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-200 text-[#0F172A]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
