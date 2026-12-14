import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Archive,
  Bell,
  CheckCircle2,
  ChevronDown,
  Download,
  FileText,
  Home,
  LogOut,
  Printer,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  AGENCY_LIST,
  ActiveOfficerSession,
  PRESET_FOLLOWUP_NOTES,
} from '../constants/kelurahanData.ts';
import { ComplaintItem } from '../types/complaint.ts';
import {
  archiveComplaint,
  fetchAdminComplaints,
  restoreComplaint,
  updateComplaintStatus,
} from '../services/complaintService.ts';
import { EvidenceVisual } from './EvidenceVisual.tsx';

interface AdminDashboardProps {
  officerSession: ActiveOfficerSession;
  onNavigateHome: () => void;
  onLogout: () => void;
  onInspectTrackedTicket: (ticketNumber: string) => void;
  onStatsRefreshNeeded: () => Promise<void>;
  onShowToast: (msg: string) => void;
}

const STATUS_STAGES = [
  { code: 'menunggu_verifikasi', label: '1. Menunggu Verifikasi Kelurahan' },
  { code: 'ditinjau_kelurahan', label: '2. Verifikasi Kelurahan' },
  { code: 'koordinasi_rt_rw', label: '3. Mediasi RT/RW' },
  { code: 'diteruskan_instansi', label: '4. Teruskan Instansi' },
  { code: 'selesai', label: '5. Tandai Selesai' },
];

const STATUS_INDEX_MAP: Record<string, number> = {
  menunggu_verifikasi: 0,
  ditinjau_kelurahan: 1,
  koordinasi_rt_rw: 2,
  diteruskan_instansi: 3,
  selesai: 4,
};

