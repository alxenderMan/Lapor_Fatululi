import React, { useState } from 'react';
import { ChevronDown, LogOut, Search, UserCheck } from 'lucide-react';
import { ActiveOfficerSession, CitizenTab, ScreenView } from '../constants/kelurahanData.ts';

interface PublicHeaderProps {
  activeScreen: ScreenView;
  citizenTab: CitizenTab;
  totalComplaintsCount: number;
  officerSession: ActiveOfficerSession | null;
  onNavigateHome: () => void;
  onScrollToWorkspace: (tab: CitizenTab) => void;
  onScrollToSyarat: () => void;
  onScrollToPerlindungan: () => void;
  onOpenPortalPetugas: () => void;
  onLogout: () => void;
}

export const PublicHeader: React.FC<PublicHeaderProps> = ({
  activeScreen,
  citizenTab,
  totalComplaintsCount,
  officerSession,
  onNavigateHome,
  onScrollToWorkspace,
  onScrollToSyarat,
  onScrollToPerlindungan,
  onOpenPortalPetugas,
  onLogout,
}) => {
  const [isPublicMenuOpen, setIsPublicMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-xs border-b border-neutral-200">
      <div className="max-w-7xl mx-auto px-6 h-18 flex items-center justify-between gap-6">
        <button
          type="button"
          onClick={onNavigateHome}
          className="flex flex-col text-left cursor-pointer shrink-0"
        >
          <span className="text-xl sm:text-2xl font-black tracking-tight leading-none text-neutral-950 flex items-center whitespace-nowrap">
            <span>LAPOR</span>
            <span className="text-[#E11D2E] ml-1.5">FATULULI</span>
          </span>
          <span className="text-[11px] font-medium text-neutral-500 mt-1 whitespace-nowrap">
            Kelurahan Fatululi · Kota Kupang
          </span>
        </button>

        <div className="flex items-center gap-3 sm:gap-5">
          <nav className="hidden lg:flex items-center gap-6">
            <button
              type="button"
              onClick={() => onScrollToWorkspace('buat_laporan')}
              className={`text-xs font-semibold tracking-wide transition-colors cursor-pointer whitespace-nowrap shrink-0 pb-0.5 border-b-2 ${
                activeScreen === 'portal_warga' && citizenTab === 'buat_laporan'
                  ? 'text-[#E11D2E] border-[#E11D2E]'
                  : 'text-neutral-700 border-transparent hover:text-neutral-950 hover:border-neutral-300'
              }`}
            >
              Buat Pengaduan
            </button>

            <button
              type="button"
              onClick={() => onScrollToWorkspace('lacak_status')}
              className={`text-xs font-semibold tracking-wide transition-colors cursor-pointer whitespace-nowrap shrink-0 pb-0.5 border-b-2 ${
                activeScreen === 'portal_warga' && citizenTab === 'lacak_status'
                  ? 'text-[#E11D2E] border-[#E11D2E]'
                  : 'text-neutral-700 border-transparent hover:text-neutral-950 hover:border-neutral-300'
              }`}
            >
              Lacak Status ({totalComplaintsCount})
            </button>

            <button
              type="button"
              onClick={() => onScrollToWorkspace('aduan_subsidi')}
              className={`text-xs font-semibold tracking-wide transition-colors cursor-pointer whitespace-nowrap shrink-0 pb-0.5 border-b-2 ${
                activeScreen === 'portal_warga' && citizenTab === 'aduan_subsidi'
                  ? 'text-[#E11D2E] border-[#E11D2E]'
                  : 'text-neutral-700 border-transparent hover:text-neutral-950 hover:border-neutral-300'
              }`}
            >
              Subsidi Minyak
            </button>

            <button
              type="button"
              onClick={onScrollToSyarat}
              className="text-xs font-semibold tracking-wide text-neutral-700 hover:text-neutral-950 border-b-2 border-transparent hover:border-neutral-300 pb-0.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Syarat &amp; Pos QR
            </button>

            <button
              type="button"
              onClick={onScrollToPerlindungan}
              className="text-xs font-semibold tracking-wide text-neutral-700 hover:text-neutral-950 border-b-2 border-transparent hover:border-neutral-300 pb-0.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Perlindungan
            </button>
          </nav>

          <button
            type="button"
            onClick={() => onScrollToWorkspace('lacak_status')}
            title="Cari & Lacak Nomor Tiket Pengaduan"
            className="p-2 text-neutral-700 hover:text-[#E11D2E] transition-colors cursor-pointer shrink-0"
          >
            <Search className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onOpenPortalPetugas}
            className="px-4 py-2 rounded-sm bg-[#E11D2E] hover:bg-red-700 text-white font-bold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>{officerSession ? 'Dashboard Admin' : 'Portal Petugas'}</span>
          </button>

          <div className="relative flex flex-col items-end lg:hidden">
            <button
              type="button"
              onClick={() => setIsPublicMenuOpen((prev) => !prev)}
              className="px-3 py-2 rounded-sm bg-[#1A1A1D] hover:bg-[#262629] text-white font-bold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Menu</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-white transition-transform duration-200 ${
                  isPublicMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {isPublicMenuOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setIsPublicMenuOpen(false)} />
                <div className="absolute right-0 top-full mt-2 z-40 w-56 bg-[#111113] p-2 rounded-sm border border-neutral-800 shadow-xl flex flex-col gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsPublicMenuOpen(false);
                      onScrollToWorkspace('buat_laporan');
                    }}
                    className={`w-full text-left px-3.5 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                      activeScreen === 'portal_warga' && citizenTab === 'buat_laporan'
                        ? 'bg-[#E11D2E] text-white'
                        : 'text-neutral-200 hover:bg-neutral-800'
                    }`}
                  >
                    Buat Pengaduan Baru
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsPublicMenuOpen(false);
                      onScrollToWorkspace('lacak_status');
                    }}
                    className={`w-full text-left px-3.5 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                      activeScreen === 'portal_warga' && citizenTab === 'lacak_status'
                        ? 'bg-[#E11D2E] text-white'
                        : 'text-neutral-200 hover:bg-neutral-800'
                    }`}
                  >
                    Lacak Status Tiket
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsPublicMenuOpen(false);
                      onScrollToWorkspace('aduan_subsidi');
                    }}
                    className={`w-full text-left px-3.5 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                      activeScreen === 'portal_warga' && citizenTab === 'aduan_subsidi'
                        ? 'bg-[#E11D2E] text-white'
                        : 'text-neutral-200 hover:bg-neutral-800'
                    }`}
                  >
                    Aduan Subsidi Minyak
                  </button>

                  <div className="my-1 border-t border-neutral-800" />

                  {officerSession ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setIsPublicMenuOpen(false);
                          onOpenPortalPetugas();
                        }}
                        className="w-full text-left px-3.5 py-2.5 text-xs font-semibold bg-neutral-800 text-amber-400 hover:bg-neutral-700 transition-colors cursor-pointer"
                      >
                        Dashboard ({officerSession.jabatan})
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsPublicMenuOpen(false);
                          onLogout();
                        }}
                        className="w-full text-left px-3.5 py-2.5 text-xs font-semibold bg-red-950/90 text-red-200 hover:bg-red-900 inline-flex items-center justify-between transition-colors cursor-pointer"
                      >
                        <span>Keluar</span>
                        <LogOut className="w-3.5 h-3.5 text-red-300" />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setIsPublicMenuOpen(false);
                        onOpenPortalPetugas();
                      }}
                      className={`w-full text-left px-3.5 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                        activeScreen === 'login_aparat'
                          ? 'bg-[#E11D2E] text-white'
                          : 'text-neutral-200 hover:bg-neutral-800'
                      }`}
                    >
                      Masuk Portal Petugas
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
