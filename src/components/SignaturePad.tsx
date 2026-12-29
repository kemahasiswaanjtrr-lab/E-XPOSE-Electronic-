import React, { useEffect, useRef, useState } from 'react';
import { Check, Eraser, Lock, PenTool, ShieldCheck, Upload } from 'lucide-react';
import { useExam } from '../context/ExamContext';
import { SignatureMode } from '../types/exam';

const MAX_SIG_BYTES = 2 * 1024 * 1024; // 2 MB

interface SignaturePadProps {
  formKey?: string;
  signerName: string;
  signerNip: string;
  signed: boolean;
  signatureMode: SignatureMode;
  signatureDataUrl: string | null;
  readOnly?: boolean;
  onChange: (payload: {
    signed: boolean;
    signatureMode: SignatureMode;
    signatureDataUrl: string | null;
  }) => void;
}

export function SignaturePad({
  formKey = 'default',
  signerName,
  signerNip,
  signed,
  signatureMode,
  signatureDataUrl,
  readOnly = false,
  onChange,
}: SignaturePadProps) {
  const { authSession, userSignatures, saveUserSignature, showToast } = useExam();

  const isAuthorizedSigner =
    !authSession || authSession.isAdmin || authSession.identifier === signerNip;
  const effectiveReadOnly = readOnly || !isAuthorizedSigner;

  const savedUserSig = userSignatures[signerNip];

  const [activeTab, setActiveTab] = useState<'upload' | 'draw'>(
    signatureMode === 'draw' ? 'draw' : 'upload'
  );
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [autoLoadedNotice, setAutoLoadedNotice] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const suppressAutoLoadRef = useRef(false);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [isDrawing, setIsDrawing] = useState(false);
  const [hasStrokes, setHasStrokes] = useState(false);

  // Reset suppress flag when switching exam/slot/signer
  useEffect(() => {
    suppressAutoLoadRef.current = false;
    setAutoLoadedNotice(false);
    setUploadError(null);
  }, [formKey, signerNip]);

  // Sync active tab with existing mode
  useEffect(() => {
    if (signatureMode === 'draw') {
      setActiveTab('draw');
    } else if (signatureMode === 'upload') {
      setActiveTab('upload');
    }
  }, [signatureMode]);

  // Automatically load saved signature belonging to this signer account if current form is unsigned
  useEffect(() => {
    if (effectiveReadOnly) return;
    if (signed && signatureDataUrl) return;
    if (suppressAutoLoadRef.current) return;
    if (!savedUserSig) return;

    onChangeRef.current({
      signed: true,
      signatureMode: savedUserSig.signatureMode,
      signatureDataUrl: savedUserSig.signatureDataUrl,
    });
    setActiveTab(savedUserSig.signatureMode);
    setAutoLoadedNotice(true);
  }, [effectiveReadOnly, signed, signatureDataUrl, savedUserSig, formKey, signerNip]);

  // Initialize drawing canvas
  useEffect(() => {
    if (effectiveReadOnly || activeTab !== 'draw') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }, [activeTab, effectiveReadOnly]);

  const getPointerPos = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    if ('touches' in e && e.touches.length > 0) {
      return {
        x: (e.touches[0].clientX - rect.left) * scaleX,
        y: (e.touches[0].clientY - rect.top) * scaleY,
      };
    }
    const mouseEvt = e as React.MouseEvent<HTMLCanvasElement>;
    return {
      x: (mouseEvt.clientX - rect.left) * scaleX,
      y: (mouseEvt.clientY - rect.top) * scaleY,
    };
  };

  const handleStartDraw = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    if (effectiveReadOnly) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPointerPos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
    setHasStrokes(true);
  };

  const handleMoveDraw = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    if (effectiveReadOnly || !isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPointerPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handleEndDraw = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
  };

  const clearCanvas = () => {
    if (effectiveReadOnly) return;
    suppressAutoLoadRef.current = true;
    setAutoLoadedNotice(false);
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
    }
    setHasStrokes(false);
    onChange({ signed: false, signatureMode: null, signatureDataUrl: null });
  };

  const applyCanvasSignature = () => {
    if (effectiveReadOnly) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const ok = saveUserSignature(signerNip, signerName, 'draw', dataUrl);
    if (!ok) return;
    suppressAutoLoadRef.current = false;
    setAutoLoadedNotice(false);
    setUploadError(null);
    onChange({
      signed: true,
      signatureMode: 'draw',
      signatureDataUrl: dataUrl,
    });
    showToast(
      'Tanda Tangan Tersimpan ke Akun Anda',
      'Goresan TTD Anda berhasil disimpan dan akan otomatis muncul pada form TTD berikutnya.'
    );
  };

  const handleSignatureFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (effectiveReadOnly) return;
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setUploadError(
        'Format file tidak didukung. Unggah gambar tanda tangan berformat PNG, JPG, atau WEBP.'
      );
      showToast(
        'Format TTD Tidak Valid',
        'Silakan pilih file gambar (.png / .jpg) tanda tangan Anda.',
        'warning'
      );
      e.target.value = '';
      return;
    }

    if (file.size > MAX_SIG_BYTES) {
      setUploadError('Ukuran file gambar tanda tangan maksimal 2 MB.');
      showToast(
        'Ukuran File TTD Terlalu Besar',
        'Gunakan file gambar tanda tangan dengan ukuran maksimal 2 MB.',
        'warning'
      );
      e.target.value = '';
      return;
    }

    setUploadError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : null;
      if (!dataUrl) return;
      const ok = saveUserSignature(signerNip, signerName, 'upload', dataUrl);
      if (!ok) return;
      suppressAutoLoadRef.current = false;
      setAutoLoadedNotice(false);
      onChange({
        signed: true,
        signatureMode: 'upload',
        signatureDataUrl: dataUrl,
      });
      showToast(
        'Gambar TTD Berhasil Diunggah',
        'TTD Anda telah disimpan pada akun dan akan dimuat otomatis untuk pengisian berikutnya.'
      );
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  if (effectiveReadOnly) {
    return (
      <div className="border border-slate-300 rounded-xl bg-slate-100/80 p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h4 className="text-base font-bold text-[#0F172A]">
              Status Tanda Tangan Digital (Hanya Lihat)
            </h4>
            <p className="text-sm text-slate-600">
              Pemilik akun TTD: <span className="font-semibold text-[#0F172A]">{signerName}</span> (NIP.{' '}
              <span className="font-mono-tabular">{signerNip}</span>)
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-sm font-bold shrink-0 ${
              signed
                ? 'bg-emerald-100 border-emerald-300 text-emerald-900'
                : 'bg-amber-50 border-amber-300 text-amber-900'
            }`}
          >
            {signed ? 'Sudah Ditandatangani' : 'Belum Ditandatangani'}
          </span>
        </div>

        {!isAuthorizedSigner && !readOnly && (
          <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-50 border border-amber-300 text-sm font-semibold text-amber-950">
            <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              Anda tidak diperkenankan memilih atau mengubah TTD milik akun lain. Setiap pengguna hanya dapat menggunakan TTD akunnya sendiri.
            </span>
          </div>
        )}

        {signed && signatureDataUrl && (
          <div className="pt-3 border-t border-slate-300 flex flex-col sm:flex-row sm:items-center gap-3">
            <span className="text-sm font-bold text-[#0F172A]">TTD Terpasang:</span>
            <img
              src={signatureDataUrl}
              alt={`Tanda tangan ${signerName}`}
              className="h-16 bg-white border border-slate-300 rounded px-2 py-1 object-contain"
            />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="border border-slate-300 rounded-xl bg-[#F8FAFC] p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h4 className="text-base font-bold text-[#0F172A]">
            Tanda Tangan Digital Pengesahan
          </h4>
          <p className="text-sm text-slate-600">
            TTD khusus akun: <span className="font-semibold text-[#0F172A]">{signerName}</span> (NIP.{' '}
            <span className="font-mono-tabular">{signerNip}</span>)
          </p>
        </div>

        {signed && (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-100 border border-emerald-300 text-emerald-900 text-sm font-bold shrink-0">
            <Check className="w-4 h-4 shrink-0" />
            <span>Tanda Tangan Tersimpan</span>
          </div>
        )}
      </div>

      {autoLoadedNotice && savedUserSig && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-950 text-sm font-semibold">
          <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
          <span>
            TTD tersimpan akun Anda dimuat otomatis (terakhir diperbarui {savedUserSig.updatedAt}). Anda dapat langsung menggunakannya atau menggantinya via <strong>Unggah TTD</strong> atau <strong>Gambar TTD</strong>.
          </span>
        </div>
      )}

      {/* 2 Metode TTD: Unggah TTD vs Gambar TTD */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1.5 bg-slate-200/80 rounded-lg">
        <button
          type="button"
          onClick={() => setActiveTab('upload')}
          className={`flex items-center justify-center gap-2 px-4 py-3 min-h-[46px] rounded-md text-base font-bold transition-colors cursor-pointer ${
            activeTab === 'upload'
              ? 'bg-white text-[#0F172A] shadow-xs border border-slate-300'
              : 'text-slate-700 hover:text-[#0F172A]'
          }`}
        >
          <Upload className="w-5 h-5 text-[#0284C7] shrink-0" />
          <span>Unggah TTD</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('draw')}
          className={`flex items-center justify-center gap-2 px-4 py-3 min-h-[46px] rounded-md text-base font-bold transition-colors cursor-pointer ${
            activeTab === 'draw'
              ? 'bg-white text-[#0F172A] shadow-xs border border-slate-300'
              : 'text-slate-700 hover:text-[#0F172A]'
          }`}
        >
          <PenTool className="w-5 h-5 text-[#0284C7] shrink-0" />
          <span>Gambar TTD</span>
        </button>
      </div>

      {activeTab === 'upload' ? (
        <div className="space-y-3">
          <p className="text-sm text-slate-700">
            Unggah file gambar tanda tangan Anda sendiri (.png / .jpg · Maks. 2 MB). TTD yang diunggah otomatis tersimpan ke akun Anda.
          </p>

          <input
            ref={uploadInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleSignatureFileChange}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => uploadInputRef.current?.click()}
            className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3.5 min-h-[48px] rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-base font-bold transition-colors cursor-pointer"
          >
            <Upload className="w-5 h-5 shrink-0" />
            <span>
              {signed && signatureDataUrl
                ? 'Ganti File Gambar TTD (.png / .jpg)'
                : 'Pilih File Gambar TTD (.png / .jpg)'}
            </span>
          </button>

          {uploadError && (
            <p role="alert" className="text-sm font-bold text-rose-700">
              {uploadError}
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-slate-700">
            Goreskan tanda tangan Anda pada kotak putih di bawah menggunakan mouse atau jari, lalu klik <strong>Simpan Goresan TTD</strong>:
          </p>
          <div className="bg-white border-2 border-dashed border-slate-400 rounded-lg overflow-hidden">
            <canvas
              ref={canvasRef}
              width={560}
              height={170}
              onMouseDown={handleStartDraw}
              onMouseMove={handleMoveDraw}
              onMouseUp={handleEndDraw}
              onMouseLeave={handleEndDraw}
              onTouchStart={handleStartDraw}
              onTouchMove={handleMoveDraw}
              onTouchEnd={handleEndDraw}
              className="w-full h-44 touch-none cursor-crosshair block"
            />
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={clearCanvas}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[46px] rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-[#0F172A] text-base font-bold transition-colors cursor-pointer"
            >
              <Eraser className="w-5 h-5 shrink-0" />
              <span>Hapus &amp; Ulangi</span>
            </button>
            <button
              type="button"
              disabled={!hasStrokes}
              onClick={applyCanvasSignature}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[46px] rounded-lg bg-[#0284C7] hover:bg-[#0369A1] disabled:bg-slate-300 disabled:text-slate-600 text-white text-base font-bold transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              <Check className="w-5 h-5 shrink-0" />
              <span>Simpan Goresan TTD</span>
            </button>
          </div>
        </div>
      )}

      {signed && signatureDataUrl && (
        <div className="pt-4 border-t border-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <span className="text-sm font-bold text-[#0F172A]">TTD Terpasang di Dokumen:</span>
            <img
              src={signatureDataUrl}
              alt={`Tanda tangan ${signerName}`}
              className="h-16 bg-white border border-slate-300 rounded px-2 py-1 object-contain"
            />
          </div>
          <span className="text-xs font-semibold text-slate-600">
            Metode:{' '}
            {signatureMode === 'upload'
              ? 'Unggah TTD'
              : signatureMode === 'draw'
                ? 'Gambar TTD'
                : 'Tersimpan'}
          </span>
        </div>
      )}
    </div>
  );
}
