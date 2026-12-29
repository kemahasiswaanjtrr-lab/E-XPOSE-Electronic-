import React from 'react';
import { GUIDANCE_RUBRIC_ITEMS } from '../data/initialData';
import { GuidanceCriteria, StudentProfile } from '../types/exam';
import { convertScoreToGrade } from '../utils/pdfUtils';

interface GuidanceScoringFieldsProps {
  student: StudentProfile;
  slotLabel: string;
  criteria: GuidanceCriteria;
  score: number;
  notes: string;
  disabled: boolean;
  idPrefix?: string;
  onCriteriaChange: (key: keyof GuidanceCriteria, value: number) => void;
  onNotesChange: (value: string) => void;
}

export function GuidanceScoringFields({
  student,
  slotLabel,
  criteria,
  score,
  notes,
  disabled,
  idPrefix = 'guid',
  onCriteriaChange,
  onNotesChange,
}: GuidanceScoringFieldsProps) {
  const prosesBimbinganItems = GUIDANCE_RUBRIC_ITEMS.filter(
    (i) => i.section === 'Proses Bimbingan'
  );
  const sikapItems = GUIDANCE_RUBRIC_ITEMS.filter((i) => i.section === 'Sikap');

  return (
    <div className="space-y-5">
      {/* Header Identitas Form Penilaian Proses Bimbingan */}
      <div className="border border-slate-200 rounded-xl p-4 sm:p-5 bg-[#F8FAFC] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
          <h4 className="text-base font-bold text-[#0F172A] uppercase tracking-wide">
            Form Penilaian Proses Bimbingan ({slotLabel})
          </h4>
          <span className="font-mono-tabular text-xs font-bold text-[#0284C7]">
            Input SKOR 0–100 · NILAI = SKOR × Bobot
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
          <div>
            <span className="text-slate-600">Nama: </span>
            <strong className="text-[#0F172A]">{student.name}</strong>
          </div>
          <div>
            <span className="text-slate-600">NIM: </span>
            <strong className="font-mono-tabular text-[#0F172A]">{student.nim}</strong>
          </div>
          <div>
            <span className="text-slate-600">Program Studi: </span>
            <strong className="text-[#0F172A]">{student.prodi}</strong>
          </div>
          <div className="sm:col-span-2">
            <span className="text-slate-600">Judul Skripsi: </span>
            <strong className="text-[#0F172A]">{student.thesisTitle}</strong>
          </div>
        </div>
      </div>

      {/* Tabel Form Penilaian Proses Bimbingan (Bobot 100) */}
      <div className="border border-slate-300 rounded-xl overflow-hidden bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-[#0F172A] text-white text-left">
                <th className="px-3.5 py-3 font-bold w-12 text-center">No</th>
                <th className="px-3.5 py-3 font-bold">Aspek yang Dinilai</th>
                <th className="px-3.5 py-3 font-bold w-20 text-center">Bobot</th>
                <th className="px-3.5 py-3 font-bold w-32 text-center">SKOR</th>
                <th className="px-3.5 py-3 font-bold w-28 text-right">NILAI</th>
                <th className="px-3.5 py-3 font-bold w-28 text-center">KET</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              <tr className="bg-slate-100">
                <td className="px-3.5 py-2.5 font-bold text-center text-[#0F172A]">1</td>
                <td colSpan={5} className="px-3.5 py-2.5 font-bold text-[#0F172A]">
                  Proses Bimbingan
                </td>
              </tr>
              {prosesBimbinganItems.map((item) => {
                const skor = criteria[item.key];
                const nilaiItem = (skor * item.weight).toFixed(2);
                const ket =
                  skor >= 80
                    ? 'Sangat Baik'
                    : skor >= 70
                      ? 'Baik'
                      : skor >= 56
                        ? 'Cukup'
                        : 'Perlu Pembinaan';
                return (
                  <tr key={item.key} className="hover:bg-slate-50">
                    <td className="px-3.5 py-2.5 text-center text-slate-500"></td>
                    <td className="px-3.5 py-2.5">
                      <label
                        htmlFor={`${idPrefix}-${item.key}`}
                        className="font-medium text-[#0F172A] cursor-pointer"
                      >
                        <span className="font-bold mr-1.5">{item.code}</span>
                        {item.label}
                      </label>
                    </td>
                    <td className="px-3.5 py-2.5 text-center font-mono-tabular font-bold text-[#0284C7]">
                      {item.weightPercent}
                    </td>
                    <td className="px-3.5 py-2.5 text-center">
                      <input
                        id={`${idPrefix}-${item.key}`}
                        type="number"
                        min={0}
                        max={100}
                        disabled={disabled}
                        value={skor}
                        onChange={(e) => onCriteriaChange(item.key, Number(e.target.value))}
                        className="w-24 min-h-[40px] px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-base font-mono-tabular font-bold text-[#0F172A] text-right disabled:bg-slate-100 disabled:text-slate-700 disabled:cursor-not-allowed"
                      />
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono-tabular font-bold text-[#0F172A]">
                      {nilaiItem}
                    </td>
                    <td className="px-3.5 py-2.5 text-center text-xs font-semibold text-slate-600">
                      {ket}
                    </td>
                  </tr>
                );
              })}

              <tr className="bg-slate-100">
                <td className="px-3.5 py-2.5 font-bold text-center text-[#0F172A]">2</td>
                <td colSpan={5} className="px-3.5 py-2.5 font-bold text-[#0F172A]">
                  Sikap
                </td>
              </tr>
              {sikapItems.map((item) => {
                const skor = criteria[item.key];
                const nilaiItem = (skor * item.weight).toFixed(2);
                const ket =
                  skor >= 80
                    ? 'Sangat Baik'
                    : skor >= 70
                      ? 'Baik'
                      : skor >= 56
                        ? 'Cukup'
                        : 'Perlu Pembinaan';
                return (
                  <tr key={item.key} className="hover:bg-slate-50">
                    <td className="px-3.5 py-2.5 text-center text-slate-500"></td>
                    <td className="px-3.5 py-2.5">
                      <label
                        htmlFor={`${idPrefix}-${item.key}`}
                        className="font-medium text-[#0F172A] cursor-pointer"
                      >
                        {item.label}
                      </label>
                    </td>
                    <td className="px-3.5 py-2.5 text-center font-mono-tabular font-bold text-[#0284C7]">
                      {item.weightPercent}
                    </td>
                    <td className="px-3.5 py-2.5 text-center">
                      <input
                        id={`${idPrefix}-${item.key}`}
                        type="number"
                        min={0}
                        max={100}
                        disabled={disabled}
                        value={skor}
                        onChange={(e) => onCriteriaChange(item.key, Number(e.target.value))}
                        className="w-24 min-h-[40px] px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-base font-mono-tabular font-bold text-[#0F172A] text-right disabled:bg-slate-100 disabled:text-slate-700 disabled:cursor-not-allowed"
                      />
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono-tabular font-bold text-[#0F172A]">
                      {nilaiItem}
                    </td>
                    <td className="px-3.5 py-2.5 text-center text-xs font-semibold text-slate-600">
                      {ket}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-sky-50 border-t-2 border-slate-300">
                <td colSpan={2} className="px-3.5 py-3 font-extrabold text-right text-[#0F172A]">
                  JUMLAH
                </td>
                <td className="px-3.5 py-3 text-center font-mono-tabular font-extrabold text-[#0F172A]">
                  100
                </td>
                <td className="px-3.5 py-3 text-center text-xs font-semibold text-slate-600">
                  (0–100)
                </td>
                <td className="px-3.5 py-3 text-right font-mono-tabular text-lg font-extrabold text-[#0284C7]">
                  {score}
                </td>
                <td className="px-3.5 py-3 text-center text-xs font-bold text-emerald-800">
                  {convertScoreToGrade(score, student.kelas).lambang}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-start">
        <div className="bg-sky-50 border border-sky-200 rounded-xl p-4">
          <label
            htmlFor={`${idPrefix}-total-score`}
            className="block text-base font-bold text-[#0F172A] mb-1"
          >
            Total Nilai Bimbingan ({slotLabel})
          </label>
          <input
            id={`${idPrefix}-total-score`}
            type="number"
            step="0.01"
            min={0}
            max={100}
            required
            readOnly
            value={score}
            className="w-full min-h-[50px] px-3.5 py-2 bg-white border border-[#0284C7] rounded-lg text-3xl font-mono-tabular font-bold text-[#0F172A]"
          />
          <p className="text-sm text-slate-700 mt-1.5">
            Dihitung otomatis dari bobot Proses Bimbingan (80) + Sikap (20) = 100 dan tersinkronisasi ke Penguji &amp; Panitera.
          </p>
        </div>

        <div className="md:col-span-2">
          <label
            htmlFor={`${idPrefix}-notes`}
            className="block text-base font-bold text-[#0F172A] mb-1.5"
          >
            Catatan Proses Bimbingan
          </label>
          <textarea
            id={`${idPrefix}-notes`}
            rows={3}
            disabled={disabled}
            placeholder="Contoh: Mahasiswa aktif berkonsultasi dan telah menyelesaikan pengambilan data citra radiografi..."
            value={notes}
            onChange={(e) => onNotesChange(e.target.value)}
            className="w-full p-3.5 bg-white border border-slate-300 rounded-lg text-base text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7] disabled:bg-slate-100 disabled:text-slate-700 disabled:cursor-not-allowed"
          />
        </div>
      </div>
    </div>
  );
}
