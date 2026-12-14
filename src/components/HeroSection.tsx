import React from 'react';
import { ArrowLeft, ArrowRight, Globe, Home, Mail, PhoneCall } from 'lucide-react';
import { CATEGORY_CARDS, CitizenTab } from '../constants/kelurahanData.ts';
import { ComplaintStats } from '../types/complaint.ts';

interface HeroSectionProps {
  stats: ComplaintStats;
  statsError: string | null;
  searchInput: string;
  onChangeSearchInput: (val: string) => void;
  onSubmitSearch: (e: React.FormEvent) => void;
  heroCardIndex: number;
  onChangeHeroCardIndex: React.Dispatch<React.SetStateAction<number>>;
  formCategory: string;
  onSelectCategoryCard: (categoryId: string, index: number) => void;
  onScrollToWorkspace: (tab: CitizenTab) => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  stats,
  statsError,
  searchInput,
  onChangeSearchInput,
  onSubmitSearch,
  heroCardIndex,
  onChangeHeroCardIndex,
  formCategory,
  onSelectCategoryCard,
  onScrollToWorkspace,
}) => {
  return (
    <section className="relative bg-[#0B0B0C] bg-[url('/assets/aistudio/e2242443-c928-4f03-8ccf-bab2090bd40c_ff52c204.jpg')] bg-cover bg-center bg-no-repeat text-white overflow-hidden border-b border-neutral-800">
      <div className="absolute inset-0 bg-gradient-to-r from-[#0B0B0C]/85 via-[#0B0B0C]/70 to-[#0B0B0C]/75 pointer-events-none" />

      <div className="relative max-w-7xl mx-auto px-6 pt-10 pb-14">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold mb-6">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="text-[#E11D2E] hover:opacity-80 inline-flex items-center gap-1 cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" />
          </button>
          <span className="text-neutral-500">|</span>
          <span className="text-neutral-200">Layanan</span>
          <span className="text-neutral-500">|</span>
          <span className="text-[#E11D2E]">
            Sistem Layanan Pengaduan &amp; Aspirasi Masyarakat Kelurahan Fatululi
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-7 space-y-5">
            <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-[1.12]">
              <span>Sekilas Layanan </span>
              <span className="text-[#E11D2E]">Pengaduan Masyarakat</span>
            </h1>

            <p className="text-sm sm:text-base text-neutral-200 leading-relaxed max-w-2xl font-normal">
              Pemerintah Kelurahan Fatululi (Kecamatan Oebobo, Kota Kupang) menyediakan saluran
              pengaduan publik bagi warga untuk melaporkan permasalahan lingkungan, ketertiban
              umum, distribusi minyak tanah subsidi, maupun kondisi darurat secara transparan dan
              terkoordinasi bersama RT/RW setempat.
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-6 text-xs">
              <div>
                <span className="text-2xl font-black text-white tabular-nums block">
                  {statsError ? '—' : stats.total}
                </span>
                <span className="text-neutral-400">Laporan Teregistrasi</span>
              </div>
              <div className="h-8 w-px bg-neutral-700" />
              <div>
                <span className="text-2xl font-black text-[#E11D2E] tabular-nums block">
                  {statsError ? '—' : stats.inProgress}
                </span>
                <span className="text-neutral-400">Sedang Ditindaklanjuti</span>
              </div>
              <div className="h-8 w-px bg-neutral-700" />
              <div>
                <span className="text-2xl font-black text-white tabular-nums block">
                  {statsError ? '—' : stats.resolved}
                </span>
                <span className="text-neutral-400">Selesai &amp; Diarsipkan</span>
              </div>
            </div>

            {statsError && (
              <div className="text-xs text-red-300 font-semibold">
                Peringatan: {statsError}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 flex lg:justify-end">
            <div className="w-full max-w-md border border-neutral-600/80 bg-[#121214]/90 p-6 sm:p-7">
              <h2 className="text-base font-extrabold text-white tracking-tight mb-5">
                Saluran Resmi &amp; Pelacakan Tiket
              </h2>

              <div className="space-y-3.5 text-xs sm:text-sm">
                <div className="flex items-center gap-3">
                  <Globe className="w-4 h-4 text-[#E11D2E] shrink-0" />
                  <button
                    type="button"
                    onClick={() => onScrollToWorkspace('buat_laporan')}
                    className="text-neutral-100 hover:text-[#E11D2E] hover:underline font-medium text-left truncate cursor-pointer"
                  >
                    Portal Pengaduan Daring Kelurahan Fatululi
                  </button>
                </div>

                <div className="flex items-center gap-3">
                  <PhoneCall className="w-4 h-4 text-[#E11D2E] shrink-0" />
                  <span className="text-white font-bold">
                    112 (Call Center Darurat Kota Kupang)
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <Mail className="w-4 h-4 text-[#E11D2E] shrink-0" />
                  <span className="text-neutral-300">
                    pengaduan@fatululi.kupangkota.go.id
                  </span>
                </div>
              </div>

              <div className="mt-5 pt-5 border-t border-neutral-800">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-300 mb-2">
                  Lacak Cepat Nomor Tiket / NIK
                </label>
                <form onSubmit={onSubmitSearch} noValidate className="flex gap-2">
                  <input
                    type="text"
                    value={searchInput}
                    onChange={(e) => onChangeSearchInput(e.target.value)}
                    placeholder="Nomor tiket (#FTL-...) atau 16 digit NIK"
                    className="flex-1 bg-[#1F1F23] border border-neutral-700 text-white px-3.5 py-2.5 text-xs font-semibold placeholder:text-neutral-500 focus:outline-none focus:border-[#E11D2E]"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2.5 bg-[#E11D2E] hover:bg-red-700 text-white font-bold text-xs shrink-0 transition-colors cursor-pointer"
                  >
                    Cek Status
                  </button>
                </form>

                <p className="mt-2.5 text-[11px] text-neutral-400 leading-relaxed">
                  Untuk menjaga kerahasiaan pelapor, status hanya ditampilkan sesuai nomor tiket atau
                  16 digit NIK KTP Anda.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-8 mb-5 flex items-center gap-3">
          <button
            type="button"
            onClick={() =>
              onChangeHeroCardIndex((prev) => (prev === 0 ? CATEGORY_CARDS.length - 1 : prev - 1))
            }
            title="Kategori Sebelumnya"
            className="w-10 h-10 rounded-full bg-[#1C1C1F] hover:bg-[#262629] border border-neutral-700 text-[#E11D2E] flex items-center justify-center transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onChangeHeroCardIndex((prev) => (prev + 1) % CATEGORY_CARDS.length)}
            title="Kategori Berikutnya"
            className="w-10 h-10 rounded-full bg-[#1C1C1F] hover:bg-[#262629] border border-neutral-700 text-[#E11D2E] flex items-center justify-center transition-colors cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <span className="text-xs text-neutral-300 ml-1">
            Klik kartu kategori di bawah untuk langsung mengisi laporan:
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {CATEGORY_CARDS.map((card, idx) => {
            const isHighlighted = heroCardIndex === idx || formCategory === card.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onSelectCategoryCard(card.id, idx)}
                className={`text-left bg-[#262629] hover:bg-[#2E2E32] p-6 transition-all cursor-pointer flex flex-col justify-between border-t-2 ${
                  isHighlighted ? 'border-[#E11D2E]' : 'border-transparent'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span className="text-sm font-extrabold text-white">{card.title}</span>
                    <span className="text-[11px] font-bold text-[#E11D2E]">0{idx + 1}</span>
                  </div>
                  <p className="text-xs text-neutral-300 leading-relaxed font-normal">
                    {card.desc}
                  </p>
                </div>
                <div className="mt-4 pt-3 border-t border-neutral-700/60 flex items-center justify-between text-[11px] font-bold text-[#E11D2E]">
                  <span>Pilih &amp; Buat Laporan</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