const AdminDashboard: React.FC<AdminDashboardProps> = ({
  officerSession,
  onNavigateHome,
  onLogout,
  onInspectTrackedTicket,
  onStatsRefreshNeeded,
  onShowToast,
}) => {
  const [complaints, setComplaints] = useState<ComplaintItem[]>([]);
  const [archivedComplaints, setArchivedComplaints] = useState<ComplaintItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'active' | 'archived'>('active');

  const [adminSidebarMenu, setAdminSidebarMenu] = useState('dashboard');
  const [openSidebarGroups, setOpenSidebarGroups] = useState({
    pengaduan: true,
    layanan: false,
  });
  const [adminSearch, setAdminSearch] = useState('');
  const [adminCategoryFilter, setAdminCategoryFilter] = useState('semua');
  const [adminRtFilter, setAdminRtFilter] = useState(
    officerSession.role === 'ketua_rt' && officerSession.rtScope
      ? officerSession.rtScope
      : 'semua'
  );
  const [selectedLetterTicketId, setSelectedLetterTicketId] = useState(0);
  const [selectedLetterAgency, setSelectedLetterAgency] = useState(AGENCY_LIST[0]);
  const [archivePeriod, setArchivePeriod] = useState('Oktober 2026 (Bulanan)');
  const [archiveCategory, setArchiveCategory] = useState('Semua Kategori & RT');
  const [selectedQrPosRt, setSelectedQrPosRt] = useState(officerSession.rtScope || '012');

  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [readNotifIds, setReadNotifIds] = useState<number[]>([]);
  const [hideUrgentBanner, setHideUrgentBanner] = useState(false);

  // Follow-up Modal state
  const [editingItem, setEditingItem] = useState<ComplaintItem | null>(null);
  const [modalStatus, setModalStatus] = useState('koordinasi_rt_rw');
  const [modalAgency, setModalAgency] = useState(AGENCY_LIST[0]);
  const [modalLetterNo, setModalLetterNo] = useState('');
  const [modalNotes, setModalNotes] = useState('');
  const [savingModal, setSavingModal] = useState(false);

  // Archive Modal state (M-16)
  const [archivingItem, setArchivingItem] = useState<ComplaintItem | null>(null);
  const [archiveReason, setArchiveReason] = useState('');
  const [savingArchive, setSavingArchive] = useState(false);

  const adminTableSectionRef = useRef<HTMLDivElement | null>(null);
  const adminTindakLanjutRef = useRef<HTMLDivElement | null>(null);
  const adminSuratSectionRef = useRef<HTMLDivElement | null>(null);
  const adminArsipSectionRef = useRef<HTMLDivElement | null>(null);
  const adminQrPosterRef = useRef<HTMLDivElement | null>(null);

  const canModifyStatus = officerSession.role !== 'staf_admin';
  const canArchive = officerSession.role === 'lurah' || officerSession.role === 'staf_admin';

  const getAllowedTargetStatuses = useCallback(
    (currentStatus: string): Set<string> => {
      if (officerSession.role === 'staf_admin') {
        return new Set<string>();
      }
      if (officerSession.role === 'ketua_rt') {
        return new Set(['koordinasi_rt_rw']);
      }
      const currIdx = STATUS_INDEX_MAP[currentStatus] ?? 0;
      if (officerSession.role === 'kasi_trantib') {
        const allowed = new Set<string>();
        for (const st of ['ditinjau_kelurahan', 'koordinasi_rt_rw', 'diteruskan_instansi']) {
          if ((STATUS_INDEX_MAP[st] ?? 0) >= currIdx) {
            allowed.add(st);
          }
        }
        return allowed;
      }
      // lurah: all statuses allowed (backward requires note)
      return new Set(STATUS_STAGES.map((s) => s.code));
    },
    [officerSession.role]
  );

  const loadAllAdminData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const activeItems = await fetchAdminComplaints(officerSession.token, false);
      setComplaints(activeItems);
      setSelectedLetterTicketId((prev) =>
        prev && activeItems.some((c) => c.id === prev) ? prev : activeItems[0]?.id || 0
      );

      if (canArchive) {
        const archived = await fetchAdminComplaints(officerSession.token, true);
        setArchivedComplaints(archived);
      } else {
        setArchivedComplaints([]);
      }
    } catch (err: any) {
      const msg = err.message || 'Gagal memuat daftar pengaduan dari database.';
      setLoadError(msg);
      onShowToast(msg);
    } finally {
      setLoading(false);
    }
  }, [officerSession.token, canArchive, onShowToast]);

  useEffect(() => {
    loadAllAdminData();
  }, [loadAllAdminData]);

  const handleOpenFollowUpModal = (item: ComplaintItem) => {
    if (!canModifyStatus) {
      onShowToast('Staf Administrasi hanya berwenang mengelola surat, arsip, dan laporan PDF.');
      return;
    }

    setSelectedLetterTicketId(item.id);
    setEditingItem(item);

    const allowed = getAllowedTargetStatuses(item.status);
    let suggested =
      item.status === 'menunggu_verifikasi'
        ? 'ditinjau_kelurahan'
        : item.status === 'ditinjau_kelurahan'
        ? 'koordinasi_rt_rw'
        : item.status === 'koordinasi_rt_rw'
        ? 'diteruskan_instansi'
        : 'selesai';

    if (!allowed.has(suggested)) {
      suggested = Array.from(allowed)[0] || item.status;
    }

    setModalStatus(suggested);
    setModalAgency(item.targetAgency || AGENCY_LIST[0]);
    setModalLetterNo(item.officialLetterNumber || '');
    setModalNotes(item.adminNotes || '');
  };

  const handleSaveModalStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    if (!modalNotes.trim()) {
      onShowToast('Catatan mediasi / tindak lanjut wajib diisi.');
      return;
    }

    setSavingModal(true);
    try {
      await updateComplaintStatus(
        editingItem.id,
        {
          status: modalStatus,
          targetAgency: modalAgency,
          officialLetterNumber: modalLetterNo.trim() || editingItem.officialLetterNumber,
          adminNotes: modalNotes.trim(),
        },
        officerSession.token
      );
      setEditingItem(null);
      await loadAllAdminData();
      await onStatsRefreshNeeded();
      onShowToast(
        `Tindak lanjut tiket #${editingItem.ticketNumber} berhasil disimpan (${modalStatus.replace(
          /_/g,
          ' '
        )}).`
      );
    } catch (err: any) {
      onShowToast(err.message || 'Gagal memperbarui status tindak lanjut.');
    } finally {
      setSavingModal(false);
    }
  };

  const handleConfirmArchive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!archivingItem) return;
    if (archiveReason.trim().length < 3) {
      onShowToast('Mohon isi alasan pengarsipan minimal 3 karakter.');
      return;
    }
    setSavingArchive(true);
    try {
      await archiveComplaint(archivingItem.id, archiveReason.trim(), officerSession.token);
      const ticket = archivingItem.ticketNumber;
      setArchivingItem(null);
      setArchiveReason('');
      await loadAllAdminData();
      await onStatsRefreshNeeded();
      onShowToast(`Tiket #${ticket} berhasil diarsipkan.`);
    } catch (err: any) {
      onShowToast(err.message || 'Gagal mengarsipkan laporan.');
    } finally {
      setSavingArchive(false);
    }
  };

  const handleRestoreItem = async (item: ComplaintItem) => {
    try {
      await restoreComplaint(item.id, officerSession.token);
      await loadAllAdminData();
      await onStatsRefreshNeeded();
      onShowToast(`Tiket #${item.ticketNumber} berhasil dipulihkan ke daftar aktif.`);
    } catch (err: any) {
      onShowToast(err.message || 'Gagal memulihkan tiket.');
    }
  };

  const handleDownloadReferral = async (item: ComplaintItem, overrideAgency?: string) => {
    try {
      const { generateOfficialReferralLetterPDF } = await import('../utils/pdfGenerator.ts');
      generateOfficialReferralLetterPDF(
        {
          ...item,
          targetAgency: overrideAgency || item.targetAgency,
        },
        officerSession.name,
        officerSession.jabatan
      );
      onShowToast(`Surat Pengantar Resmi untuk #${item.ticketNumber} berhasil diunduh (.PDF).`);
    } catch (err: any) {
      onShowToast(err.message || 'Gagal mengunduh PDF surat pengantar.');
    }
  };

  const handleExportArchivePdf = async () => {
    const sourceRows = viewMode === 'archived' ? archivedComplaints : complaints;
    const filteredForArchive = sourceRows.filter((c) => {
      if (archiveCategory === 'Khusus Subsidi Minyak Tanah') {
        return c.category === 'subsidi_minyak_tanah';
      }
      if (archiveCategory === 'Aduan Rahasia / Sensitif') {
        return c.category === 'khusus_rahasia';
      }
      return true;
    });

    if (filteredForArchive.length === 0) {
      onShowToast('Belum ada data untuk diekspor ke PDF.');
      return;
    }

    try {
      const { generatePeriodicArchiveReportPDF } = await import('../utils/pdfGenerator.ts');
      generatePeriodicArchiveReportPDF(
        filteredForArchive,
        `${archivePeriod} — ${archiveCategory}`,
        officerSession.name
      );
      onShowToast('Laporan PDF berhasil diunduh');
    } catch (err: any) {
      onShowToast(err.message || 'Gagal membuat laporan PDF.');
    }
  };

  const activeSourceList = viewMode === 'archived' ? archivedComplaints : complaints;
  const filteredRows = activeSourceList.filter((item) => {
    if (adminCategoryFilter !== 'semua' && item.category !== adminCategoryFilter) return false;
    if (adminRtFilter !== 'semua' && item.rtNumber !== adminRtFilter) return false;
    if (adminSearch.trim()) {
      const q = adminSearch.toLowerCase();
      return (
        item.ticketNumber.toLowerCase().includes(q) ||
        item.reporterName.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.rtNumber.includes(q) ||
        (item.nikMasked || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const actionableNotifications = complaints
    .filter((item) => item.status !== 'selesai')
    .sort((a, b) => {
      const score = (c: ComplaintItem) =>
        c.category === 'musibah_darurat' || c.urgency === 'darurat'
          ? 3
          : c.status === 'menunggu_verifikasi'
          ? 2
          : 1;
      return score(b) - score(a);
    });

  const unreadNotifications = actionableNotifications.filter(
    (item) => !readNotifIds.includes(item.id)
  );
  const countInProgress = complaints.filter((c) => c.status !== 'selesai').length;
  const countResolved = complaints.filter(
    (c) => c.status === 'selesai' || c.status === 'diteruskan_instansi'
  ).length;
  const activeAdminItem = complaints.find((c) => c.id === selectedLetterTicketId) || complaints[0];

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-screen">
      <aside className="w-full lg:w-64 bg-[#0B0B0C] text-neutral-300 p-5 flex flex-col justify-between shrink-0 border-r border-neutral-800">
        <div>
          <div className="flex items-center gap-3 px-2 py-2">
            <button
              type="button"
              onClick={() => {
                setViewMode('active');
                setAdminSidebarMenu('dashboard');
                setAdminCategoryFilter('semua');
                if (officerSession.role !== 'ketua_rt') setAdminRtFilter('semua');
                setAdminSearch('');
              }}
              title="Home Dashboard"
              className="w-10 h-10 rounded-xl bg-[#E11D2E] hover:bg-red-700 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <Home className="w-5 h-5" />
            </button>
            <div>
              <div className="text-sm font-extrabold text-white leading-tight">Admin Fatululi</div>
              <div className="text-[11px] text-neutral-400 mt-0.5">Panel Pegawai &amp; Lurah</div>
            </div>
          </div>

          <nav className="mt-7 flex flex-col gap-3">
            <div className="flex flex-col">
              <button
                type="button"
                onClick={() =>
                  setOpenSidebarGroups((prev) => ({ ...prev, pengaduan: !prev.pengaduan }))
                }
                className="w-full px-3.5 py-2.5 rounded-sm bg-[#262629] hover:bg-neutral-700 text-white text-xs font-bold inline-flex items-center justify-between transition-colors cursor-pointer"
              >
                <span>Pengaduan Warga</span>
                <ChevronDown
                  className={`w-4 h-4 text-white transition-transform duration-200 ${
                    openSidebarGroups.pengaduan ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {openSidebarGroups.pengaduan && (
                <div className="mt-1.5 pl-2 flex flex-col gap-1 border-l border-neutral-800 ml-2">
                  {[
                    { id: 'dashboard', label: `Dashboard & Aduan Masuk (${complaints.length})` },
                    ...(canModifyStatus
                      ? [{ id: 'tindak_lanjut', label: 'Modul Tindak Lanjut' }]
                      : []),
                    {
                      id: 'rahasia',
                      label: `Aduan Rahasia (${
                        complaints.filter((c) => c.category === 'khusus_rahasia').length
                      })`,
                    },
                    {
                      id: 'subsidi',
                      label: `Aduan Subsidi Minyak (${
                        complaints.filter((c) => c.category === 'subsidi_minyak_tanah').length
                      })`,
                    },
                    {
                      id: 'darurat',
                      label: `Musibah / Darurat (${
                        complaints.filter((c) => c.category === 'musibah_darurat').length
                      })`,
                    },
                    ...(canArchive
                      ? [
                          {
                            id: 'archived',
                            label: `Diarsipkan (${archivedComplaints.length})`,
                          },
                        ]
                      : []),
                  ].map((menu) => {
                    const isActive = adminSidebarMenu === menu.id;
                    return (
                      <button
                        key={menu.id}
                        type="button"
                        onClick={() => {
                          setAdminSidebarMenu(menu.id);
                          if (menu.id === 'archived') {
                            setViewMode('archived');
                            setAdminCategoryFilter('semua');
                          } else {
                            setViewMode('active');
                            if (menu.id === 'dashboard' || menu.id === 'tindak_lanjut') {
                              setAdminCategoryFilter('semua');
                            } else if (menu.id === 'rahasia') {
                              setAdminCategoryFilter('khusus_rahasia');
                            } else if (menu.id === 'subsidi') {
                              setAdminCategoryFilter('subsidi_minyak_tanah');
                            } else if (menu.id === 'darurat') {
                              setAdminCategoryFilter('musibah_darurat');
                            }
                          }
                          setTimeout(() => {
                            if (menu.id === 'tindak_lanjut') {
                              adminTindakLanjutRef.current?.scrollIntoView({
                                behavior: 'smooth',
                                block: 'start',
                              });
                            } else {
                              adminTableSectionRef.current?.scrollIntoView({
                                behavior: 'smooth',
                                block: 'start',
                              });
                            }
                          }, 60);
                        }}
                        className={`w-full text-left px-3 py-2 rounded-sm text-xs font-semibold transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-[#E11D2E] text-white'
                            : 'text-neutral-300 hover:bg-[#1A1A1D] hover:text-white'
                        }`}
                      >
                        {menu.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex flex-col">
              <button
                type="button"
                onClick={() =>
                  setOpenSidebarGroups((prev) => ({ ...prev, layanan: !prev.layanan }))
                }
                className="w-full px-3.5 py-2.5 rounded-sm bg-[#262629] hover:bg-neutral-700 text-white text-xs font-bold inline-flex items-center justify-between transition-colors cursor-pointer"
              >
                <span>Dokumen &amp; Layanan</span>
                <ChevronDown
                  className={`w-4 h-4 text-white transition-transform duration-200 ${
                    openSidebarGroups.layanan ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {openSidebarGroups.layanan && (
                <div className="mt-1.5 pl-2 flex flex-col gap-1 border-l border-neutral-800 ml-2">
                  {[
                    { id: 'surat', label: 'Buat Surat Pengantar Dinas' },
                    { id: 'arsip', label: 'Arsip Digital & Ekspor PDF' },
                    { id: 'qr_poster', label: 'Cetak Poster QR Pos RT/RW' },
                  ].map((menu) => (
                    <button
                      key={menu.id}
                      type="button"
                      onClick={() => {
                        setAdminSidebarMenu(menu.id);
                        setTimeout(() => {
                          if (menu.id === 'surat') {
                            adminSuratSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
                          } else if (menu.id === 'arsip') {
                            adminArsipSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
                          } else if (menu.id === 'qr_poster') {
                            adminQrPosterRef.current?.scrollIntoView({ behavior: 'smooth' });
                          }
                        }, 60);
                      }}
                      className={`w-full text-left px-3 py-2 rounded-sm text-xs font-semibold transition-colors cursor-pointer ${
                        adminSidebarMenu === menu.id
                          ? 'bg-[#E11D2E] text-white'
                          : 'text-neutral-300 hover:bg-[#1A1A1D] hover:text-white'
                      }`}
                    >
                      {menu.label}
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={onNavigateHome}
                    className="w-full text-left px-3 py-2 rounded-sm text-xs font-semibold text-neutral-300 hover:bg-[#1A1A1D] hover:text-white transition-colors cursor-pointer"
                  >
                    Halaman Publik Warga
                  </button>

                  <button
                    type="button"
                    onClick={onLogout}
                    className="w-full text-left px-3 py-2 rounded-sm text-xs font-semibold bg-red-950/90 text-red-200 hover:bg-red-900 border border-red-800/70 inline-flex items-center justify-between transition-colors cursor-pointer mt-1"
                  >
                    <span>Keluar</span>
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </nav>
        </div>

        <div className="mt-8 bg-[#1A1A1D] rounded-sm p-4 border border-neutral-800">
          <div className="text-xs font-extrabold text-white">{officerSession.jabatan}</div>
          <div className="text-[11px] text-[#E11D2E] font-bold mt-0.5">{officerSession.name}</div>
          <div className="text-[11px] font-semibold text-emerald-400 mt-1">
            Sesi Terverifikasi JWT
          </div>
          <div className="text-[11px] text-neutral-400 mt-0.5">
            {officerSession.role === 'ketua_rt'
              ? `Cakupan: Khusus RT ${officerSession.rtScope}`
              : 'Cakupan: Seluruh Kelurahan'}
          </div>

          <div className="mt-3 pt-3 border-t border-neutral-800 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onNavigateHome}
              className="py-2 px-2.5 rounded-sm bg-[#262629] hover:bg-neutral-700 text-[11px] font-bold text-neutral-200 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Home className="w-3.5 h-3.5" />
              <span>Beranda</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="py-2 px-2.5 rounded-sm bg-[#E11D2E] hover:bg-red-700 text-[11px] font-bold text-white inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </aside>

      <div className="flex-1 flex flex-col bg-[#F5F5F5]">
        <div className="bg-white border-b border-neutral-200 px-8 py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-sm sm:text-base font-extrabold text-neutral-950">
              Manajemen Pengaduan &amp; Arsip Digital Kelurahan Fatululi
            </h1>
            <p className="text-[11px] text-neutral-500">
              Petugas Aktif:{' '}
              <span className="font-bold text-neutral-900">{officerSession.name}</span> (
              {officerSession.jabatan})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsNotifOpen((prev) => !prev)}
                className="relative px-3.5 py-2.5 bg-[#EEEEEE] hover:bg-neutral-300 text-neutral-900 font-bold text-xs inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4 text-[#E11D2E]" />
                <span>Notifikasi</span>
                {unreadNotifications.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#E11D2E] text-white text-[10px] font-extrabold leading-none">
                    {unreadNotifications.length}
                  </span>
                )}
              </button>

              {isNotifOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setIsNotifOpen(false)} />
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-neutral-300 shadow-2xl z-40 overflow-hidden">
                    <div className="px-4 py-3 bg-[#0B0B0C] text-white flex items-center justify-between">
                      <div>
                        <div className="text-xs font-extrabold">
                          Notifikasi Pengaduan &amp; Tindak Lanjut
                        </div>
                        <div className="text-[11px] text-neutral-300">
                          {unreadNotifications.length} belum dibaca •{' '}
                          {actionableNotifications.length} perlu tindak lanjut
                        </div>
                      </div>
                      {unreadNotifications.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setReadNotifIds(actionableNotifications.map((n) => n.id))
                          }
                          className="text-[11px] font-bold text-[#E11D2E] hover:underline cursor-pointer"
                        >
                          Tandai Dibaca
                        </button>
                      )}
                    </div>

                    <div className="max-h-80 overflow-y-auto divide-y divide-neutral-200">
                      {actionableNotifications.length === 0 ? (
                        <div className="p-5 text-center text-xs text-neutral-500">
                          Semua pengaduan telah selesai ditindaklanjuti.
                        </div>
                      ) : (
                        actionableNotifications.map((notif) => {
                          const isUnread = !readNotifIds.includes(notif.id);
                          const isEmergency =
                            notif.category === 'musibah_darurat' || notif.urgency === 'darurat';
                          return (
                            <div
                              key={notif.id}
                              className={`p-3.5 transition-colors ${
                                isUnread ? 'bg-red-50/40' : 'bg-white'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span
                                  className={`inline-block px-2 py-0.5 text-[10px] font-extrabold ${
                                    isEmergency
                                      ? 'bg-[#E11D2E] text-white'
                                      : 'bg-[#262629] text-white'
                                  }`}
                                >
                                  {isEmergency
                                    ? 'Darurat • Segera Tindak Lanjuti'
                                    : notif.status.replace(/_/g, ' ')}
                                </span>
                                <span className="text-[11px] font-mono font-bold text-neutral-500">
                                  #{notif.ticketNumber}
                                </span>
                              </div>
                              <div className="text-xs font-extrabold text-neutral-900 mt-1.5">
                                {notif.title}
                              </div>
                              <div className="text-[11px] text-neutral-500 mt-0.5">
                                Wilayah RT {notif.rtNumber} / RW {notif.rwNumber}
                              </div>
                              {canModifyStatus && (
                                <div className="mt-2.5 flex justify-end">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReadNotifIds((prev) =>
                                        prev.includes(notif.id) ? prev : [...prev, notif.id]
                                      );
                                      setIsNotifOpen(false);
                                      handleOpenFollowUpModal(notif);
                                    }}
                                    className="px-3 py-1.5 bg-[#E11D2E] hover:bg-red-700 text-white text-[11px] font-bold transition-colors cursor-pointer"
                                  >
                                    Tindak Lanjuti
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {canModifyStatus && (
              <button
                type="button"
                onClick={() => {
                  if (activeAdminItem) {
                    handleOpenFollowUpModal(activeAdminItem);
                  } else {
                    onShowToast('Belum ada pengaduan warga untuk ditindaklanjuti.');
                  }
                }}
                className="bg-[#0B0B0C] hover:bg-[#262629] text-white font-extrabold text-xs px-4 py-2.5 inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-[#E11D2E]" />
                <span>Modul Tindak Lanjut</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (activeAdminItem) {
                  handleDownloadReferral(activeAdminItem);
                } else {
                  onShowToast('Belum ada tiket pengaduan untuk dibuatkan surat pengantar.');
                }
              }}
              className="bg-[#262629] hover:bg-neutral-800 text-white font-extrabold text-xs px-4 py-2.5 inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-[#E11D2E]" />
              <span>Buat Surat Pengantar</span>
            </button>

            <button
              type="button"
              onClick={handleExportArchivePdf}
              className="bg-[#E11D2E] hover:bg-red-700 text-white font-extrabold text-xs px-4 py-2.5 inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor Laporan PDF</span>
            </button>
          </div>
        </div>

        {loadError && (
          <div className="mx-8 mt-5 bg-red-50 border border-red-300 px-5 py-3.5 text-xs font-bold text-red-950 flex items-center justify-between gap-3">
            <span>{loadError}</span>
            <button
              type="button"
              onClick={loadAllAdminData}
              className="px-3 py-1.5 bg-[#E11D2E] text-white font-bold cursor-pointer"
            >
              Coba Lagi
            </button>
          </div>
        )}

        {!hideUrgentBanner && actionableNotifications.length > 0 && (
          <div className="mx-8 mt-5 bg-white border border-red-200 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-[#E11D2E] text-white flex items-center justify-center shrink-0">
                <Bell className="w-4 h-4" />
              </div>
              <div className="text-xs text-neutral-800">
                <span className="font-extrabold">Pemberitahuan Staf Kelurahan: </span>
                Terdapat{' '}
                <span className="font-extrabold text-[#E11D2E]">
                  {actionableNotifications.length} pengaduan aktif
                </span>{' '}
                (termasuk laporan prioritas{' '}
                <span className="font-extrabold">#{actionableNotifications[0].ticketNumber}</span>
                ) yang memerlukan verifikasi atau tindak lanjut.
              </div>
            </div>
            <div className="flex items-center gap-2">
              {canModifyStatus && (
                <button
                  type="button"
                  onClick={() => handleOpenFollowUpModal(actionableNotifications[0])}
                  className="px-3.5 py-1.5 bg-[#E11D2E] hover:bg-red-700 text-white font-bold text-xs transition-colors cursor-pointer"
                >
                  Tindak Lanjuti Prioritas
                </button>
              )}
              <button
                type="button"
                onClick={() => setHideUrgentBanner(true)}
                title="Tutup pemberitahuan"
                className="p-1.5 text-neutral-500 hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 px-8 pt-6">
          <div className="bg-white border border-neutral-200 border-t-4 border-t-[#0B0B0C] p-5">
            <div className="text-xs font-semibold text-neutral-500">Total Aduan Aktif</div>
            <div className="text-2xl font-extrabold text-neutral-950 mt-1.5 tabular-nums">
              {complaints.length}
            </div>
            <div className="text-xs font-bold text-emerald-700 mt-2">
              {officerSession.role === 'ketua_rt'
                ? `Wilayah RT ${officerSession.rtScope}`
                : 'Tercatat dalam Arsip Kelurahan'}
            </div>
          </div>

          <div className="bg-white border border-neutral-200 border-t-4 border-t-[#262629] p-5">
            <div className="text-xs font-semibold text-neutral-500">
              Sedang Ditindaklanjuti &amp; RT
            </div>
            <div className="text-2xl font-extrabold text-neutral-900 mt-1.5 tabular-nums">
              {countInProgress}
            </div>
            <div className="text-xs font-bold text-neutral-700 mt-2">
              Perlu Verifikasi / Mediasi RT-RW
            </div>
          </div>

          <div className="bg-white border border-neutral-200 border-t-4 border-t-[#E11D2E] p-5">
            <div className="text-xs font-extrabold text-neutral-800">
              Aduan Subsidi Minyak Tanah
            </div>
            <div className="text-2xl font-extrabold text-[#E11D2E] mt-1.5 tabular-nums">
              {complaints.filter((c) => c.category === 'subsidi_minyak_tanah').length}
            </div>
            <div className="text-xs font-bold text-neutral-600 mt-2">
              Laporan Pangkalan/Kuota
            </div>
          </div>

          <div className="bg-[#262629] text-white border-t-4 border-t-[#E11D2E] p-5">
            <div className="text-xs font-extrabold text-neutral-300">
              Selesai &amp; Diteruskan Instansi
            </div>
            <div className="text-2xl font-extrabold text-[#E11D2E] mt-1.5 tabular-nums">
              {countResolved}
            </div>
            <div className="text-xs font-bold text-neutral-300 mt-2">
              Polsek / BPBD / Damkar / Arsip
            </div>
          </div>
        </div>

        <div
          ref={adminTindakLanjutRef}
          className="bg-white border border-neutral-300 border-t-4 border-t-[#E11D2E] p-6 mx-8 mt-6 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-neutral-200">
            <div>
              <span className="text-[11px] font-extrabold text-[#E11D2E] uppercase tracking-widest">
                Modul Utama Petugas &amp; Lurah
              </span>
              <h2 className="text-base sm:text-lg font-extrabold text-neutral-950 mt-0.5">
                Modul Tindak Lanjut, Verifikasi &amp; Disposisi Pengaduan Warga
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-neutral-600 font-semibold">Pilih Tiket:</span>
              <select
                value={selectedLetterTicketId}
                disabled={complaints.length === 0}
                onChange={(e) => {
                  const nextId = Number(e.target.value);
                  setSelectedLetterTicketId(nextId);
                  const found = complaints.find((c) => c.id === nextId);
                  if (found) setSelectedLetterAgency(found.targetAgency || AGENCY_LIST[0]);
                }}
                className="bg-[#F7F7F7] border border-neutral-300 px-3.5 py-2 text-xs font-extrabold text-neutral-900 focus:outline-none focus:border-[#E11D2E] disabled:opacity-60"
              >
                {complaints.length === 0 ? (
                  <option value={0}>Belum ada pengaduan aktif</option>
                ) : (
                  complaints.map((c) => (
                    <option key={c.id} value={c.id}>
                      #{c.ticketNumber} — {c.title} (RT {c.rtNumber})
                    </option>
                  ))
                )}
              </select>
              {canModifyStatus && (
                <button
                  type="button"
                  disabled={!activeAdminItem}
                  onClick={() => activeAdminItem && handleOpenFollowUpModal(activeAdminItem)}
                  className="px-4 py-2 bg-[#E11D2E] hover:bg-red-700 disabled:bg-neutral-300 disabled:text-neutral-500 text-white font-extrabold text-xs cursor-pointer disabled:cursor-not-allowed transition-colors"
                >
                  Buka Form Tindak Lanjut
                </button>
              )}
              <button
                type="button"
                onClick={loadAllAdminData}
                disabled={loading}
                className="px-3.5 py-2 bg-[#0B0B0C] hover:bg-[#262629] text-white font-bold text-xs cursor-pointer transition-colors"
              >
                {loading ? 'Memperbarui...' : 'Segarkan Data'}
              </button>
            </div>
          </div>

          {!activeAdminItem ? (
            <div className="mt-5 bg-[#F9F9F9] border border-neutral-200 p-6 text-center text-xs text-neutral-600">
              {loadError
                ? 'Data belum dapat dimuat karena koneksi database bermasalah.'
                : 'Belum ada laporan pengaduan aktif yang sesuai cakupan akun Anda saat ini.'}
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 bg-[#F9F9F9] border border-neutral-200 p-5 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="px-3 py-1 bg-[#262629] text-white font-mono text-xs font-extrabold">
                    #{activeAdminItem.ticketNumber}
                  </span>
                  <span
                    className={`px-3 py-1 text-xs font-extrabold ${
                      activeAdminItem.status === 'selesai'
                        ? 'bg-emerald-700 text-white'
                        : activeAdminItem.status === 'diteruskan_instansi'
                        ? 'bg-[#262629] text-white'
                        : 'bg-[#E11D2E] text-white'
                    }`}
                  >
                    {activeAdminItem.status.replace(/_/g, ' ').toUpperCase()}
                  </span>
                </div>

                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-neutral-950">
                    {activeAdminItem.title}
                  </h3>
                  <p className="text-xs text-neutral-600 mt-1 leading-relaxed">
                    {activeAdminItem.description}
                  </p>
                </div>

                {activeAdminItem.photoDataUrl && (
                  <EvidenceVisual
                    photoDataUrl={activeAdminItem.photoDataUrl}
                    category={activeAdminItem.category}
                    title={activeAdminItem.title}
                    subCategory={activeAdminItem.subCategory}
                    className="h-44 w-full"
                  />
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-neutral-200 text-xs">
                  <div>
                    <span className="text-neutral-500 block">Pelapor &amp; NIK:</span>
                    <span className="font-bold text-neutral-900">
                      {activeAdminItem.reporterName} ({activeAdminItem.nikMasked})
                    </span>
                  </div>
                  <div>
                    <span className="text-neutral-500 block">Lokasi Wilayah:</span>
                    <span className="font-bold text-neutral-900">
                      RT {activeAdminItem.rtNumber} / RW {activeAdminItem.rwNumber} •{' '}
                      {activeAdminItem.qrSourcePost}
                    </span>
                  </div>
                  <div>
                    <span className="text-neutral-500 block">Instansi Disposisi:</span>
                    <span className="font-bold text-neutral-900">
                      {activeAdminItem.targetAgency || 'Internal Kelurahan Fatululi'}
                    </span>
                  </div>
                  <div>
                    <span className="text-neutral-500 block">Nomor Surat Resmi:</span>
                    <span className="font-mono font-bold text-[#E11D2E]">
                      {activeAdminItem.officialLetterNumber || 'Belum Diterbitkan'}
                    </span>
                  </div>
                </div>

                <div className="p-3.5 bg-white border border-neutral-200 text-xs">
                  <span className="font-extrabold text-neutral-900 block">
                    Catatan Tindak Lanjut / Mediasi Terakhir:
                  </span>
                  <p className="text-neutral-700 mt-0.5">
                    {activeAdminItem.adminNotes || 'Belum ada catatan mediasi.'}
                  </p>
                  {activeAdminItem.verifiedByName && (
                    <span className="text-[11px] text-emerald-700 font-bold block mt-1">
                      Diverifikasi oleh: {activeAdminItem.verifiedByName}
                    </span>
                  )}
                </div>

                {activeAdminItem.logs && activeAdminItem.logs.length > 0 && (
                  <div className="pt-2">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-neutral-500 block mb-2">
                      Riwayat Log Penanganan ({activeAdminItem.logs.length} Tahap):
                    </span>
                    <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                      {activeAdminItem.logs.map((log) => (
                        <div
                          key={log.id}
                          className="text-[11px] bg-white border border-neutral-200 px-3 py-2 flex items-start justify-between gap-2"
                        >
                          <div>
                            <span className="font-extrabold text-neutral-900">
                              [{log.status.replace(/_/g, ' ').toUpperCase()}]
                            </span>{' '}
                            <span className="text-neutral-700">{log.note}</span>
                          </div>
                          <span className="text-neutral-500 font-semibold shrink-0">
                            {log.actorName}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 bg-[#262629] text-white p-5 space-y-4">
                <div>
                  <span className="text-[11px] font-extrabold text-[#E11D2E] uppercase tracking-wider">
                    Aksi Petugas ({officerSession.jabatan})
                  </span>
                  <h4 className="text-sm font-extrabold text-white mt-0.5">
                    Proses Tiket #{activeAdminItem.ticketNumber}
                  </h4>
                </div>

                <div className="space-y-2.5">
                  {canModifyStatus && (
                    <button
                      type="button"
                      onClick={() => handleOpenFollowUpModal(activeAdminItem)}
                      className="w-full py-3 px-4 bg-[#E11D2E] hover:bg-red-700 text-white font-extrabold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Update Status, Disposisi &amp; Catatan Mediasi</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleDownloadReferral(activeAdminItem)}
                    className="w-full py-3 px-4 bg-white hover:bg-neutral-200 text-neutral-950 font-extrabold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Printer className="w-4 h-4 text-[#E11D2E]" />
                    <span>Cetak Surat Pengantar Instansi (.PDF)</span>
                  </button>

                  {canArchive && (
                    <button
                      type="button"
                      onClick={() => {
                        setArchivingItem(activeAdminItem);
                        setArchiveReason('');
                      }}
                      className="w-full py-2.5 px-4 bg-neutral-800 hover:bg-red-950 border border-neutral-600 text-red-200 font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <Archive className="w-3.5 h-3.5 text-[#E11D2E]" />
                      <span>Arsipkan Laporan Ini</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onInspectTrackedTicket(activeAdminItem.ticketNumber)}
                    className="w-full py-2.5 px-4 bg-[#1A1A1D] hover:bg-neutral-800 border border-neutral-700 text-neutral-200 font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Search className="w-3.5 h-3.5 text-[#E11D2E]" />
                    <span>Lihat Hasil di Cek Status Warga</span>
                  </button>
                </div>

                {canModifyStatus && (
                  <div className="pt-3 border-t border-neutral-700">
                    <span className="text-[11px] font-bold text-neutral-300 block mb-2">
                      Tahapan Status yang Diizinkan untuk Peran Anda:
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {STATUS_STAGES.filter((st) =>
                        getAllowedTargetStatuses(activeAdminItem.status).has(st.code)
                      ).map((st) => (
                        <button
                          key={st.code}
                          type="button"
                          onClick={async () => {
                            try {
                              await updateComplaintStatus(
                                activeAdminItem.id,
                                {
                                  status: st.code,
                                  targetAgency: activeAdminItem.targetAgency || AGENCY_LIST[0],
                                  officialLetterNumber: activeAdminItem.officialLetterNumber,
                                  adminNotes:
                                    activeAdminItem.adminNotes ||
                                    `Status diperbarui ke tahapan ${st.label} oleh ${officerSession.name}.`,
                                },
                                officerSession.token
                              );
                              await loadAllAdminData();
                              await onStatsRefreshNeeded();
                              onShowToast(
                                `Tiket #${activeAdminItem.ticketNumber} diperbarui ke "${st.label}".`
                              );
                            } catch (err: any) {
                              onShowToast(err.message || 'Gagal mengubah status.');
                            }
                          }}
                          className={`py-2 px-2.5 text-[11px] font-bold text-left transition-colors cursor-pointer ${
                            activeAdminItem.status === st.code
                              ? 'bg-[#E11D2E] text-white'
                              : 'bg-[#1A1A1D] hover:bg-neutral-800 text-neutral-200'
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {adminSidebarMenu === 'qr_poster' && (
          <div
            ref={adminQrPosterRef}
            className="bg-white border border-neutral-300 border-t-4 border-t-[#0B0B0C] p-6 mx-8 mt-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="text-[11px] font-extrabold text-[#E11D2E] uppercase tracking-wider">
                  Modul Barcode Wilayah RT/RW
                </span>
                <h3 className="text-base font-extrabold text-neutral-950 mt-0.5">
                  Generator Poster QR Code Pos Pengaduan RT 001 – RT 015
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {['003', '008', '012', '014', '015'].map((rt) => (
                  <button
                    key={rt}
                    type="button"
                    onClick={() => setSelectedQrPosRt(rt)}
                    className={`px-3.5 py-2 text-xs font-extrabold cursor-pointer ${
                      selectedQrPosRt === rt
                        ? 'bg-[#E11D2E] text-white'
                        : 'bg-[#EEEEEE] text-neutral-800 hover:bg-neutral-300'
                    }`}
                  >
                    Pos RT {rt}
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-5 p-6 bg-[#F9F9F9] border border-neutral-200 flex flex-col sm:flex-row items-center justify-between gap-6">
              <div className="flex items-center gap-5">
                <div className="bg-white p-3.5 border border-neutral-300">
                  <QRCodeSVG
                    value={`${window.location.origin}/?pos=POS-RT${selectedQrPosRt}`}
                    size={112}
                    fgColor="#0B0B0C"
                  />
                </div>
                <div>
                  <div className="text-sm font-extrabold text-neutral-950">
                    POS PENGADUAN WARGA RT {selectedQrPosRt} — KELURAHAN FATULULI
                  </div>
                  <div className="text-xs text-neutral-600 mt-1">
                    Kode Pos:{' '}
                    <span className="font-mono font-bold">POS-RT{selectedQrPosRt}-FATULULI</span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-5 py-3 bg-[#0B0B0C] hover:bg-[#262629] text-white font-extrabold text-xs inline-flex items-center gap-2 cursor-pointer shrink-0"
              >
                <Printer className="w-4 h-4 text-[#E11D2E]" />
                <span>Cetak Poster QR RT {selectedQrPosRt}</span>
              </button>
            </div>
          </div>
        )}

        <div
          ref={adminTableSectionRef}
          className="bg-white border border-neutral-200 p-6 mx-8 mt-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-extrabold text-neutral-950">
                {viewMode === 'archived'
                  ? 'Daftar Laporan Diarsipkan (Soft Delete)'
                  : 'Daftar Pengaduan Warga (Pemantauan Real-Time Kelurahan & Pos RT)'}
              </h2>
              <span className="text-[11px] font-semibold text-neutral-600">
                Sesi Aktif: <strong className="text-neutral-950">{officerSession.jabatan}</strong>
              </span>
            </div>

            {canArchive && (
              <div className="inline-flex border border-neutral-300 bg-[#EEEEEE] p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('active')}
                  className={`px-3 py-1.5 text-xs font-extrabold cursor-pointer ${
                    viewMode === 'active' ? 'bg-[#0B0B0C] text-white' : 'text-neutral-700'
                  }`}
                >
                  Aktif ({complaints.length})
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('archived')}
                  className={`px-3 py-1.5 text-xs font-extrabold cursor-pointer ${
                    viewMode === 'archived' ? 'bg-[#E11D2E] text-white' : 'text-neutral-700'
                  }`}
                >
                  Diarsipkan ({archivedComplaints.length})
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3.5 mt-4 mb-5">
            <div className="relative w-full sm:w-80">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={adminSearch}
                onChange={(e) => setAdminSearch(e.target.value)}
                placeholder="Cari NIK, Nama, Tiket, atau Nomor RT..."
                className="w-full bg-[#F7F7F7] border border-neutral-300 pl-9 pr-4 py-2.5 text-xs text-neutral-900 focus:outline-none focus:border-[#E11D2E]"
              />
            </div>

            <select
              value={adminCategoryFilter}
              onChange={(e) => setAdminCategoryFilter(e.target.value)}
              className="bg-[#F7F7F7] border border-neutral-300 px-4 py-2.5 text-xs font-medium text-neutral-800 focus:outline-none focus:border-[#E11D2E]"
            >
              <option value="semua">Semua Kategori Aduan</option>
              <option value="musibah_darurat">Musibah / Darurat</option>
              <option value="khusus_rahasia">Khusus / Sensitif</option>
              <option value="subsidi_minyak_tanah">Subsidi Minyak</option>
              <option value="umum_lingkungan">Umum / Batas Tanah</option>
            </select>

            <select
              value={adminRtFilter}
              disabled={officerSession.role === 'ketua_rt'}
              onChange={(e) => setAdminRtFilter(e.target.value)}
              className="bg-[#F7F7F7] border border-neutral-300 px-4 py-2.5 text-xs font-medium text-neutral-800 focus:outline-none focus:border-[#E11D2E] disabled:opacity-60"
            >
              {officerSession.role === 'ketua_rt' ? (
                <option value={officerSession.rtScope || '012'}>
                  Khusus RT {officerSession.rtScope || '012'}
                </option>
              ) : (
                <>
                  <option value="semua">Semua Wilayah RT/RW</option>
                  {Array.from({ length: 15 }, (_, idx) => String(idx + 1).padStart(3, '0')).map(
                    (rt) => (
                      <option key={rt} value={rt}>
                        RT {rt}
                      </option>
                    )
                  )}
                </>
              )}
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#EEEEEE] border-y border-neutral-300 text-[11px] font-extrabold text-neutral-700 uppercase">
                  <th className="py-3.5 px-4">ID &amp; WAKTU</th>
                  <th className="py-3.5 px-4">PELAPOR &amp; NIK</th>
                  <th className="py-3.5 px-4">KATEGORI &amp; SIFAT</th>
                  <th className="py-3.5 px-4">RINGKASAN MASALAH, RT &amp; CATATAN</th>
                  <th className="py-3.5 px-4">STATUS &amp; TINDAK LANJUT</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 text-xs">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 px-4 text-center text-neutral-500">
                      {loadError
                        ? 'Gagal memuat daftar pengaduan.'
                        : viewMode === 'archived'
                        ? 'Belum ada laporan yang diarsipkan.'
                        : 'Belum ada data pengaduan masyarakat yang sesuai filter saat ini.'}
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row) => (
                    <tr key={row.id} className="hover:bg-neutral-50 transition-colors">
                      <td className="py-4 px-4 align-top whitespace-nowrap">
                        <div className="font-extrabold text-neutral-950">#{row.ticketNumber}</div>
                        <div className="text-[11px] text-neutral-500 mt-0.5">
                          RT {row.rtNumber} / RW {row.rwNumber}
                        </div>
                      </td>

                      <td className="py-4 px-4 align-top whitespace-nowrap">
                        <div className="font-extrabold text-neutral-900">{row.reporterName}</div>
                        <div className="text-[11px] font-semibold text-emerald-700 mt-0.5">
                          {row.nikMasked}
                        </div>
                      </td>

                      <td className="py-4 px-4 align-top whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#EEEEEE] border border-neutral-300 text-neutral-900 font-extrabold text-[11px]">
                          {row.subCategory}
                        </span>
                        <div className="text-[10px] text-neutral-500 mt-1">
                          Disposisi: {row.targetAgency || 'Internal Kelurahan'}
                        </div>
                      </td>

                      <td className="py-4 px-4 align-top max-w-md">
                        <div className="font-extrabold text-neutral-900">{row.title}</div>
                        <div className="text-[11px] text-neutral-600 mt-1 line-clamp-2">
                          {viewMode === 'archived' && row.deleteReason
                            ? `Diarsipkan oleh ${row.deletedBy} — Alasan: ${row.deleteReason}`
                            : row.adminNotes
                            ? `Catatan Petugas: ${row.adminNotes}`
                            : row.description}
                        </div>
                        {row.officialLetterNumber && (
                          <div className="text-[10px] font-mono font-bold text-[#E11D2E] mt-1">
                            No. Surat: {row.officialLetterNumber}
                          </div>
                        )}
                      </td>

                      <td className="py-4 px-4 align-top whitespace-nowrap">
                        <div className="flex flex-col gap-1.5">
                          <span className="inline-block px-2.5 py-1 text-[10px] font-extrabold text-center bg-neutral-200 text-neutral-900">
                            {row.status.replace(/_/g, ' ').toUpperCase()}
                          </span>

                          {viewMode === 'archived' ? (
                            canArchive && (
                              <button
                                type="button"
                                onClick={() => handleRestoreItem(row)}
                                className="py-2 px-3 bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-[11px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Pulihkan</span>
                              </button>
                            )
                          ) : (
                            <div className="flex items-center gap-1.5">
                              {canModifyStatus && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenFollowUpModal(row)}
                                  className="flex-1 py-2 px-3 bg-[#E11D2E] hover:bg-red-700 text-white font-extrabold text-[11px] text-center transition-colors cursor-pointer"
                                >
                                  Tindak Lanjut
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDownloadReferral(row)}
                                title="Cetak Surat Pengantar PDF"
                                className="py-2 px-2.5 bg-[#262629] hover:bg-neutral-800 text-white font-extrabold text-[11px] inline-flex items-center gap-1 transition-colors cursor-pointer"
                              >
                                <Printer className="w-3.5 h-3.5 text-[#E11D2E]" />
                                <span>PDF</span>
                              </button>
                              {canArchive && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setArchivingItem(row);
                                    setArchiveReason('');
                                  }}
                                  title="Arsipkan Laporan"
                                  className="py-2 px-2.5 bg-neutral-200 hover:bg-red-100 text-neutral-900 hover:text-[#E11D2E] font-extrabold text-[11px] inline-flex items-center gap-1 transition-colors cursor-pointer"
                                >
                                  <Archive className="w-3.5 h-3.5" />
                                  <span>Arsipkan</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mx-8 my-6">
          <div
            ref={adminSuratSectionRef}
            className="bg-white border border-neutral-200 p-6 flex flex-col justify-between"
          >
            <div>
              <h3 className="text-sm font-extrabold text-neutral-950 flex items-center gap-2">
                <Printer className="w-4 h-4 text-[#E11D2E]" />
                <span>Pembuatan Surat Pengantar Lintas Instansi</span>
              </h3>
              <p className="text-xs text-neutral-500 mt-1">
                Fasilitasi otomatis surat resmi kelurahan untuk penanganan lanjutan:
              </p>

              <div className="mt-5 space-y-4">
                <div>
                  <label className="block text-xs font-extrabold text-neutral-900 mb-2">
                    Pilih ID Tiket Pengaduan
                  </label>
                  <select
                    value={selectedLetterTicketId}
                    disabled={complaints.length === 0}
                    onChange={(e) => setSelectedLetterTicketId(Number(e.target.value))}
                    className="w-full bg-[#F7F7F7] border border-neutral-300 px-4 py-3 text-xs font-medium text-neutral-900 focus:outline-none focus:border-[#E11D2E] disabled:opacity-60"
                  >
                    {complaints.length === 0 ? (
                      <option value={0}>Belum ada tiket pengaduan</option>
                    ) : (
                      complaints.map((c) => (
                        <option key={c.id} value={c.id}>
                          #{c.ticketNumber} - {c.title} (RT {c.rtNumber} / RW {c.rwNumber})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-neutral-900 mb-2">
                    Instansi Tujuan Tindak Lanjut
                  </label>
                  <select
                    value={selectedLetterAgency}
                    onChange={(e) => setSelectedLetterAgency(e.target.value)}
                    className="w-full bg-[#F7F7F7] border border-neutral-300 px-4 py-3 text-xs font-medium text-neutral-900 focus:outline-none focus:border-[#E11D2E]"
                  >
                    {AGENCY_LIST.map((ag) => (
                      <option key={ag} value={ag}>
                        {ag}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={!activeAdminItem}
              onClick={() => activeAdminItem && handleDownloadReferral(activeAdminItem, selectedLetterAgency)}
              className="mt-6 w-full bg-[#262629] hover:bg-neutral-800 disabled:bg-neutral-300 disabled:text-neutral-500 text-white font-extrabold text-xs py-3.5 transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              Generate &amp; Unduh Surat Resmi (PDF)
            </button>
          </div>

          <div
            ref={adminArsipSectionRef}
            className="bg-white border border-neutral-200 p-6 flex flex-col justify-between"
          >
            <div>
              <h3 className="text-sm font-extrabold text-neutral-950 flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#E11D2E]" />
                <span>Manajemen Arsip Digital &amp; Ekspor PDF Berkala</span>
              </h3>
              <p className="text-xs text-neutral-500 mt-1">
                Pengganti buku pengaduan fisik untuk permintaan data dari Dinas/Pemkot Kupang.
              </p>

              <div className="mt-5">
                <label className="block text-xs font-extrabold text-neutral-900 mb-2">
                  Periode Rekapitulasi Laporan
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <select
                    value={archivePeriod}
                    onChange={(e) => setArchivePeriod(e.target.value)}
                    className="w-full bg-[#F7F7F7] border border-neutral-300 px-4 py-3 text-xs font-medium text-neutral-900 focus:outline-none"
                  >
                    <option value="Oktober 2026 (Bulanan)">Oktober 2026 (Bulanan)</option>
                    <option value="Triwulan IV 2026">Triwulan IV 2026</option>
                    <option value="Semester II 2026">Semester II 2026</option>
                  </select>

                  <select
                    value={archiveCategory}
                    onChange={(e) => setArchiveCategory(e.target.value)}
                    className="w-full bg-[#F7F7F7] border border-neutral-300 px-4 py-3 text-xs font-medium text-neutral-900 focus:outline-none"
                  >
                    <option value="Semua Kategori & RT">Semua Kategori &amp; RT</option>
                    <option value="Khusus Subsidi Minyak Tanah">
                      Khusus Subsidi Minyak Tanah
                    </option>
                    <option value="Aduan Rahasia / Sensitif">Aduan Rahasia / Sensitif</option>
                  </select>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleExportArchivePdf}
              className="mt-6 w-full bg-[#E11D2E] hover:bg-red-700 text-white font-extrabold text-xs py-3.5 transition-colors cursor-pointer"
            >
              Ekspor Buku Arsip Digital (.PDF)
            </button>
          </div>
        </div>
      </div>

      {/* Modal Tindak Lanjut */}
      {editingItem && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-neutral-300 border-t-4 border-t-[#E11D2E] max-w-xl w-full p-7 shadow-2xl my-8">
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-neutral-200">
              <div>
                <span className="text-xs font-extrabold text-[#E11D2E]">
                  #{editingItem.ticketNumber} • RT {editingItem.rtNumber} / RW{' '}
                  {editingItem.rwNumber} • {editingItem.subCategory}
                </span>
                <h3 className="text-base font-extrabold text-neutral-950 mt-0.5">
                  Modul Tindak Lanjut &amp; Verifikasi ({officerSession.jabatan})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="p-1.5 text-neutral-400 hover:text-neutral-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mb-4 p-3.5 bg-[#F7F7F7] border border-neutral-200 text-xs space-y-1">
              <div className="font-extrabold text-neutral-950">{editingItem.title}</div>
              <p className="text-neutral-600 leading-relaxed">{editingItem.description}</p>
            </div>

            <form onSubmit={handleSaveModalStatus} noValidate className="space-y-4">
              <div>
                <label className="block text-xs font-extrabold text-neutral-900 mb-1.5">
                  Tahapan Status Tindak Lanjut *
                </label>
                <select
                  value={modalStatus}
                  onChange={(e) => setModalStatus(e.target.value)}
                  className="w-full bg-[#F7F7F7] border border-neutral-300 px-4 py-3 text-xs font-bold text-neutral-900 focus:outline-none focus:border-[#E11D2E]"
                >
                  {STATUS_STAGES.filter((st) =>
                    getAllowedTargetStatuses(editingItem.status).has(st.code)
                  ).map((st) => (
                    <option key={st.code} value={st.code}>
                      {st.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-extrabold text-neutral-900 mb-1.5">
                    Instansi Tujuan / Koordinasi *
                  </label>
                  <select
                    value={modalAgency}
                    onChange={(e) => setModalAgency(e.target.value)}
                    className="w-full bg-[#F7F7F7] border border-neutral-300 px-3.5 py-3 text-xs font-medium text-neutral-900 focus:outline-none focus:border-[#E11D2E]"
                  >
                    {AGENCY_LIST.map((ag) => (
                      <option key={ag} value={ag}>
                        {ag}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-neutral-900 mb-1.5">
                    Nomor Surat Pengantar (Opsional)
                  </label>
                  <input
                    type="text"
                    value={modalLetterNo}
                    onChange={(e) => setModalLetterNo(e.target.value)}
                    placeholder="Otomatis jika dikosongkan..."
                    className="w-full bg-[#F7F7F7] border border-neutral-300 px-3.5 py-3 text-xs font-mono text-neutral-900 focus:outline-none focus:border-[#E11D2E]"
                  />
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs font-extrabold text-neutral-900">
                    Catatan Mediasi / Peninjauan Lapangan *
                  </label>
                </div>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {PRESET_FOLLOWUP_NOTES.filter((p) =>
                    getAllowedTargetStatuses(editingItem.status).has(p.status)
                  ).map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setModalStatus(preset.status);
                        setModalAgency(preset.agency);
                        setModalNotes(preset.note);
                      }}
                      className="px-2.5 py-1 bg-[#262629] hover:bg-[#E11D2E] text-white text-[11px] font-bold transition-colors cursor-pointer"
                    >
                      + {preset.label}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={3}
                  value={modalNotes}
                  onChange={(e) => setModalNotes(e.target.value)}
                  placeholder="Tuliskan hasil koordinasi bersama Ketua RT/RW atau tindak lanjut ke instansi..."
                  className="w-full bg-[#F7F7F7] border border-neutral-300 p-3.5 text-xs text-neutral-900 focus:outline-none focus:border-[#E11D2E]"
                />
              </div>

              <div className="pt-3 border-t border-neutral-200 flex flex-wrap items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => handleDownloadReferral(editingItem, modalAgency)}
                  className="px-4 py-2.5 bg-[#262629] hover:bg-neutral-800 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-[#E11D2E]" />
                  <span>Cetak Surat PDF</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingItem(null)}
                    className="px-4 py-2.5 bg-neutral-200 text-neutral-800 font-bold text-xs cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={savingModal}
                    className="px-6 py-2.5 bg-[#E11D2E] hover:bg-red-700 text-white font-extrabold text-xs cursor-pointer"
                  >
                    {savingModal ? 'Menyimpan...' : 'Simpan & Perbarui Status'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Custom Archive Modal (M-16) */}
      {archivingItem && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-white border border-neutral-300 border-t-4 border-t-[#E11D2E] max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-neutral-200">
              <div>
                <span className="text-[11px] font-extrabold text-[#E11D2E]">
                  #{archivingItem.ticketNumber}
                </span>
                <h3 className="text-base font-extrabold text-neutral-950">
                  Arsipkan Pengaduan Warga
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setArchivingItem(null)}
                className="p-1.5 text-neutral-400 hover:text-neutral-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-neutral-600 mb-4 leading-relaxed">
              Laporan yang diarsipkan tidak akan tampil di pelacakan publik maupun daftar aktif,
              tetapi tetap tersimpan aman dan dapat dipulihkan dari tab <strong>Diarsipkan</strong>.
            </p>
            <form onSubmit={handleConfirmArchive} noValidate className="space-y-4">
              <div>
                <label className="block text-xs font-extrabold text-neutral-900 mb-1.5">
                  Alasan Pengarsipan (Wajib Diisi) *
                </label>
                <textarea
                  rows={3}
                  value={archiveReason}
                  onChange={(e) => setArchiveReason(e.target.value)}
                  placeholder="Contoh: Laporan ganda atau telah selesai diselesaikan di luar sistem..."
                  className="w-full bg-[#F7F7F7] border border-neutral-300 p-3 text-xs text-neutral-900 focus:outline-none focus:border-[#E11D2E]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setArchivingItem(null)}
                  className="px-4 py-2.5 bg-neutral-200 text-neutral-800 font-bold text-xs cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingArchive}
                  className="px-5 py-2.5 bg-[#E11D2E] hover:bg-red-700 text-white font-extrabold text-xs cursor-pointer"
                >
                  {savingArchive ? 'Mengarsipkan...' : 'Konfirmasi Arsipkan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminDashboard;
