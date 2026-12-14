import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import { CheckCircle2 } from 'lucide-react';
import {
  AUTHORIZED_GOOGLE_EMAILS,
  ActiveOfficerSession,
  CitizenTab,
  ScreenView,
} from './constants/kelurahanData.ts';
import { ComplaintItem, ComplaintStats } from './types/complaint.ts';
import {
  exchangeFirebaseLogin,
  fetchComplaints,
  fetchComplaintStats,
  normalizeTicketQuery,
  saveComplaint,
  saveSubsidyComplaint,
} from './services/complaintService.ts';
import { PublicHeader } from './components/PublicHeader.tsx';
import { HeroSection } from './components/HeroSection.tsx';
import { CitizenWorkspace } from './components/CitizenWorkspace.tsx';
import { InfoAndFooter } from './components/InfoAndFooter.tsx';

const LoginScreen = lazy(() => import('./components/LoginScreen.tsx'));
const AdminDashboard = lazy(() => import('./components/AdminDashboard.tsx'));

export default function App() {
  const [activeScreen, setActiveScreen] = useState<ScreenView>('portal_warga');
  const [citizenTab, setCitizenTab] = useState<CitizenTab>('buat_laporan');
  const [openAccordion, setOpenAccordion] = useState<number | null>(1);
  const [heroCardIndex, setHeroCardIndex] = useState(0);

  const workspaceSectionRef = useRef<HTMLDivElement | null>(null);
  const syaratSectionRef = useRef<HTMLDivElement | null>(null);
  const perlindunganSectionRef = useRef<HTMLDivElement | null>(null);

  // Officer Session kept strictly in React memory (never persisted to localStorage/sessionStorage)
  const [officerSession, setOfficerSession] = useState<ActiveOfficerSession | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Public aggregate stats (total, inProgress, resolved)
  const [stats, setStats] = useState<ComplaintStats>({ total: 0, inProgress: 0, resolved: 0 });
  const [statsError, setStatsError] = useState<string | null>(null);

  // Citizen tracking state
  const [searchInput, setSearchInput] = useState('');
  const [loadingTrack, setLoadingTrack] = useState(false);
  const [trackedComplaint, setTrackedComplaint] = useState<ComplaintItem | null>(null);
  const [matchedTrackItems, setMatchedTrackItems] = useState<ComplaintItem[]>([]);
  const [trackSearchMessage, setTrackSearchMessage] = useState<{
    type: 'info' | 'error';
    text: string;
  } | null>(null);

  // Shared citizen form category & QR Pos RT state
  const [formCategory, setFormCategory] = useState('umum_lingkungan');
  const [formRt, setFormRt] = useState('012');
  const [formRw, setFormRw] = useState('004');
  const [qrSourcePost, setQrSourcePost] = useState('PORTAL-UTAMA');
  const [selectedQrPosRt, setSelectedQrPosRt] = useState('012');

  const [toastBanner, setToastBanner] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastBanner(msg);
    setTimeout(() => setToastBanner(null), 4000);
  }, []);

  const refreshStats = useCallback(async () => {
    try {
      const freshStats = await fetchComplaintStats();
      setStats(freshStats);
      setStatsError(null);
    } catch (err: any) {
      const msg = err.message || 'Database tidak tersedia, coba lagi.';
      setStatsError(msg);
      showToast(msg);
    }
  }, [showToast]);

  useEffect(() => {
    refreshStats();
  }, [refreshStats]);

  // Read ?pos=POS-RTXXX query param from neighborhood QR posters
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const posParam = (params.get('pos') || '').trim().toUpperCase();
    const match = posParam.match(/RT[-_ ]?(\d{1,3})/);
    if (match) {
      const rt = match[1].padStart(3, '0');
      const rtToRw: Record<string, string> = {
        '003': '001',
        '008': '003',
        '012': '004',
        '014': '005',
        '015': '005',
      };
      setSelectedQrPosRt(rt);
      setFormRt(rt);
      if (rtToRw[rt]) setFormRw(rtToRw[rt]);
      setQrSourcePost(`Barcode Pos RT ${rt}`);
      setActiveScreen('portal_warga');
      setCitizenTab('buat_laporan');
      setTimeout(() => {
        workspaceSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 150);
    }
  }, []);

  // Optional Firebase Google Login listener (loaded lazily when Portal Petugas is visited)
  useEffect(() => {
    if (activeScreen === 'portal_warga') return;
    let active = true;
    let unsub: (() => void) | undefined;

    (async () => {
      try {
        const [{ onAuthStateChanged, signOut }, { auth }] = await Promise.all([
          import('firebase/auth'),
          import('./lib/firebase.ts'),
        ]);
        if (!active) return;

        unsub = onAuthStateChanged(auth, async (user) => {
          if (!user) {
            setFirebaseUser(null);
            return;
          }
          const emailLower = (user.email || '').toLowerCase();
          const isWhitelisted =
            AUTHORIZED_GOOGLE_EMAILS.has(emailLower) ||
            emailLower.endsWith('@fatululi.kupangkota.go.id');

          if (!isWhitelisted) {
            await signOut(auth);
            setFirebaseUser(null);
            setOfficerSession(null);
            setLoginError(
              `Akses Ditolak: Email Google (${user.email}) tidak terdaftar sebagai Aparat Kelurahan Fatululi.`
            );
            return;
          }

          try {
            const idToken = await user.getIdToken();
            const account = await exchangeFirebaseLogin(idToken);
            setFirebaseUser(user);
            setOfficerSession({
              id: account.id,
              username: account.username,
              token: account.token,
              name: account.name,
              jabatan: account.jabatan,
              role: account.role,
              nipOrCode: account.nipOrCode,
              rtScope: account.rtScope,
            });
            setActiveScreen('admin_panel');
          } catch (err: any) {
            await signOut(auth);
            setFirebaseUser(null);
            setLoginError(err.message || 'Gagal memverifikasi login Google pada server.');
          }
        });
      } catch {
        // Ignore lazy firebase init failures when using standard NIP/username login
      }
    })();

    return () => {
      active = false;
      if (unsub) unsub();
    };
  }, [activeScreen]);

  const scrollToWorkspace = useCallback((targetTab?: CitizenTab) => {
    setActiveScreen('portal_warga');
    if (targetTab) setCitizenTab(targetTab);
    setTimeout(() => {
      workspaceSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }, []);

  const executeTrackLookup = useCallback(
    async (rawQuery: string, shouldScroll = true) => {
      const normalized = normalizeTicketQuery(rawQuery);
      setSearchInput(rawQuery.trim());
      setTrackSearchMessage(null);
      // Clear previous detail card immediately so stale data is never shown (M-10)
      setTrackedComplaint(null);
      setMatchedTrackItems([]);

      if (!normalized) {
        setTrackSearchMessage({
          type: 'error',
          text: 'Mohon masukkan Nomor Tiket (contoh: #FTL-202612-1234) atau 16 digit NIK KTP.',
        });
        setCitizenTab('lacak_status');
        return;
      }

      setLoadingTrack(true);
      try {
        const queriedItems = await fetchComplaints(normalized);
        await refreshStats();

        if (queriedItems.length > 0) {
          setTrackedComplaint(queriedItems[0]);
          setMatchedTrackItems(queriedItems);
          setTrackSearchMessage({
            type: 'info',
            text:
              queriedItems.length > 1
                ? `Ditemukan ${queriedItems.length} laporan pengaduan untuk pencarian "${normalized}". Menampilkan tiket #${queriedItems[0].ticketNumber}.`
                : `Laporan ditemukan: Menampilkan rincian perkembangan tiket #${queriedItems[0].ticketNumber}.`,
          });
          showToast(`Menampilkan status tiket #${queriedItems[0].ticketNumber}`);
        } else {
          setTrackSearchMessage({
            type: 'error',
            text: `Nomor Tiket atau NIK "${rawQuery.trim()}" tidak ditemukan. Pastikan nomor tiket atau 16 digit NIK sudah benar.`,
          });
          showToast(`Tiket / NIK "${rawQuery.trim()}" tidak ditemukan.`);
        }
      } catch (err: any) {
        const msg = err.message || 'Database tidak tersedia, coba lagi.';
        setTrackSearchMessage({ type: 'error', text: msg });
        showToast(msg);
      } finally {
        setLoadingTrack(false);
        setCitizenTab('lacak_status');
        if (shouldScroll) {
          scrollToWorkspace('lacak_status');
        }
      }
    },
    [refreshStats, scrollToWorkspace, showToast]
  );

  const handleSearchTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeTrackLookup(searchInput, true);
  };

  const handleRefreshTracked = async () => {
    await refreshStats();
    const activeQuery = trackedComplaint?.ticketNumber || searchInput;
    if (activeQuery.trim()) {
      await executeTrackLookup(activeQuery, false);
    } else {
      showToast('Statistik layanan pengaduan berhasil diperbarui.');
    }
  };

  const handleSubmitGeneralComplaint = async (payload: {
    nik: string;
    reporterName: string;
    reporterPhone: string;
    rtNumber: string;
    rwNumber: string;
    category: string;
    title: string;
    description: string;
    photoDataUrl: string;
    turnstileToken?: string;
  }) => {
    const subCatMap: Record<string, string> = {
      musibah_darurat: 'Musibah / Darurat',
      khusus_rahasia: 'Khusus / Sensitif',
      subsidi_minyak_tanah: 'Subsidi Minyak',
      umum_lingkungan: 'Umum / Batas Tanah',
    };

    try {
      const createdComplaint = await saveComplaint({
        nik: payload.nik,
        reporterName: payload.reporterName,
        reporterPhone: payload.reporterPhone,
        rtNumber: payload.rtNumber,
        rwNumber: payload.rwNumber,
        addressDetail: `RT ${payload.rtNumber} / RW ${payload.rwNumber} Kel. Fatululi`,
        category: payload.category,
        subCategory: subCatMap[payload.category] || 'Umum / Lingkungan',
        urgency: payload.category === 'musibah_darurat' ? 'darurat' : 'normal',
        isConfidential: payload.category === 'khusus_rahasia',
        title: payload.title,
        description: payload.description,
        photoDataUrl: payload.photoDataUrl,
        qrSourcePost:
          qrSourcePost !== 'PORTAL-UTAMA'
            ? qrSourcePost
            : `Portal Warga · RT ${payload.rtNumber}`,
        turnstileToken: payload.turnstileToken,
      });

      const newTicket = createdComplaint.ticketNumber || '';
      setSearchInput(newTicket);
      setTrackedComplaint(createdComplaint);
      await refreshStats();
      showToast(`Laporan berhasil terdaftar dengan Nomor Tiket #${newTicket}`);
      return { ok: true, ticket: newTicket };
    } catch (err: any) {
      const msg = err.message || 'Gagal mengirim pengaduan.';
      showToast(msg);
      return { ok: false, error: msg };
    }
  };

  const handleSubmitSubsidyComplaint = async (payload: {
    nik: string;
    pangkalanLabel: string;
    rtNumber: string;
    rwNumber: string;
    addressDetail: string;
    kendalaDistribusi: string;
    description: string;
    turnstileToken?: string;
  }) => {
    try {
      const createdComplaint = await saveSubsidyComplaint(payload);
      const newTicket = createdComplaint.ticketNumber || '';
      setSearchInput(newTicket);
      setTrackedComplaint(createdComplaint);
      await refreshStats();
      showToast(`Laporan Subsidi berhasil dikirim dengan Nomor Tiket #${newTicket}`);
      return { ok: true, ticket: newTicket };
    } catch (err: any) {
      const msg = err.message || 'Gagal mengirim laporan subsidi.';
      showToast(msg);
      return { ok: false, error: msg };
    }
  };

  const handleDownloadReferralFromTrack = async (item: ComplaintItem) => {
    try {
      const { generateOfficialReferralLetterPDF } = await import('./utils/pdfGenerator.ts');
      generateOfficialReferralLetterPDF(
        item,
        item.verifiedByName || 'Lurah Fatululi',
        'Pemerintah Kelurahan Fatululi'
      );
      showToast(`Bukti / Surat Pengantar #${item.ticketNumber} diunduh (.PDF)`);
    } catch (err: any) {
      showToast(err.message || 'Gagal mengunduh PDF.');
    }
  };

  const handleGoogleOfficerLogin = async () => {
    setLoginError(null);
    try {
      const [{ signInWithPopup }, { auth, googleAuthProvider }] = await Promise.all([
        import('firebase/auth'),
        import('./lib/firebase.ts'),
      ]);
      await signInWithPopup(auth, googleAuthProvider);
    } catch {
      setLoginError('Gagal masuk dengan Google. Silakan gunakan Login Akun Dinas di atas.');
    }
  };

  const handleOfficerLogout = async () => {
    if (firebaseUser) {
      const [{ signOut }, { auth }] = await Promise.all([
        import('firebase/auth'),
        import('./lib/firebase.ts'),
      ]);
      await signOut(auth);
    }
    setOfficerSession(null);
    setActiveScreen('portal_warga');
    showToast('Sesi aparat telah ditutup. Kembali ke halaman publik.');
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-neutral-900 font-sans">
      {activeScreen !== 'admin_panel' && (
        <PublicHeader
          activeScreen={activeScreen}
          citizenTab={citizenTab}
          totalComplaintsCount={stats.total}
          officerSession={officerSession}
          onNavigateHome={() => {
            setActiveScreen('portal_warga');
            setCitizenTab('buat_laporan');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onScrollToWorkspace={(tab) => scrollToWorkspace(tab)}
          onScrollToSyarat={() => {
            setActiveScreen('portal_warga');
            setTimeout(() => syaratSectionRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
          }}
          onScrollToPerlindungan={() => {
            setActiveScreen('portal_warga');
            setTimeout(
              () => perlindunganSectionRef.current?.scrollIntoView({ behavior: 'smooth' }),
              50
            );
          }}
          onOpenPortalPetugas={() => {
            setActiveScreen(officerSession ? 'admin_panel' : 'login_aparat');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onLogout={handleOfficerLogout}
        />
      )}

      {toastBanner && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#0B0B0C] text-white px-5 py-3.5 rounded-sm shadow-xl border border-neutral-700 flex items-center gap-3 text-xs font-semibold max-w-md">
          <CheckCircle2 className="w-4 h-4 text-[#E11D2E] shrink-0" />
          <span>{toastBanner}</span>
        </div>
      )}

      {activeScreen === 'portal_warga' && (
        <>
          <HeroSection
            stats={stats}
            statsError={statsError}
            searchInput={searchInput}
            onChangeSearchInput={setSearchInput}
            onSubmitSearch={handleSearchTicket}
            heroCardIndex={heroCardIndex}
            onChangeHeroCardIndex={setHeroCardIndex}
            formCategory={formCategory}
            onSelectCategoryCard={(catId, idx) => {
              setHeroCardIndex(idx);
              if (catId === 'subsidi_minyak_tanah') {
                scrollToWorkspace('aduan_subsidi');
              } else {
                setFormCategory(catId);
                scrollToWorkspace('buat_laporan');
              }
            }}
            onScrollToWorkspace={scrollToWorkspace}
          />

          <CitizenWorkspace
            workspaceRef={workspaceSectionRef}
            citizenTab={citizenTab}
            onChangeTab={setCitizenTab}
            totalComplaintsCount={stats.total}
            officerSession={officerSession}
            formCategory={formCategory}
            onChangeFormCategory={setFormCategory}
            formRt={formRt}
            onChangeFormRt={setFormRt}
            formRw={formRw}
            onChangeFormRw={setFormRw}
            qrSourcePost={qrSourcePost}
            onSubmitGeneralComplaint={handleSubmitGeneralComplaint}
            onSubmitSubsidyComplaint={handleSubmitSubsidyComplaint}
            searchInput={searchInput}
            onChangeSearchInput={setSearchInput}
            onSearchSubmit={handleSearchTicket}
            onExecuteTrackLookup={executeTrackLookup}
            onRefreshTracked={handleRefreshTracked}
            loadingTrack={loadingTrack}
            trackedComplaint={trackedComplaint}
            onSelectTrackedComplaint={setTrackedComplaint}
            matchedTrackItems={matchedTrackItems}
            trackSearchMessage={trackSearchMessage}
            onOpenAdminFromTrack={() => {
              setActiveScreen(officerSession ? 'admin_panel' : 'login_aparat');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onDownloadReferralPdf={handleDownloadReferralFromTrack}
            onShowToast={showToast}
          />

          <InfoAndFooter
            syaratRef={syaratSectionRef}
            perlindunganRef={perlindunganSectionRef}
            openAccordion={openAccordion}
            onToggleAccordion={(idx) => setOpenAccordion((prev) => (prev === idx ? null : idx))}
            selectedQrPosRt={selectedQrPosRt}
            onSelectQrPosRt={(rt, rw) => {
              setSelectedQrPosRt(rt);
              setFormRt(rt);
              if (rw) setFormRw(rw);
              setQrSourcePost(`Barcode Pos RT ${rt}`);
            }}
            onOpenReportFromQr={(rt) => {
              setFormRt(rt);
              setQrSourcePost(`Barcode Pos RT ${rt}`);
              scrollToWorkspace('buat_laporan');
              showToast(`Formulir pengaduan dibuka untuk Pos RT ${rt}.`);
            }}
            onScrollToWorkspace={scrollToWorkspace}
            onOpenPortalPetugas={() => {
              setActiveScreen(officerSession ? 'admin_panel' : 'login_aparat');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        </>
      )}

      {activeScreen === 'login_aparat' && (
        <>
          <Suspense
            fallback={
              <div className="flex-1 flex items-center justify-center bg-[#EEEEEE] text-xs font-bold text-neutral-700">
                Memuat halaman login aparatur...
              </div>
            }
          >
            <LoginScreen
              loginError={loginError}
              onClearError={() => setLoginError(null)}
              onSetError={setLoginError}
              onNavigateHome={() => setActiveScreen('portal_warga')}
              onLoginSuccess={(session) => {
                setOfficerSession(session);
                setActiveScreen('admin_panel');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onGoogleLogin={handleGoogleOfficerLogin}
              onShowToast={showToast}
            />
          </Suspense>
          <InfoAndFooter
            syaratRef={syaratSectionRef}
            perlindunganRef={perlindunganSectionRef}
            openAccordion={openAccordion}
            onToggleAccordion={() => {}}
            selectedQrPosRt={selectedQrPosRt}
            onSelectQrPosRt={() => {}}
            onOpenReportFromQr={() => {}}
            onScrollToWorkspace={scrollToWorkspace}
            onOpenPortalPetugas={() => setActiveScreen('login_aparat')}
            showMainInfo={false}
            showFooter={true}
          />
        </>
      )}

      {activeScreen === 'admin_panel' && officerSession && (
        <Suspense
          fallback={
            <div className="flex-1 flex items-center justify-center bg-[#F5F5F5] text-xs font-bold text-neutral-700">
              Memuat Dashboard Aparatur Kelurahan Fatululi...
            </div>
          }
        >
          <AdminDashboard
            officerSession={officerSession}
            onNavigateHome={() => setActiveScreen('portal_warga')}
            onLogout={handleOfficerLogout}
            onInspectTrackedTicket={(ticket) => executeTrackLookup(ticket, true)}
            onStatsRefreshNeeded={refreshStats}
            onShowToast={showToast}
          />
        </Suspense>
      )}
    </div>
  );
}
