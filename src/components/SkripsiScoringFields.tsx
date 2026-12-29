import React from 'react';
import { SKRIPSI_RUBRIC_LABELS } from '../data/initialData';
import { SkripsiRubric } from '../types/exam';
import { computeSkripsiRubricBreakdown, convertScoreToGrade } from '../utils/pdfUtils';

interface SkripsiScoringFieldsProps {
  slotLabel: string;
  slotLecturerName: string;
  studentClass: string;
  rubric: SkripsiRubric;
  score: number;
  disabled: boolean;
  readOnlyBadge?: boolean;
  titlePrefix?: string;
  idPrefix?: string;
  onTataPenulisanChange: (idx: number, val: number) => void;
  onIsiChange: (secKey: keyof SkripsiRubric['isiKaryaTulis'], idx: number, val: number) => void;
  onPresentasiChange: (idx: number, val: number) => void;
}

export function SkripsiScoringFields({
  slotLabel,
  slotLecturerName,
  studentClass,
  rubric,
  score,
  disabled,
  readOnlyBadge = false,
  titlePrefix = '2. ',
  idPrefix = 'skripsi',
  onTataPenulisanChange,
  onIsiChange,
  onPresentasiChange,
}: SkripsiScoringFieldsProps) {
  const rubricBreakdown = computeSkripsiRubricBreakdown(rubric);
  const examinerSlotGrade = convertScoreToGrade(score, studentClass);

  return (
    <div className="border border-slate-300 rounded-xl p-5 space-y-6 bg-white">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-200">
        <div>
          <h4 className="text-lg font-bold text-[#0F172A]">
            {`${titlePrefix}Form Penilaian Ujian Skripsi (${slotLabel}: ${slotLecturerName})${
              readOnlyBadge ? ' [Hanya Lihat]' : ''
            }`}
          </h4>
          <p className="text-sm text-slate-600">
            Input skor tiap butir (0–100); sistem menghitung otomatis bobot A. Tata Penulisan (10%), B. Isi Karya Tulis/Skripsi (50%), dan C. Presentasi (40%).
          </p>
        </div>
        <div className="font-mono-tabular text-base font-bold text-[#0284C7] bg-sky-50 border border-sky-200 px-3.5 py-1.5 rounded-lg shrink-0">
          Nilai Penguji: {rubricBreakdown.totalScore} ({examinerSlotGrade.lambang})
        </div>
      </div>

      {/* A. TATA PENULISAN (10%) */}
      <div className="border border-slate-200 rounded-xl overflow-hidden">
        <div className="bg-[#0F172A] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold text-base">A. TATA PENULISAN (Bobot 10%)</span>
          <span className="font-mono-tabular text-sm font-bold text-sky-300">
            Rata-rata: {rubricBreakdown.tataPenulisanAvg} × 0,10 ={' '}
            {rubricBreakdown.tataPenulisanWeighted}
          </span>
        </div>
        <div className="divide-y divide-slate-200">
          {SKRIPSI_RUBRIC_LABELS.tataPenulisan.map((label, idx) => (
            <div
              key={label}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 bg-white hover:bg-slate-50"
            >
              <label
                htmlFor={`${idPrefix}-tata-${idx}`}
                className="text-base text-[#0F172A] font-medium flex-1"
              >
                {idx + 1}. {label}
              </label>
              <input
                id={`${idPrefix}-tata-${idx}`}
                type="number"
                min={0}
                max={100}
                disabled={disabled}
                value={rubric.tataPenulisan[idx]}
                onChange={(e) => onTataPenulisanChange(idx, Number(e.target.value))}
                className="w-28 min-h-[44px] px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-base font-mono-tabular font-bold text-right text-[#0F172A] disabled:bg-slate-100 disabled:text-slate-700 disabled:cursor-not-allowed"
              />
            </div>
          ))}
        </div>
      </div>

      {/* B. ISI KARYA TULIS / SKRIPSI (50%) */}
      <div className="border border-slate-200 rounded-xl overflow-hidden">
        <div className="bg-[#0F172A] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold text-base">
            B. ISI KARYA TULIS / SKRIPSI (Bobot Total 50%)
          </span>
          <span className="font-mono-tabular text-sm font-bold text-sky-300">
            Total Terbobot B = {rubricBreakdown.isiWeightedTotal} / 50
          </span>
        </div>

        <div className="p-4 space-y-4 bg-[#F8FAFC]">
          {(
            [
              {
                key: 'bagianAwal',
                title: '1. Bagian Awal (Latar Belakang s/d Tinjauan Pustaka)',
                weightLabel: 'Bobot 10%',
                labels: SKRIPSI_RUBRIC_LABELS.bagianAwal,
                values: rubric.isiKaryaTulis.bagianAwal,
                avg: rubricBreakdown.bagianAwalAvg,
                weighted: rubricBreakdown.bagianAwalWeighted,
              },
              {
                key: 'metodologi',
                title: '2. Metodologi',
                weightLabel: 'Bobot 15%',
                labels: SKRIPSI_RUBRIC_LABELS.metodologi,
                values: rubric.isiKaryaTulis.metodologi,
                avg: rubricBreakdown.metodologiAvg,
                weighted: rubricBreakdown.metodologiWeighted,
              },
              {
                key: 'hasilBahasan',
                title: '3. Hasil dan Bahasan',
                weightLabel: 'Bobot 20%',
                labels: SKRIPSI_RUBRIC_LABELS.hasilBahasan,
                values: rubric.isiKaryaTulis.hasilBahasan,
                avg: rubricBreakdown.hasilBahasanAvg,
                weighted: rubricBreakdown.hasilBahasanWeighted,
              },
              {
                key: 'simpulanSaran',
                title: '4. Simpulan dan Saran',
                weightLabel: 'Bobot 5%',
                labels: SKRIPSI_RUBRIC_LABELS.simpulanSaran,
                values: rubric.isiKaryaTulis.simpulanSaran,
                avg: rubricBreakdown.simpulanSaranAvg,
                weighted: rubricBreakdown.simpulanSaranWeighted,
              },
            ] as const
          ).map((sub) => (
            <div
              key={sub.key}
              className="border border-slate-200 rounded-lg overflow-hidden bg-white"
            >
              <div className="bg-slate-100 border-b border-slate-200 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-sm sm:text-base text-[#0F172A]">
                  {sub.title} ({sub.weightLabel})
                </span>
                <span className="font-mono-tabular text-xs sm:text-sm font-bold text-[#0284C7]">
                  Rata: {sub.avg} · Terbobot: {sub.weighted}
                </span>
              </div>
              <div className="divide-y divide-slate-200">
                {sub.labels.map((label, idx) => (
                  <div
                    key={label}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <label
                      htmlFor={`${idPrefix}-${sub.key}-${idx}`}
                      className="text-sm sm:text-base text-[#0F172A] flex-1"
                    >
                      {idx + 1}. {label}
                    </label>
                    <input
                      id={`${idPrefix}-${sub.key}-${idx}`}
                      type="number"
                      min={0}
                      max={100}
                      disabled={disabled}
                      value={sub.values[idx]}
                      onChange={(e) => onIsiChange(sub.key, idx, Number(e.target.value))}
                      className="w-28 min-h-[44px] px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-base font-mono-tabular font-bold text-right text-[#0F172A] disabled:bg-slate-100 disabled:text-slate-700 disabled:cursor-not-allowed"
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* C. PRESENTASI (40%) */}
      <div className="border border-slate-200 rounded-xl overflow-hidden">
        <div className="bg-[#0F172A] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold text-base">C. PRESENTASI (Bobot 40%)</span>
          <span className="font-mono-tabular text-sm font-bold text-sky-300">
            Rata-rata: {rubricBreakdown.presentasiAvg} × 0,40 ={' '}
            {rubricBreakdown.presentasiWeighted}
          </span>
        </div>
        <div className="divide-y divide-slate-200">
          {SKRIPSI_RUBRIC_LABELS.presentasi.map((label, idx) => (
            <div
              key={label}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 bg-white hover:bg-slate-50"
            >
              <label
                htmlFor={`${idPrefix}-pres-${idx}`}
                className="text-base text-[#0F172A] font-medium flex-1"
              >
                {idx + 1}. {label}
              </label>
              <input
                id={`${idPrefix}-pres-${idx}`}
                type="number"
                min={0}
                max={100}
                disabled={disabled}
                value={rubric.presentasi[idx]}
                onChange={(e) => onPresentasiChange(idx, Number(e.target.value))}
                className="w-28 min-h-[44px] px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-base font-mono-tabular font-bold text-right text-[#0F172A] disabled:bg-slate-100 disabled:text-slate-700 disabled:cursor-not-allowed"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Ringkasan Nilai Akhir Penguji (A + B + C) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-200">
        <div className="bg-[#F8FAFC] border border-[#0284C7] rounded-lg p-4">
          <div className="text-sm font-bold text-[#0F172A]">
            Nilai Ujian Skripsi ({slotLabel})
          </div>
          <div className="font-mono-tabular text-3xl font-extrabold text-[#0284C7] mt-1">
            {rubricBreakdown.totalScore}
          </div>
          <div className="text-xs text-slate-600 mt-1 font-mono-tabular">
            A ({rubricBreakdown.tataPenulisanWeighted}) + B ({rubricBreakdown.isiWeightedTotal}) + C ({rubricBreakdown.presentasiWeighted})
          </div>
        </div>

        <div className="bg-sky-50 border border-sky-200 rounded-lg p-4 flex flex-col justify-center">
          <div className="text-sm font-bold text-[#0369A1]">Nilai Absolut</div>
          <div className="text-2xl font-extrabold text-[#0F172A] mt-1">
            {examinerSlotGrade.lambang} · {examinerSlotGrade.predicate}
          </div>
        </div>

        <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-4 flex flex-col justify-center">
          <div className="text-sm font-bold text-emerald-900">Nilai Mutlak (Penguji)</div>
          <div className="font-mono-tabular text-3xl font-extrabold text-emerald-800 mt-1">
            {examinerSlotGrade.angkaMutu}
          </div>
        </div>
      </div>
    </div>
  );
}
