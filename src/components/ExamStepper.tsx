import { CheckCircle2, Circle, Clock } from 'lucide-react';
import { ExaminerSlot, ExamRecord } from '../types/exam';
import {
  arePembimbingComplete,
  arePengujiComplete,
  formatExamTypeLabel,
  isBeritaAcaraReady,
} from '../utils/pdfUtils';

interface ExamStepperProps {
  exam: ExamRecord;
}

export function ExamStepper({ exam }: ExamStepperProps) {
  const step1Done = exam.isRegistered;
  const step2Done = exam.manuscript.uploaded;
  const step3Done = exam.schedule.isScheduled;
  const step4Done =
    exam.examType === 'Proposal'
      ? arePengujiComplete(exam)
      : arePembimbingComplete(exam) && arePengujiComplete(exam);
  const step5Done = isBeritaAcaraReady(exam);

  const examinerSlots: ExaminerSlot[] = ['ketuaPenguji', 'penguji1', 'penguji2'];
  const correctionCount = examinerSlots.filter(
    (s) => exam.examinerEvaluations[s].correctionFile.uploaded
  ).length;

  const hasPembimbing = Boolean(exam.pembimbing1Id || exam.pembimbing2Id);
  const hasPenguji = Boolean(exam.ketuaPengujiId || exam.penguji1Id || exam.penguji2Id);

  const steps = [
    {
      number: '1',
      title: 'Pendaftaran Mandiri',
      subtitle: step1Done
        ? hasPembimbing
          ? 'Judul & Pembimbing Terdata'
          : 'Terdaftar · Pembimbing Belum Di-plot'
        : 'Menunggu Daftar Mhs',
      done: step1Done,
      active: !step1Done,
    },
    {
      number: '2',
      title: 'Unggah Word Mahasiswa',
      subtitle: step2Done
        ? correctionCount > 0
          ? `Word Terunggah · ${correctionCount} Koreksi`
          : 'Word Terunggah'
        : 'Wajib Unggah Word',
      done: step2Done,
      active: step1Done && !step2Done,
    },
    {
      number: '3',
      title: 'Jadwal & Plotting (Admin)',
      subtitle: step3Done
        ? hasPenguji
          ? 'Jadwal & Penguji Terbit'
          : 'Jadwal Terbit · Penguji Belum Di-plot'
        : 'Menunggu Jadwal Admin',
      done: step3Done,
      active: step1Done && step2Done && !step3Done,
    },
    {
      number: '4',
      title: 'Nilai & TTD Dosen',
      subtitle: step4Done
        ? exam.examType === 'Proposal'
          ? 'Dewan Penguji Sah'
          : 'Pembimbing & Penguji Sah'
        : 'Proses Penilaian',
      done: step4Done,
      active: step1Done && step2Done && step3Done && !step4Done,
    },
    {
      number: '5',
      title: 'Berita Acara Resmi',
      subtitle: step5Done ? 'Siap Cetak & Sah' : 'Menunggu Kelengkapan',
      done: step5Done,
      active: step4Done && !step5Done,
    },
  ];

  return (
    <section
      aria-label="Progres Tahapan Ujian"
      className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 mb-6 shadow-xs no-print"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4 pb-3 border-b border-slate-200">
        <div>
          <h2 className="text-lg font-bold text-[#0F172A]">
            Alur Proses Ujian Skripsi: {exam.student.name}
          </h2>
          <p className="text-base text-slate-600">
            NIM <span className="font-mono-tabular font-semibold text-[#0F172A]">{exam.student.nim}</span> · Jenis Sidang:{' '}
            <span className="font-semibold text-[#0284C7]">{formatExamTypeLabel(exam.examType)}</span> · Kelas{' '}
            <span className="font-semibold text-[#0F172A]">{exam.student.kelas}</span> · {exam.student.semester} (TA {exam.student.academicYear})
          </p>
        </div>
      </div>

      <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {steps.map((step) => {
          return (
            <li
              key={step.number}
              className={`rounded-lg border p-3.5 transition-colors ${
                step.done
                  ? 'bg-emerald-50/70 border-emerald-300 text-[#0F172A]'
                  : step.active
                    ? 'bg-sky-50 border-[#0284C7] text-[#0F172A]'
                    : 'bg-[#F8FAFC] border-slate-200 text-slate-600'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="font-mono-tabular text-sm font-bold text-slate-700">
                  Langkah {step.number}
                </span>
                {step.done ? (
                  <span className="inline-flex items-center gap-1 text-sm font-bold text-emerald-800">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    Selesai
                  </span>
                ) : step.active ? (
                  <span className="inline-flex items-center gap-1 text-sm font-bold text-[#0369A1]">
                    <Clock className="w-4 h-4 text-[#0284C7] shrink-0" />
                    Berjalan
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-sm font-medium text-slate-500">
                    <Circle className="w-4 h-4 text-slate-400 shrink-0" />
                    Antre
                  </span>
                )}
              </div>
              <div className="text-base font-bold text-[#0F172A] leading-snug">
                {step.title}
              </div>
              <div className="text-sm text-slate-700 mt-0.5 leading-snug">
                {step.subtitle}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
