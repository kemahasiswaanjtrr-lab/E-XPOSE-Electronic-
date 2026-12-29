import { useState } from 'react';
import { ArrowLeft, ChevronRight, Construction, MapPin } from 'lucide-react';
import {
  D3CampusLocation,
  D3_LOCATION_MODULES,
  PROGRAM_MODULES,
} from '../data/programIsolation';

interface D3UnderDevelopmentViewProps {
  onBack: () => void;
}

const D3_LOCATIONS_ORDER: D3CampusLocation[] = ['semarang', 'purwokerto'];

/**
 * Modul tampilan terisolasi untuk jenjang Amd. Kes(Rad) (D III).
 * Sengaja dipisahkan dari seluruh state, penyimpanan, dan alur kerja S.Tr.Rad (D IV).
 * Latar belakang foto gedung radiologi & tema global Nusantara-Radiologi disediakan
 * seragam oleh shell induk tanpa mengubah isolasi data D III.
 */
export function D3UnderDevelopmentView({ onBack }: D3UnderDevelopmentViewProps) {
  const [selectedLocation, setSelectedLocation] = useState<D3CampusLocation | null>(null);

  if (selectedLocation !== null) {
    const locationMeta = D3_LOCATION_MODULES[selectedLocation];

    return (
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-12">
        <div className="relative z-10 max-w-lg w-full bg-white/95 backdrop-blur-[2px] border border-emerald-200/80 rounded-2xl overflow-hidden shadow-sm">
          <div className="nusantara-border-ribbon w-full" aria-hidden="true" />
          <div className="p-8 sm:p-10 text-center space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm font-bold">
              <MapPin className="w-4 h-4 text-[#059669] shrink-0" />
              <span>{locationMeta.fullLabel}</span>
            </div>

            <div className="mx-auto w-14 h-14 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-center text-[#0284C7]">
              <Construction className="w-7 h-7" />
            </div>

            <div className="space-y-2">
              <h2 className="text-2xl sm:text-3xl font-bold text-[#0F172A]">
                Dalam Pengembangan
              </h2>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                Modul D III wilayah <strong>{locationMeta.label}</strong> sedang dipersiapkan dengan struktur data terpisah untuk Admin, Penguji, Pembimbing, dan Mahasiswa.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setSelectedLocation(null)}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm sm:text-base font-bold transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Kembali ke Pilihan Lokasi</span>
              </button>

              <button
                type="button"
                onClick={onBack}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-lg bg-white hover:bg-emerald-50/70 border border-slate-300 text-[#0F172A] text-sm sm:text-base font-bold transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Kembali ke Pilihan Jenjang</span>
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-12">
      <div className="relative z-10 max-w-2xl w-full bg-white/95 backdrop-blur-[2px] border border-sky-200/80 rounded-2xl overflow-hidden shadow-sm">
        <div className="nusantara-border-ribbon w-full" aria-hidden="true" />
        <div className="p-6 sm:p-10 space-y-7">
          <div className="text-center space-y-2.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm font-bold">
              <span>{PROGRAM_MODULES.D3.label}</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#0F172A]">
              Pilih Lokasi Kampus
            </h2>
            <p className="text-sm sm:text-base text-slate-600 max-w-lg mx-auto">
              Pilih lokasi penyelenggaraan D III untuk mengakses ruang layanan sesuai kampus masing-masing.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
            {D3_LOCATIONS_ORDER.map((locKey) => {
              const loc = D3_LOCATION_MODULES[locKey];
              return (
                <button
                  key={loc.location}
                  type="button"
                  onClick={() => setSelectedLocation(loc.location)}
                  className="group text-left bg-emerald-50/75 hover:bg-emerald-100/75 border-2 border-emerald-200 hover:border-[#059669] rounded-xl p-5 sm:p-6 transition-all duration-150 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-200 cursor-pointer flex flex-col justify-between gap-4 min-h-[144px]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="w-11 h-11 rounded-xl bg-[#059669] group-hover:bg-[#047857] text-white flex items-center justify-center shrink-0 shadow-xs transition-colors">
                      <MapPin className="w-5 h-5" />
                    </div>
                    <ChevronRight className="w-5 h-5 text-emerald-600 group-hover:text-[#047857] group-hover:translate-x-0.5 transition-all shrink-0 mt-1" />
                  </div>

                  <div>
                    <div className="text-xl font-bold text-[#0F172A] group-hover:text-emerald-950">
                      {loc.label}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-snug">
                      {loc.campusTitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="pt-2 border-t border-slate-200 flex justify-center">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-lg bg-[#0C354D] hover:bg-[#0284C7] text-white text-sm sm:text-base font-bold transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>Kembali ke Pilihan Jenjang</span>
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
