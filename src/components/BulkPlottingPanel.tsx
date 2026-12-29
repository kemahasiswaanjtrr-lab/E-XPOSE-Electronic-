import React, { useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  Info,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { useExam } from '../context/ExamContext';
import {
  BULK_PLOTTING_HEADERS,
  BulkPlottingParseResult,
  BulkPlottingPreviewRow,
  MIN_LECTURER_BUFFER_MINUTES,
  downloadPlottingTemplateXlsx,
  formatShortExamType,
  parseAndValidateBulkPlotting,
} from '../utils/plottingValidation';
import { formatIndonesianDate } from '../utils/pdfUtils';

type PreviewFilter = 'all' | 'valid' | 'issue';

export function BulkPlottingPanel() {
  const { exams, lecturers, paniteras, applyBulkScheduleAndPlotting, showToast } = useExam();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState<string>('');
  const [parseResult, setParseResult] = useState<BulkPlottingParseResult | null>(null);
  const [previewFilter, setPreviewFilter] = useState<PreviewFilter>('all');

  const clearPreview = () => {
    setParseResult(null);
    setUploadedFileName('');
    setPreviewFilter('all');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const processFile = async (file: File) => {
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.xlsx')) {
      showToast(
        'Format File Harus Excel (.xlsx)',
        'Unggah khusus file Microsoft Excel (.xlsx) sesuai template plotting D IV.',
        'warning'
      );
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
      const sheetName =
        workbook.SheetNames.find((n) => n.toLowerCase().includes('template')) ||
        workbook.SheetNames[0];
      const sheet = workbook.Sheets[sheetName];
      const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        raw: true,
        defval: '',
      });

      if (rawRows.length < 2) {
        showToast(
          'File Kosong / Tanpa Data',
          'Pastikan file berisi baris header dan minimal satu baris data plotting mahasiswa.',
          'warning'
        );
        return;
      }

      const result = parseAndValidateBulkPlotting(rawRows, exams, lecturers, paniteras);
      setUploadedFileName(file.name);
      setParseResult(result);
      setPreviewFilter(result.conflictCount + result.errorCount > 0 ? 'all' : 'valid');

      if (result.rows.length === 0) {
        showToast(
          'Tidak Ada Baris Data Baru',
          result.skippedSampleRows > 0
            ? `${result.skippedSampleRows} baris contoh otomatis dilewati. Tambahkan data mahasiswa nyata lalu unggah kembali.`
            : 'Tidak ditemukan baris data mahasiswa pada file tersebut.',
          'warning'
        );
        return;
      }

      const issueCount = result.conflictCount + result.errorCount;
      showToast(
        'File Plotting Diperiksa',
        `Ditemukan ${result.validCount} baris valid dan ${issueCount} baris bermasalah/bentrok.`,
        issueCount > 0 ? 'warning' : 'success'
      );
    } catch {
      showToast(
        'Gagal Membaca File Excel',
        'Pastikan file Excel (.xlsx) tidak rusak atau terenkripsi, lalu coba unggah kembali.',
        'warning'
      );
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handleApplyValid = () => {
    if (!parseResult) return;
    const validRows = parseResult.rows.filter((r) => r.status === 'valid' && r.payload);
    if (validRows.length === 0) {
      showToast(
        'Tidak Ada Baris Valid',
        'Perbaiki baris yang bentrok atau bermasalah terlebih dahulu sebelum menerapkan.',
        'warning'
      );
      return;
    }

    const updates = validRows.map((r) => {
      const p = r.payload!;
      return {
        examId: p.examId,
        examType: p.examType,
        date: p.date,
        time: p.timeLabel,
        room: p.room,
        paniteraId: p.paniteraId,
        pembimbing1Id: p.pembimbing1Id,
        pembimbing2Id: p.pembimbing2Id,
        ketuaPengujiId: p.ketuaPengujiId,
        penguji1Id: p.penguji1Id,
        penguji2Id: p.penguji2Id,
      };
    });

    const outcome = applyBulkScheduleAndPlotting(updates);
    if (outcome.appliedCount > 0) {
      clearPreview();
    }
  };

  const filteredRows: BulkPlottingPreviewRow[] = !parseResult
    ? []
    : parseResult.rows.filter((r) => {
        if (previewFilter === 'valid') return r.status === 'valid';
        if (previewFilter === 'issue') return r.status !== 'valid';
        return true;
      });

  const allConflictIssues = parseResult
    ? parseResult.rows.flatMap((r) =>
        r.conflicts.map((c) => ({ rowNumber: r.rowNumber, issue: c }))
      )
    : [];

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 shadow-xs space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#0284C7] text-white flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xl font-bold text-[#0F172A]">
                Penjadwalan &amp; Plotting Massal (D IV)
              </h3>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-sky-100 text-[#0369A1] border border-sky-200">
                <Clock className="w-3.5 h-3.5" />
                Buffer Dosen {MIN_LECTURER_BUFFER_MINUTES} Menit
              </span>
            </div>
            <p className="text-sm text-slate-600 mt-0.5">
              Unduh template resmi, isi plotting jadwal banyak mahasiswa sekaligus, lalu unggah file{' '}
              <strong>Excel (.xlsx)</strong> untuk diperiksa bentrok otomatis sebelum diterapkan.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              downloadPlottingTemplateXlsx(exams, lecturers, paniteras);
              showToast(
                'Template Excel Diunduh',
                'Template (.xlsx) berisi kolom standar, 2 baris contoh, serta sheet Referensi Data D IV.'
              );
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-[#0C354D] hover:bg-[#0F425F] text-white text-sm font-bold transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Unduh Template (.xlsx)</span>
          </button>
        </div>
      </div>

      {/* Dropzone & Kolom Standar */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`rounded-xl border-2 border-dashed p-5 transition-colors ${
          isDragging
            ? 'bg-sky-50 border-[#0284C7]'
            : 'bg-[#F8FAFC] border-slate-300 hover:border-emerald-400'
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
              <Upload className="w-5 h-5 text-[#059669] shrink-0" />
              <span>Unggah Plotting Massal (.xlsx)</span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Seret &amp; lepas file Excel (<strong>.xlsx</strong>) ke area ini atau pilih berkas dari komputer. Kolom standar:{' '}
              <span className="font-mono-tabular font-semibold text-slate-800">
                {BULK_PLOTTING_HEADERS.join(', ')}
              </span>
              .
            </p>
            <div className="flex items-start gap-1.5 text-xs text-slate-600">
              <Info className="w-3.5 h-3.5 text-[#0284C7] shrink-0 mt-0.5" />
              <span>
                Validasi otomatis menolak dosen yang sama di jam yang sama/beririsan serta jeda antar sidang kurang dari{' '}
                <strong>{MIN_LECTURER_BUFFER_MINUTES} menit</strong> (lintas Seminar Proposal &amp; Sidang Hasil). Pembimbing ganda dapat dipisah titik koma (<code>;</code>).
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[46px] rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-sm font-bold transition-colors whitespace-nowrap cursor-pointer"
            >
              <Upload className="w-4 h-4 shrink-0" />
              <span>{parseResult ? 'Ganti File (.xlsx)' : 'Pilih File Excel (.xlsx)'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Preview & Validation Summary */}
      {parseResult && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="text-sm text-slate-700">
              File diperiksa:{' '}
              <strong className="font-mono-tabular text-[#0F172A]">{uploadedFileName}</strong>
              {parseResult.skippedSampleRows > 0 && (
                <span className="ml-2 text-xs font-semibold text-slate-500">
                  ({parseResult.skippedSampleRows} baris contoh otomatis dilewati)
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleApplyValid}
                disabled={parseResult.validCount === 0}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 disabled:text-slate-600 text-white text-sm font-bold transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Terapkan Plotting Valid ({parseResult.validCount})</span>
              </button>
              <button
                type="button"
                onClick={clearPreview}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[44px] rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-sm font-bold transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4 shrink-0" />
                <span>Hapus Pratinjau</span>
              </button>
            </div>
          </div>

          {/* Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-3">
              <div className="text-xs font-bold text-slate-500">Total Baris</div>
              <div className="font-mono-tabular text-2xl font-bold text-[#0F172A]">
                {parseResult.rows.length}
              </div>
            </div>
            <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3">
              <div className="text-xs font-bold text-emerald-800">Valid (Siap Terapkan)</div>
              <div className="font-mono-tabular text-2xl font-bold text-emerald-900">
                {parseResult.validCount}
              </div>
            </div>
            <div className="bg-rose-50 border border-rose-200 rounded-lg p-3">
              <div className="text-xs font-bold text-rose-800">Bentrok Dosen</div>
              <div className="font-mono-tabular text-2xl font-bold text-rose-900">
                {parseResult.conflictCount}
              </div>
            </div>
            <div className="bg-amber-50 border border-amber-300 rounded-lg p-3">
              <div className="text-xs font-bold text-amber-900">Format / Data Error</div>
              <div className="font-mono-tabular text-2xl font-bold text-amber-950">
                {parseResult.errorCount}
              </div>
            </div>
          </div>

          {/* Filter Pills */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: `Semua (${parseResult.rows.length})` },
                { id: 'valid', label: `Valid (${parseResult.validCount})` },
                {
                  id: 'issue',
                  label: `Bermasalah / Bentrok (${parseResult.conflictCount + parseResult.errorCount})`,
                },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setPreviewFilter(f.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-bold border transition-colors cursor-pointer ${
                  previewFilter === f.id
                    ? 'bg-[#0F172A] border-[#0F172A] text-white'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Detailed Conflict Report */}
          {allConflictIssues.length > 0 && (
            <div className="bg-rose-50 border-2 border-rose-300 rounded-xl p-4 space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-rose-900">
                <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
                <span>
                  Laporan Bentrok Dosen ({allConflictIssues.length} temuan — wajib diperbaiki)
                </span>
              </div>
              <ul className="space-y-1.5 text-xs sm:text-sm text-rose-950 list-disc pl-5 max-h-48 overflow-y-auto">
                {allConflictIssues.map((item, idx) => (
                  <li key={`${item.rowNumber}-${idx}`} className="leading-snug">
                    <strong className="font-mono-tabular">Baris {item.rowNumber}:</strong>{' '}
                    {item.issue.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Preview Table */}
          <div className="border border-slate-200 rounded-xl overflow-x-auto max-h-[420px] overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead className="sticky top-0 z-10 bg-[#0F172A] text-white">
                <tr>
                  <th className="py-2.5 px-3 font-bold whitespace-nowrap">Baris</th>
                  <th className="py-2.5 px-3 font-bold whitespace-nowrap">Status</th>
                  <th className="py-2.5 px-3 font-bold whitespace-nowrap">Mahasiswa</th>
                  <th className="py-2.5 px-3 font-bold whitespace-nowrap">Sidang</th>
                  <th className="py-2.5 px-3 font-bold whitespace-nowrap">Tanggal &amp; Jam</th>
                  <th className="py-2.5 px-3 font-bold whitespace-nowrap">Ruang &amp; Panitera</th>
                  <th className="py-2.5 px-3 font-bold whitespace-nowrap">Dewan Penguji &amp; Pembimbing</th>
                  <th className="py-2.5 px-3 font-bold min-w-[240px]">Keterangan / Validasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-6 px-4 text-center text-slate-500">
                      Tidak ada baris pada filter ini.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row) => {
                    const rowBg =
                      row.status === 'valid'
                        ? 'bg-emerald-50/40'
                        : row.status === 'conflict'
                          ? 'bg-rose-50/60'
                          : 'bg-amber-50/60';
                    const hasOverlap = row.conflicts.some((c) => c.type === 'overlap');
                    const hasDup = row.conflicts.some((c) => c.type === 'duplicate_in_row');
                    return (
                      <tr key={row.rowNumber} className={`${rowBg} align-top`}>
                        <td className="py-2.5 px-3 font-mono-tabular font-bold text-slate-700">
                          {row.rowNumber}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {row.status === 'valid' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-900 border border-emerald-300">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Valid
                            </span>
                          )}
                          {row.status === 'conflict' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-900 border border-rose-300">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              {hasOverlap
                                ? 'Bentrok Jam'
                                : hasDup
                                  ? 'Dosen Ganda'
                                  : 'Buffer < 20 Mnt'}
                            </span>
                          )}
                          {row.status === 'error' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-950 border border-amber-300">
                              <XCircle className="w-3.5 h-3.5" />
                              Bermasalah
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-[#0F172A]">{row.rawName || '-'}</div>
                          <div className="font-mono-tabular text-xs text-slate-600">
                            {row.rawNim || '-'}
                            {row.rawKelas ? ` · ${row.rawKelas}` : ''}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap text-slate-800">
                          {row.payload ? formatShortExamType(row.payload.examType) : row.rawExamType || '-'}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="font-semibold text-[#0F172A]">
                            {row.payload ? formatIndonesianDate(row.payload.date) : row.rawDate || '-'}
                          </div>
                          <div className="font-mono-tabular text-xs text-slate-700">
                            {row.payload
                              ? row.payload.timeLabel
                              : `${row.rawStartTime || '?'} - ${row.rawEndTime || '?'}`}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-800">{row.rawRoom || '-'}</div>
                          <div className="text-xs text-slate-600">
                            Panitera: {row.payload?.paniteraName ?? (row.rawPanitera || '-')}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-xs leading-relaxed text-slate-700">
                          <div>
                            <strong>K:</strong> {row.payload?.ketuaPengujiName ?? (row.rawKetua || '-')}
                          </div>
                          <div>
                            <strong>P1:</strong> {row.payload?.penguji1Name ?? (row.rawPenguji1 || '-')}
                          </div>
                          <div>
                            <strong>P2:</strong> {row.payload?.penguji2Name ?? (row.rawPenguji2 || '-')}
                          </div>
                          <div>
                            <strong>Pemb:</strong>{' '}
                            {row.payload
                              ? [row.payload.pembimbing1Name, row.payload.pembimbing2Name]
                                  .filter((n) => n && n !== '-')
                                  .join('; ') || '-'
                              : row.rawPembimbing || '-'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-xs leading-snug">
                          {row.status === 'valid' ? (
                            <span className="text-emerald-800 font-semibold">
                              Siap diterapkan tanpa bentrok.
                            </span>
                          ) : (
                            <ul className="space-y-1 list-disc pl-4">
                              {row.errors.map((err, i) => (
                                <li key={`e-${i}`} className="text-amber-950 font-semibold">
                                  {err}
                                </li>
                              ))}
                              {row.conflicts.map((cf, i) => (
                                <li key={`c-${i}`} className="text-rose-900 font-semibold">
                                  {cf.message}
                                </li>
                              ))}
                            </ul>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
