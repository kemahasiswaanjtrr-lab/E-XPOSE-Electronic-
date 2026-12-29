import React from 'react';
import { Award, Clock } from 'lucide-react';
import {
  GRADE_CONVERSION_REGULER,
  GRADE_CONVERSION_RPL,
  OFFICIAL_JURUSAN,
  SPECIAL_PRODI,
} from '../data/initialData';
import { useExam } from '../context/ExamContext';
import { StudentClassType } from '../types/exam';
import {
  buildDynamicExamAgenda,
  convertScoreToGrade,
  detectGradeScaleType,
} from '../utils/pdfUtils';

interface AgendaAndConversionPanelProps {
  examId?: string;
  highlightScore?: number | null;
  highlightLabel?: string;
  studentClass?: StudentClassType;
}

export function AgendaAndConversionPanel({
  examId,
  highlightScore = null,
  highlightLabel,
  studentClass = 'Reguler',
}: AgendaAndConversionPanelProps) {
  const { examTimers, selectedExam } = useExam();
  const targetExamId = examId ?? selectedExam?.id;
  const activeTimer = targetExamId ? examTimers[targetExamId] : undefined;
  const dynamicAgenda = buildDynamicExamAgenda(activeTimer);

  const cleanClass = String(studentClass || 'Reguler').trim() || 'Reguler';
  const isRplScale = detectGradeScaleType(cleanClass) === 'RPL';
  const matchedGrade =
    highlightScore !== null ? convertScoreToGrade(highlightScore, cleanClass) : null;
  const totalMinutes = dynamicAgenda.totalMinutes;

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 shadow-xs space-y-5">
      <div className="border-b border-slate-200 pb-3">
        <h3 className="text-xl font-bold text-[#0F172A]">
          Agenda Rapat Dewan Penguji &amp; Tabel Konversi Nilai
        </h3>
        <p className="text-base text-slate-600 mt-0.5">
          Acuan resmi pelaksanaan Ujian Skripsi {SPECIAL_PRODI}, Jurusan {OFFICIAL_JURUSAN} (TA 2026/2027).
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Agenda Rapat Dewan Penguji (Tersinkronisasi dengan Timer Per Sesi) */}
        <div className="lg:col-span-5 border border-slate-200 rounded-xl overflow-hidden bg-[#F8FAFC]">
          <div className="bg-[#0F172A] text-white px-4 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-base">
              <Clock className="w-5 h-5 text-sky-300 shrink-0" />
              <span>Agenda Rapat Dewan Penguji</span>
            </div>
            <span className="font-mono-tabular text-sm font-bold text-amber-300">
              Total {totalMinutes} Menit
            </span>
          </div>

          <div className="overflow-x-auto bg-white">
            <table className="w-full text-left border-collapse text-base">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200 text-sm font-bold text-[#0F172A]">
                  <th className="py-2.5 px-3.5 w-12 text-center">No</th>
                  <th className="py-2.5 px-3.5">Kegiatan</th>
                  <th className="py-2.5 px-3.5 text-right w-28">Waktu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {dynamicAgenda.rows.map((row) => (
                  <tr key={row.no} className="hover:bg-slate-50">
                    <td className="py-3 px-3.5 text-center font-mono-tabular font-bold text-[#0284C7]">
                      {row.no}
                    </td>
                    <td className="py-3 px-3.5 font-medium text-[#0F172A]">{row.kegiatan}</td>
                    <td className="py-3 px-3.5 text-right font-mono-tabular font-bold text-[#0F172A]">
                      {row.durasi}
                    </td>
                  </tr>
                ))}
                <tr className="bg-sky-50 border-t-2 border-sky-200 font-bold text-[#0F172A]">
                  <td colSpan={2} className="py-3 px-3.5 text-right">
                    Total Waktu Rapat Dewan Penguji
                  </td>
                  <td className="py-3 px-3.5 text-right font-mono-tabular text-[#0284C7]">
                    {totalMinutes} menit
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Keterangan Konversi Nilai: Kelas Reguler & Kelas RPL */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0284C7] text-white px-4 py-3 rounded-xl">
            <div className="flex items-center gap-2 font-bold text-base">
              <Award className="w-5 h-5 text-white shrink-0" />
              <span>Keterangan Konversi Nilai (Kelas Reguler &amp; Kelas RPL)</span>
            </div>
            {matchedGrade && matchedGrade.lambang !== '-' && (
              <span className="font-mono-tabular text-sm font-bold bg-white text-[#0F172A] px-2.5 py-0.5 rounded">
                {highlightLabel || 'Nilai'} · Kelas {matchedGrade.kelasLabel}: {matchedGrade.lambang} ({matchedGrade.angkaMutu})
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Tabel Kelas Reguler */}
            <div
              className={`border rounded-xl overflow-hidden bg-white ${
                !isRplScale
                  ? 'border-[#0284C7] ring-2 ring-[#0284C7]/20'
                  : 'border-slate-200'
              }`}
            >
              <div className="px-3.5 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
                <span className="text-sm font-bold text-[#0F172A]">Kelas Reguler</span>
                {!isRplScale && (
                  <span className="text-xs font-bold text-[#0284C7]">
                    Aktif · {cleanClass}
                  </span>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-[#F8FAFC] border-b border-slate-200 font-bold text-[#0F172A]">
                      <th className="py-2 px-3">Nilai Absolut</th>
                      <th className="py-2 px-3 text-center">Mutu</th>
                      <th className="py-2 px-3 text-center">Angka</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {GRADE_CONVERSION_REGULER.map((row) => {
                      const isHighlighted =
                        !isRplScale &&
                        matchedGrade !== null &&
                        matchedGrade.lambang === row.lambang;
                      return (
                        <tr
                          key={row.lambang}
                          className={
                            isHighlighted
                              ? 'bg-emerald-50 font-bold text-emerald-950'
                              : 'hover:bg-slate-50 text-[#0F172A]'
                          }
                        >
                          <td className="py-2 px-3 font-mono-tabular font-semibold">{row.range}</td>
                          <td className="py-2 px-3 text-center">
                            <span
                              className={`inline-block min-w-[34px] px-1.5 py-0.5 rounded font-mono-tabular font-extrabold text-xs ${
                                isHighlighted
                                  ? 'bg-emerald-700 text-white'
                                  : 'bg-slate-100 text-[#0F172A]'
                              }`}
                            >
                              {row.lambang}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-center font-mono-tabular font-bold">
                            {row.angkaMutu}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Tabel Kelas RPL */}
            <div
              className={`border rounded-xl overflow-hidden bg-white ${
                isRplScale
                  ? 'border-[#0284C7] ring-2 ring-[#0284C7]/20'
                  : 'border-slate-200'
              }`}
            >
              <div className="px-3.5 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
                <span className="text-sm font-bold text-[#0F172A]">Kelas RPL</span>
                {isRplScale && (
                  <span className="text-xs font-bold text-[#0284C7]">
                    Aktif · {cleanClass}
                  </span>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-[#F8FAFC] border-b border-slate-200 font-bold text-[#0F172A]">
                      <th className="py-2 px-3">Nilai Absolut</th>
                      <th className="py-2 px-3 text-center">Mutu</th>
                      <th className="py-2 px-3 text-center">Angka</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {GRADE_CONVERSION_RPL.map((row) => {
                      const isHighlighted =
                        isRplScale &&
                        matchedGrade !== null &&
                        matchedGrade.lambang === row.lambang;
                      return (
                        <tr
                          key={row.lambang}
                          className={
                            isHighlighted
                              ? 'bg-emerald-50 font-bold text-emerald-950'
                              : 'hover:bg-slate-50 text-[#0F172A]'
                          }
                        >
                          <td className="py-2 px-3 font-mono-tabular font-semibold">{row.range}</td>
                          <td className="py-2 px-3 text-center">
                            <span
                              className={`inline-block min-w-[34px] px-1.5 py-0.5 rounded font-mono-tabular font-extrabold text-xs ${
                                isHighlighted
                                  ? 'bg-emerald-700 text-white'
                                  : 'bg-slate-100 text-[#0F172A]'
                              }`}
                            >
                              {row.lambang}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-center font-mono-tabular font-bold">
                            {row.angkaMutu}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
