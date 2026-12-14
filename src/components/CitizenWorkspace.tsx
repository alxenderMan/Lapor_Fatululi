import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Droplets,
  Printer,
  RefreshCw,
  Search,
  Send,
  Upload,
  UserCheck,
} from 'lucide-react';
import {
  ActiveOfficerSession,
  CATEGORY_CARDS,
  CitizenTab,
  DUMMY_COMPLAINT_SCENARIOS,
  PANGKALAN_OPTIONS,
} from '../constants/kelurahanData.ts';
import { ComplaintItem } from '../types/complaint.ts';
import { EvidenceVisual } from './EvidenceVisual.tsx';

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, options: any) => string;
      reset: (id?: string) => void;
    };
  }
}

interface CitizenWorkspaceProps {
  workspaceRef: React.RefObject<HTMLDivElement | null>;
  citizenTab: CitizenTab;
  onChangeTab: (tab: CitizenTab) => void;
  totalComplaintsCount: number;
  officerSession: ActiveOfficerSession | null;

  // General form props
  formCategory: string;
  onChangeFormCategory: (val: string) => void;
  formRt: string;
  onChangeFormRt: (val: string) => void;
  formRw: string;
  onChangeFormRw: (val: string) => void;
  qrSourcePost: string;
  onSubmitGeneralComplaint: (payload: {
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
  }) => Promise<{ ok: boolean; ticket?: string; error?: string }>;

  // Subsidy form props
  onSubmitSubsidyComplaint: (payload: {
    nik: string;
    pangkalanLabel: string;
    rtNumber: string;
    rwNumber: string;
    addressDetail: string;
    kendalaDistribusi: string;
    description: string;
    turnstileToken?: string;
  }) => Promise<{ ok: boolean; ticket?: string; error?: string }>;

  // Track status props
  searchInput: string;
  onChangeSearchInput: (val: string) => void;
  onSearchSubmit: (e: React.FormEvent) => void;
  onExecuteTrackLookup: (raw: string, shouldScroll?: boolean) => Promise<void>;
  onRefreshTracked: () => Promise<void>;
  loadingTrack: boolean;
  trackedComplaint: ComplaintItem | null;
  onSelectTrackedComplaint: (item: ComplaintItem) => void;
  matchedTrackItems: ComplaintItem[];
  trackSearchMessage: { type: 'info' | 'error'; text: string } | null;

  onOpenAdminFromTrack: (ticketId?: number) => void;
  onDownloadReferralPdf: (item: ComplaintItem) => void;
  onShowToast: (msg: string) => void;
}

const VALID_IMAGE_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const TURNSTILE_SITE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY || '').trim();

export const CitizenWorkspace: React.FC<CitizenWorkspaceProps> = ({
  workspaceRef,
  citizenTab,
  onChangeTab,
  totalComplaintsCount,
  officerSession,
  formCategory,
  onChangeFormCategory,
  formRt,
  onChangeFormRt,
  formRw,
  onChangeFormRw,
  onSubmitGeneralComplaint,
  onSubmitSubsidyComplaint,
  searchInput,
  onChangeSearchInput,
  onSearchSubmit,
  onExecuteTrackLookup,
  onRefreshTracked,
  loadingTrack,
  trackedComplaint,
  onSelectTrackedComplaint,
  matchedTrackItems,
  trackSearchMessage,
  onOpenAdminFromTrack,
  onDownloadReferralPdf,
  onShowToast,
}) => {
  // General complaint local fields
  const [formNik, setFormNik] = useState('');
  const [formName, setFormName] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formPhoto, setFormPhoto] = useState('');
  const [submittingGeneral, setSubmittingGeneral] = useState(false);
  const [generalErrors, setGeneralErrors] = useState<Record<string, string>>({});
  const [generalFeedback, setGeneralFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
    ticket?: string;
  } | null>(null);

  // Subsidy local fields
  const [selectedPangkalan, setSelectedPangkalan] = useState(PANGKALAN_OPTIONS[0].label);
  const [kendalaDistribusi, setKendalaDistribusi] = useState(
    'Stok Kosong / Harga di Atas HET / Kuota Warga'
  );
  const [subsidiNik, setSubsidiNik] = useState('');
  const [subsidiKeterangan, setSubsidiKeterangan] = useState('');
  const [submittingSubsidi, setSubmittingSubsidi] = useState(false);
  const [subsidiErrors, setSubsidiErrors] = useState<Record<string, string>>({});
  const [subsidiFeedback, setSubsidiFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
    ticket?: string;
  } | null>(null);

  // Optional Turnstile CAPTCHA state
  const [turnstileToken, setTurnstileToken] = useState('');
  const turnstileRef = useRef<HTMLDivElement | null>(null);
  const turnstileWidgetId = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY || citizenTab !== 'buat_laporan') return;
    let cancelled = false;

    const mountWidget = () => {
      if (cancelled || !turnstileRef.current || !window.turnstile) return;
      turnstileRef.current.innerHTML = '';
      turnstileWidgetId.current = window.turnstile.render(turnstileRef.current, {
        sitekey: TURNSTILE_SITE_KEY,
        callback: (token: string) => setTurnstileToken(token),
        'expired-callback': () => setTurnstileToken(''),
      });
    };

    if (window.turnstile) {
      mountWidget();
    } else if (!document.getElementById('cf-turnstile-script')) {
      const s = document.createElement('script');
      s.id = 'cf-turnstile-script';
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      s.async = true;
      s.onload = mountWidget;
      document.head.appendChild(s);
    }

    return () => {
      cancelled = true;
    };
  }, [citizenTab]);

  const nikDigitCount = formNik.replace(/\D/g, '').length;
  const subsidiNikDigitCount = subsidiNik.replace(/\D/g, '').length;

  const copyTicketNumber = async (ticket: string) => {
    try {
      await navigator.clipboard.writeText(ticket);
      onShowToast(`Nomor tiket #${ticket} berhasil disalin.`);
    } catch {
      onShowToast(`Catat nomor tiket Anda: #${ticket}`);
    }
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!VALID_IMAGE_TYPES.has(file.type.toLowerCase())) {
      onShowToast('Format foto tidak didukung. Gunakan file gambar JPG, PNG, atau WEBP.');
      e.target.value = '';
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      onShowToast('Ukuran foto maksimal 3 MB. Silakan pilih foto yang lebih kecil.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFormPhoto(reader.result);
        onShowToast(`Foto "${file.name}" berhasil dilampirkan.`);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleGeneralSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGeneralFeedback(null);

    const errs: Record<string, string> = {};
    const cleanNik = formNik.replace(/\D/g, '');
    const cleanPhone = formPhone.replace(/[\s\-()]/g, '');
    const cleanRt = formRt.replace(/\D/g, '');
    const cleanRw = formRw.replace(/\D/g, '');

    if (cleanNik.length !== 16) {
      errs.nik = 'NIK harus 16 digit angka';
    }
    if (formName.trim().length < 2) {
      errs.name = 'Nama lengkap wajib diisi';
    }
    if (!/^(\+?62|0)[0-9]{8,13}$/.test(cleanPhone)) {
      errs.phone = 'Nomor HP tidak valid (contoh 0812xxxxxxx)';
    }
    if (!cleanRt) {
      errs.rt = 'Nomor RT wajib diisi';
    }
    if (!cleanRw) {
      errs.rw = 'Nomor RW wajib diisi';
    }
    if (formTitle.trim().length < 5) {
      errs.title = 'Judul laporan wajib diisi (minimal 5 karakter)';
    }
    if (formDesc.trim().length < 10) {
      errs.desc = 'Kronologi pengaduan wajib diisi (minimal 10 karakter)';
    }

    setGeneralErrors(errs);
    if (Object.keys(errs).length > 0) {
      setGeneralFeedback({
        type: 'error',
        text: 'Mohon periksa kembali kolom formulir yang ditandai merah di bawah ini.',
      });
      return;
    }

    setSubmittingGeneral(true);
    try {
      const result = await onSubmitGeneralComplaint({
        nik: cleanNik,
        reporterName: formName.trim(),
        reporterPhone: cleanPhone,
        rtNumber: cleanRt.padStart(3, '0'),
        rwNumber: cleanRw.padStart(3, '0'),
        category: formCategory,
        title: formTitle.trim(),
        description: formDesc.trim(),
        photoDataUrl: formPhoto,
        turnstileToken: turnstileToken || undefined,
      });

      if (result.ok && result.ticket) {
        setGeneralFeedback({
          type: 'success',
          text: `Laporan berhasil terdaftar dengan Nomor Tiket #${result.ticket}`,
          ticket: result.ticket,
        });
        setGeneralErrors({});
        setFormNik('');
        setFormName('');
        setFormPhone('');
        setFormTitle('');
        setFormDesc('');
        setFormPhoto('');
        if (window.turnstile && turnstileWidgetId.current) {
          window.turnstile.reset(turnstileWidgetId.current);
          setTurnstileToken('');
        }
      } else {
        setGeneralFeedback({
          type: 'error',
          text: result.error || 'Gagal mengirim pengaduan.',
        });
      }
    } finally {
      setSubmittingGeneral(false);
    }
  };

  const handleSubsidiSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubsidiFeedback(null);

    const errs: Record<string, string> = {};
    const cleanNik = subsidiNik.replace(/\D/g, '');
    if (cleanNik.length !== 16) {
      errs.nik = 'NIK harus 16 digit angka';
    }
    if (subsidiKeterangan.trim().length < 10) {
      errs.desc = 'Keterangan waktu kejadian, harga, atau kendala kuota wajib diisi (minimal 10 karakter)';
    }

    setSubsidiErrors(errs);
    if (Object.keys(errs).length > 0) {
      setSubsidiFeedback({
        type: 'error',
        text: 'Mohon lengkapi NIK 16 digit dan keterangan kendala dengan benar.',
      });
      return;
    }

    const pangkalanObj =
      PANGKALAN_OPTIONS.find((p) => p.label === selectedPangkalan) || PANGKALAN_OPTIONS[0];

    setSubmittingSubsidi(true);
    try {
      const result = await onSubmitSubsidyComplaint({
        nik: cleanNik,
        pangkalanLabel: pangkalanObj.label,
        rtNumber: pangkalanObj.rt,
        rwNumber: pangkalanObj.rw,
        addressDetail: pangkalanObj.address,
        kendalaDistribusi,
        description: subsidiKeterangan.trim(),
        turnstileToken: turnstileToken || undefined,
      });

      if (result.ok && result.ticket) {
        setSubsidiFeedback({
          type: 'success',
          text: `Laporan Subsidi berhasil dikirim dengan Nomor Tiket #${result.ticket}`,
          ticket: result.ticket,
        });
        setSubsidiErrors({});
        setSubsidiNik('');
        setSubsidiKeterangan('');
      } else {
        setSubsidiFeedback({
          type: 'error',
          text: result.error || 'Gagal mengirim laporan subsidi.',
        });
      }
    } finally {
      setSubmittingSubsidi(false);
    }
  };

  const getStepProgressIndex = (status: string) => {
    if (status === 'menunggu_verifikasi') return 1;
    if (status === 'ditinjau_kelurahan') return 2;
    if (status === 'koordinasi_rt_rw') return 3;
    if (status === 'diteruskan_instansi' || status === 'selesai') return 4;
    return 1;
  };

  const activeStepIdx = trackedComplaint ? getStepProgressIndex(trackedComplaint.status) : 1;

  return (
    <section ref={workspaceRef} className="bg-white py-14 border-b border-neutral-200">
      <div className="max-w-7xl mx-auto px-6">
        <p className="text-xs sm:text-sm text-neutral-700 mb-6">
          Untuk informasi lebih lanjut mengenai tata cara dan pelacakan laporan Pengaduan
          Masyarakat, kunjungi{' '}
          <button
            type="button"
            onClick={() => onChangeTab('lacak_status')}
            className="text-[#E11D2E] font-bold hover:underline cursor-pointer"
          >
            Cek Status Tiket Fatululi
          </button>
        </p>

        <h2 className="text-2xl sm:text-4xl font-normal tracking-tight text-neutral-900">
          <span>Jenis </span>
          <span className="text-[#E11D2E]">Pengaduan Masyarakat</span>
          <span> yang Ditangani Kelurahan Fatululi</span>
        </h2>

        <div className="mt-6 space-y-3.5 max-w-5xl">
          <div className="flex items-start gap-3.5">
            <span className="w-5 h-5 rounded-full bg-[#E11D2E] text-white flex items-center justify-center shrink-0 mt-0.5">
              <Check className="w-3.5 h-3.5 stroke-[3]" />
            </span>
            <p className="text-xs sm:text-sm text-neutral-700 leading-relaxed">
              Melibatkan permasalahan ketertiban umum, batas tanah, kebersihan lingkungan, atau
              fasilitas warga di wilayah RT/RW Kelurahan Fatululi yang memerlukan mediasi aparat
              kelurahan maupun penerusan surat pengantar resmi ke Polsek Oebobo, BPBD, dan Damkar;
              dan/atau
            </p>
          </div>

          <div className="flex items-start gap-3.5">
            <span className="w-5 h-5 rounded-full bg-[#E11D2E] text-white flex items-center justify-center shrink-0 mt-0.5">
              <Check className="w-3.5 h-3.5 stroke-[3]" />
            </span>
            <p className="text-xs sm:text-sm text-neutral-700 leading-relaxed">
              Menyangkut pengawasan distribusi minyak tanah bersubsidi pada pangkalan resmi di
              Kelurahan Fatululi (kelangkaan stok, pembagian kuota RT, atau harga jual di atas Harga
              Eceran Tertinggi / HET) serta laporan kategori Khusus/Rahasia dengan jaminan
              perlindungan identitas pelapor (NIK 16 digit KTP Kota Kupang).
            </p>
          </div>
        </div>

        <div className="mt-10">
          <div className="bg-[#EEEEEE] p-1.5 grid grid-cols-1 sm:grid-cols-3 gap-1.5 border border-neutral-300">
            <button
              type="button"
              onClick={() => onChangeTab('buat_laporan')}
              className={`py-3 px-4 text-xs sm:text-sm font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer ${
                citizenTab === 'buat_laporan'
                  ? 'bg-[#E11D2E] text-white shadow-xs'
                  : 'bg-white text-neutral-800 hover:bg-neutral-100'
              }`}
            >
              <Send className="w-4 h-4 shrink-0" />
              <span>Buat Pengaduan</span>
            </button>

            <button
              type="button"
              onClick={() => onChangeTab('lacak_status')}
              className={`py-3 px-4 text-xs sm:text-sm font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer ${
                citizenTab === 'lacak_status'
                  ? 'bg-[#E11D2E] text-white shadow-xs'
                  : 'bg-white text-neutral-800 hover:bg-neutral-100'
              }`}
            >
              <Clock className="w-4 h-4 shrink-0" />
              <span>Lacak Status ({totalComplaintsCount})</span>
            </button>

            <button
              type="button"
              onClick={() => onChangeTab('aduan_subsidi')}
              className={`py-3 px-4 text-xs sm:text-sm font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer ${
                citizenTab === 'aduan_subsidi'
                  ? 'bg-[#E11D2E] text-white shadow-xs'
                  : 'bg-white text-neutral-800 hover:bg-neutral-100'
              }`}
            >
              <Droplets className="w-4 h-4 shrink-0" />
              <span>Subsidi Minyak</span>
            </button>
          </div>

          {citizenTab === 'buat_laporan' && (
            <div className="bg-white border border-t-0 border-neutral-300 p-6 sm:p-10 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-5 mb-5 border-b border-neutral-200">
                <div>
                  <span className="text-[11px] font-extrabold text-[#E11D2E] uppercase tracking-widest">
                    Formulir Resmi Pengaduan Warga
                  </span>
                  <h3 className="text-xl sm:text-2xl font-extrabold text-neutral-950 mt-0.5">
                    Sampaikan Laporan Pengaduan Masyarakat
                  </h3>
                  <p className="text-xs text-neutral-600 mt-1">
                    Lengkapi identitas sesuai KTP Kota Kupang (16 digit NIK), pilih wilayah RT/RW,
                    dan uraikan kronologi secara jelas agar segera ditindaklanjuti.
                  </p>
                </div>
              </div>

              <div className="mb-6 p-4 bg-[#F9F9F9] border border-neutral-200">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                  <span className="text-xs font-extrabold text-neutral-900">
                    Contoh Format Pengaduan Warga (Klik untuk Mengisi Contoh Laporan):
                  </span>
                  <span className="text-[11px] text-neutral-500">
                    Membantu warga menyusun laporan yang jelas dan lengkap
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {DUMMY_COMPLAINT_SCENARIOS.map((dummy) => (
                    <button
                      key={dummy.id}
                      type="button"
                      onClick={() => {
                        onChangeFormCategory(dummy.category);
                        setFormNik(dummy.nik);
                        setFormName(dummy.name);
                        setFormPhone(dummy.phone);
                        onChangeFormRt(dummy.rt);
                        onChangeFormRw(dummy.rw);
                        setFormTitle(dummy.title);
                        setFormDesc(dummy.desc);
                        setGeneralErrors({});
                        setGeneralFeedback(null);
                        onShowToast(`Contoh format "${dummy.label}" telah dimuat ke formulir.`);
                      }}
                      className="p-2.5 text-left bg-white hover:bg-[#262629] hover:text-white border border-neutral-200 transition-colors cursor-pointer group"
                    >
                      <div className="text-[11px] font-extrabold text-[#E11D2E] group-hover:text-red-400">
                        {dummy.label}
                      </div>
                      <div className="text-[11px] font-bold mt-0.5 truncate">{dummy.title}</div>
                      <div className="text-[10px] text-neutral-500 group-hover:text-neutral-300 mt-0.5">
                        RT {dummy.rt} / RW {dummy.rw} · {dummy.name}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {generalFeedback && (
                <div
                  className={`mb-6 p-5 border text-xs font-medium flex flex-wrap items-center justify-between gap-4 ${
                    generalFeedback.type === 'success'
                      ? 'bg-emerald-50/70 border-emerald-300 text-neutral-900'
                      : 'bg-red-50 border-red-300 text-red-950'
                  }`}
                >
                  <div>
                    <p className="font-extrabold text-sm text-neutral-950">{generalFeedback.text}</p>
                    {generalFeedback.ticket && (
                      <div className="mt-2 inline-block bg-white border border-emerald-300 px-4 py-2 font-mono text-lg font-black text-[#E11D2E]">
                        {generalFeedback.ticket}
                      </div>
                    )}
                    <p className="text-xs mt-1.5 text-neutral-700">
                      Simpan Nomor Tiket Anda untuk memantau perkembangan verifikasi kelurahan,
                      mediasi RT/RW, hingga surat pengantar instansi melalui menu Lacak Status.
                    </p>
                  </div>
                  {generalFeedback.ticket && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => copyTicketNumber(generalFeedback.ticket || '')}
                        className="px-4 py-2.5 bg-white hover:bg-neutral-100 border border-neutral-300 text-neutral-950 font-extrabold text-xs inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5 text-[#E11D2E]" />
                        <span>Salin Nomor Tiket</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onExecuteTrackLookup(generalFeedback.ticket || '', true)}
                        className="px-4 py-2.5 bg-[#E11D2E] hover:bg-red-700 text-white font-extrabold text-xs shrink-0 cursor-pointer"
                      >
                        Lihat Status Laporan Ini
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenAdminFromTrack()}
                        className="px-4 py-2.5 bg-[#0B0B0C] hover:bg-[#262629] text-white font-extrabold text-xs shrink-0 cursor-pointer"
                      >
                        Tindak Lanjuti (Panel Petugas)
                      </button>
                    </div>
                  )}
                </div>
              )}

              <form onSubmit={handleGeneralSubmit} noValidate className="space-y-6">
                <div>
                  <label className="block text-xs font-extrabold text-neutral-900 uppercase tracking-wider mb-3">
                    Pilih Kategori Pengaduan *
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {CATEGORY_CARDS.map((cat) => {
                      const Icon = cat.icon;
                      const isSelected = formCategory === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => onChangeFormCategory(cat.id)}
                          className={`text-left p-4 border transition-all cursor-pointer flex flex-col justify-between ${
                            isSelected
                              ? 'bg-[#262629] text-white border-[#E11D2E] border-t-4 shadow-sm'
                              : 'border-neutral-300 bg-[#F7F7F7] hover:border-neutral-400 text-neutral-800'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className="text-xs font-extrabold">{cat.title}</span>
                            <div
                              className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                                isSelected
                                  ? 'bg-[#E11D2E] text-white'
                                  : 'bg-white border border-neutral-300 text-[#E11D2E]'
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5" />
                            </div>
                          </div>
                          <div
                            className={`text-[11px] leading-snug ${
                              isSelected ? 'text-neutral-300' : 'text-neutral-600'
                            }`}
                          >
                            {cat.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-extrabold text-neutral-900">
                      NIK KTP Warga Fatululi (16 Digit) *
                    </label>
                    <div className="flex items-center gap-3">
                      <span
                        className={`text-[11px] font-mono font-bold ${
                          nikDigitCount === 16
                            ? 'text-emerald-700'
                            : generalErrors.nik
                            ? 'text-[#E11D2E]'
                            : 'text-neutral-500'
                        }`}
                      >
                        {nikDigitCount}/16 digit
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setFormNik('5371042107790002');
                          setGeneralErrors((prev) => ({ ...prev, nik: '' }));
                          if (!formName) setFormName('Kornelis Ndun');
                          if (!formPhone) setFormPhone('085239110445');
                        }}
                        className="text-[11px] font-bold text-[#E11D2E] hover:underline cursor-pointer"
                      >
                        Contoh NIK
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={16}
                    value={formNik}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '').slice(0, 16);
                      setFormNik(val);
                      if (val.length === 16) {
                        setGeneralErrors((prev) => ({ ...prev, nik: '' }));
                      }
                    }}
                    placeholder="Masukkan 16 digit NIK KTP Kota Kupang (537104...)"
                    className={`w-full bg-[#F7F7F7] border px-4 py-3 text-xs font-mono font-bold text-neutral-900 focus:outline-none focus:bg-white transition-colors ${
                      generalErrors.nik
                        ? 'border-[#E11D2E] bg-red-50/40'
                        : 'border-neutral-300 focus:border-[#E11D2E]'
                    }`}
                  />
                  {generalErrors.nik && (
                    <p className="mt-1 text-[11px] font-bold text-[#E11D2E]">{generalErrors.nik}</p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-extrabold text-neutral-900 mb-1.5">
                      Nama Lengkap Pelapor *
                    </label>
                    <input
                      type="text"
                      value={formName}
                      onChange={(e) => {
                        setFormName(e.target.value);
                        if (e.target.value.trim().length >= 2) {
                          setGeneralErrors((prev) => ({ ...prev, name: '' }));
                        }
                      }}
                      placeholder="Sesuai KTP (Disamarkan jika Rahasia)"
                      className={`w-full bg-[#F7F7F7] border px-4 py-3 text-xs text-neutral-900 focus:outline-none focus:bg-white ${
                        generalErrors.name
                          ? 'border-[#E11D2E] bg-red-50/40'
                          : 'border-neutral-300 focus:border-[#E11D2E]'
                      }`}
                    />
                    {generalErrors.name && (
                      <p className="mt-1 text-[11px] font-bold text-[#E11D2E]">
                        {generalErrors.name}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-extrabold text-neutral-900 mb-1.5">
                      Nomor HP / WhatsApp Aktif *
                    </label>
                    <input
                      type="tel"
                      value={formPhone}
                      onChange={(e) => {
                        setFormPhone(e.target.value);
                        if (/^(\+?62|0)[0-9]{8,13}$/.test(e.target.value.replace(/[\s\-()]/g, ''))) {
                          setGeneralErrors((prev) => ({ ...prev, phone: '' }));
                        }
                      }}
                      placeholder="0812xxxxxxxx"
                      className={`w-full bg-[#F7F7F7] border px-4 py-3 text-xs font-mono text-neutral-900 focus:outline-none focus:bg-white ${
                        generalErrors.phone
                          ? 'border-[#E11D2E] bg-red-50/40'
                          : 'border-neutral-300 focus:border-[#E11D2E]'
                      }`}
                    />
                    {generalErrors.phone && (
                      <p className="mt-1 text-[11px] font-bold text-[#E11D2E]">
                        {generalErrors.phone}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-xs font-extrabold text-neutral-900 mb-1.5">
                      Nomor RT *
                    </label>
                    <input
                      type="text"
                      maxLength={3}
                      value={formRt}
                      onChange={(e) => {
                        onChangeFormRt(e.target.value.replace(/\D/g, ''));
                        setGeneralErrors((prev) => ({ ...prev, rt: '' }));
                      }}
                      placeholder="012"
                      className={`w-full bg-[#F7F7F7] border px-3.5 py-3 text-xs font-mono font-bold text-neutral-900 focus:outline-none focus:bg-white ${
                        generalErrors.rt
                          ? 'border-[#E11D2E] bg-red-50/40'
                          : 'border-neutral-300 focus:border-[#E11D2E]'
                      }`}
                    />
                    {generalErrors.rt && (
                      <p className="mt-1 text-[11px] font-bold text-[#E11D2E]">{generalErrors.rt}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-extrabold text-neutral-900 mb-1.5">
                      Nomor RW *
                    </label>
                    <input
                      type="text"
                      maxLength={3}
                      value={formRw}
                      onChange={(e) => {
                        onChangeFormRw(e.target.value.replace(/\D/g, ''));
                        setGeneralErrors((prev) => ({ ...prev, rw: '' }));
                      }}
                      placeholder="004"
                      className={`w-full bg-[#F7F7F7] border px-3.5 py-3 text-xs font-mono font-bold text-neutral-900 focus:outline-none focus:bg-white ${
                        generalErrors.rw
                          ? 'border-[#E11D2E] bg-red-50/40'
                          : 'border-neutral-300 focus:border-[#E11D2E]'
                      }`}
                    />
                    {generalErrors.rw && (
                      <p className="mt-1 text-[11px] font-bold text-[#E11D2E]">{generalErrors.rw}</p>
                    )}
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-extrabold text-neutral-900 mb-1.5">
                      Judul / Pokok Laporan *
                    </label>
                    <input
                      type="text"
                      value={formTitle}
                      onChange={(e) => {
                        setFormTitle(e.target.value);
                        if (e.target.value.trim().length >= 5) {
                          setGeneralErrors((prev) => ({ ...prev, title: '' }));
                        }
                      }}
                      placeholder="Ringkasan masalah di lokasi..."
                      className={`w-full bg-[#F7F7F7] border px-4 py-3 text-xs text-neutral-900 focus:outline-none focus:bg-white ${
                        generalErrors.title
                          ? 'border-[#E11D2E] bg-red-50/40'
                          : 'border-neutral-300 focus:border-[#E11D2E]'
                      }`}
                    />
                    {generalErrors.title && (
                      <p className="mt-1 text-[11px] font-bold text-[#E11D2E]">
                        {generalErrors.title}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-neutral-900 mb-1.5">
                    Rincian Kronologi &amp; Patokan Lokasi *
                  </label>
                  <textarea
                    rows={3}
                    value={formDesc}
                    onChange={(e) => {
                      setFormDesc(e.target.value);
                      if (e.target.value.trim().length >= 10) {
                        setGeneralErrors((prev) => ({ ...prev, desc: '' }));
                      }
                    }}
                    placeholder="Jelaskan permasalahan secara singkat dan jelas untuk memudahkan peninjauan petugas..."
                    className={`w-full bg-[#F7F7F7] border p-3.5 text-xs text-neutral-900 focus:outline-none focus:bg-white ${
                      generalErrors.desc
                        ? 'border-[#E11D2E] bg-red-50/40'
                        : 'border-neutral-300 focus:border-[#E11D2E]'
                    }`}
                  />
                  {generalErrors.desc && (
                    <p className="mt-1 text-[11px] font-bold text-[#E11D2E]">
                      {generalErrors.desc}
                    </p>
                  )}
                </div>

                {TURNSTILE_SITE_KEY && <div ref={turnstileRef} className="pt-1" />}

                <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-neutral-200">
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#EEEEEE] hover:bg-neutral-300 text-neutral-900 font-bold text-xs cursor-pointer transition-colors">
                      <Upload className="w-4 h-4 text-[#E11D2E]" />
                      <span>{formPhoto ? 'Ganti Foto Lapangan' : 'Lampirkan Foto Lapangan'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handlePhotoUpload}
                        className="hidden"
                      />
                    </label>
                    {formPhoto && (
                      <div className="flex items-center gap-2 bg-[#F7F7F7] border border-neutral-300 px-2.5 py-1.5">
                        <img
                          src={formPhoto}
                          alt="Pratinjau foto laporan"
                          className="w-8 h-8 object-cover border border-neutral-300"
                        />
                        <span className="text-[11px] font-semibold text-emerald-700">
                          Foto siap dikirim
                        </span>
                        <button
                          type="button"
                          onClick={() => setFormPhoto('')}
                          className="text-[11px] font-bold text-[#E11D2E] hover:underline cursor-pointer ml-1"
                        >
                          Hapus
                        </button>
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={submittingGeneral}
                    className="px-7 py-3.5 bg-[#E11D2E] hover:bg-red-700 disabled:opacity-50 text-white font-extrabold text-xs sm:text-sm inline-flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span>{submittingGeneral ? 'Mengirim Laporan...' : 'Kirim Laporan Resmi'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {citizenTab === 'lacak_status' && (
            <div className="bg-white border border-t-0 border-neutral-300 p-6 sm:p-10 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-5 border-b border-neutral-200">
                <div>
                  <span className="text-[11px] font-extrabold text-[#E11D2E] uppercase tracking-widest">
                    Transparansi Penanganan Laporan Warga
                  </span>
                  <h3 className="text-xl sm:text-2xl font-extrabold text-neutral-950 mt-0.5">
                    Lacak Status &amp; Perkembangan Tindak Lanjut Pengaduan
                  </h3>
                  <p className="text-xs text-neutral-600 mt-1">
                    Masukkan Nomor Tiket Pengaduan atau 16 digit NIK KTP Pelapor untuk melihat
                    tahapan penanganan, catatan petugas, dan surat pengantar instansi.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onRefreshTracked}
                    className="px-3.5 py-2 bg-[#262629] hover:bg-neutral-800 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingTrack ? 'animate-spin' : ''}`} />
                    <span>Perbarui Status Terbaru</span>
                  </button>
                </div>
              </div>

              <form
                onSubmit={onSearchSubmit}
                noValidate
                className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
              >
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => onChangeSearchInput(e.target.value)}
                  placeholder="Masukkan Nomor Tiket Pengaduan (#FTL-...) atau 16 digit NIK KTP..."
                  className="flex-1 bg-[#F7F7F7] border border-neutral-300 px-4 py-3 text-xs sm:text-sm font-bold text-neutral-900 focus:outline-none focus:border-[#E11D2E] focus:bg-white"
                />
                <button
                  type="submit"
                  className="bg-[#E11D2E] hover:bg-red-700 text-white font-extrabold text-xs sm:text-sm px-7 py-3 transition-colors shrink-0 cursor-pointer"
                >
                  Cari Laporan
                </button>
              </form>

              {trackSearchMessage && (
                <div
                  className={`mt-4 p-3.5 border text-xs font-bold flex flex-wrap items-center justify-between gap-2 ${
                    trackSearchMessage.type === 'error'
                      ? 'bg-red-50 border-red-300 text-red-950'
                      : 'bg-emerald-50/60 border-emerald-300 text-neutral-900'
                  }`}
                >
                  <span>{trackSearchMessage.text}</span>
                  {matchedTrackItems.length > 1 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {matchedTrackItems.map((m) => (
                        <button
                          key={m.ticketNumber}
                          type="button"
                          onClick={() => onSelectTrackedComplaint(m)}
                          className={`px-2.5 py-1 font-mono text-[11px] font-bold cursor-pointer ${
                            trackedComplaint?.id === m.id
                              ? 'bg-[#E11D2E] text-white'
                              : 'bg-white border border-neutral-300 text-neutral-800'
                          }`}
                        >
                          #{m.ticketNumber}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {!trackedComplaint && (
                <div className="mt-6 p-6 bg-[#F9F9F9] border border-neutral-200 text-center space-y-2">
                  <p className="text-sm font-extrabold text-neutral-900">
                    Masukkan Nomor Tiket atau 16 Digit NIK KTP Anda
                  </p>
                  <p className="text-xs text-neutral-600 max-w-xl mx-auto leading-relaxed">
                    Untuk melindungi privasi pelapor, rincian laporan hanya ditampilkan setelah Anda
                    memasukkan Nomor Tiket resmi atau 16 digit NIK KTP pada kolom pencarian di atas.
                  </p>
                </div>
              )}

              {trackedComplaint && (
                <div
                  key={trackedComplaint.ticketNumber}
                  className="mt-6 bg-[#262629] text-white border border-neutral-700 p-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-neutral-700">
                    <div>
                      <span className="text-[11px] font-bold text-[#E11D2E] tracking-wide block">
                        {trackedComplaint.isConfidential ||
                        trackedComplaint.category === 'khusus_rahasia'
                          ? 'Kategori Khusus / Rahasia · Privasi Pelapor Dilindungi'
                          : trackedComplaint.category === 'subsidi_minyak_tanah'
                          ? 'Kategori Distribusi Subsidi Minyak Tanah'
                          : trackedComplaint.category === 'musibah_darurat'
                          ? 'Kategori Musibah / Darurat Prioritas'
                          : 'Kategori Umum / Lingkungan & Mediasi'}
                      </span>
                      <h4 className="text-base sm:text-xl font-extrabold text-white mt-1">
                        {trackedComplaint.title}
                      </h4>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-3 py-1.5 bg-[#1A1A1D] border border-neutral-600 text-white font-mono text-xs font-extrabold">
                        Tiket #{trackedComplaint.ticketNumber}
                      </span>
                      <span
                        className={`px-3.5 py-1.5 text-xs font-extrabold ${
                          trackedComplaint.status === 'selesai'
                            ? 'bg-emerald-600 text-white'
                            : trackedComplaint.status === 'diteruskan_instansi'
                            ? 'bg-[#E11D2E] text-white'
                            : 'bg-amber-400 text-neutral-950'
                        }`}
                      >
                        {trackedComplaint.status === 'menunggu_verifikasi'
                          ? 'Tahap 1: Menunggu Verifikasi Kelurahan'
                          : trackedComplaint.status === 'ditinjau_kelurahan'
                          ? 'Tahap 2: Diverifikasi Kelurahan'
                          : trackedComplaint.status === 'koordinasi_rt_rw'
                          ? 'Tahap 3: Koordinasi RT/RW & Mediasi'
                          : trackedComplaint.status === 'diteruskan_instansi'
                          ? 'Tahap 4: Diteruskan ke Instansi Terkait'
                          : 'Tahap 5: Selesai Ditindaklanjuti'}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                    <div
                      className={
                        trackedComplaint.photoDataUrl ? 'lg:col-span-8' : 'lg:col-span-12'
                      }
                    >
                      <span className="text-[11px] font-bold tracking-wide text-neutral-400 block mb-1">
                        Uraian Kronologi Laporan Warga
                      </span>
                      <p className="text-xs sm:text-sm text-neutral-200 leading-relaxed max-w-3xl">
                        {trackedComplaint.description}
                      </p>
                    </div>
                    {trackedComplaint.photoDataUrl && (
                      <div className="lg:col-span-4">
                        <EvidenceVisual
                          photoDataUrl={trackedComplaint.photoDataUrl}
                          category={trackedComplaint.category}
                          title={trackedComplaint.title}
                          subCategory={trackedComplaint.subCategory}
                          className="h-36 w-full"
                        />
                      </div>
                    )}
                  </div>

                  <div className="mt-5 pt-4 border-t border-neutral-700 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                    <div className="bg-[#1F1F23] p-3 border border-neutral-700/80">
                      <span className="text-neutral-400 block text-[11px]">Identitas Pelapor</span>
                      <span className="font-bold text-white block mt-0.5">
                        {trackedComplaint.reporterName}
                      </span>
                      <span className="text-[11px] text-neutral-400 font-mono">
                        NIK: {trackedComplaint.nikMasked}
                      </span>
                    </div>
                    <div className="bg-[#1F1F23] p-3 border border-neutral-700/80">
                      <span className="text-neutral-400 block text-[11px]">Lokasi Wilayah</span>
                      <span className="font-bold text-white block mt-0.5">
                        RT {trackedComplaint.rtNumber} / RW {trackedComplaint.rwNumber}
                      </span>
                      <span className="text-[11px] text-neutral-400">
                        Kelurahan Fatululi, Kota Kupang
                      </span>
                    </div>
                    <div className="bg-[#1F1F23] p-3 border border-neutral-700/80">
                      <span className="text-neutral-400 block text-[11px]">
                        Unit / Instansi Penanganan
                      </span>
                      <span className="font-bold text-white block mt-0.5">
                        {trackedComplaint.targetAgency || 'Internal Kelurahan Fatululi'}
                      </span>
                    </div>
                    <div className="bg-[#1F1F23] p-3 border border-neutral-700/80">
                      <span className="text-neutral-400 block text-[11px]">
                        Nomor Surat Pengantar
                      </span>
                      <span className="font-mono font-bold text-[#E11D2E] block mt-0.5">
                        {trackedComplaint.officialLetterNumber || 'Dalam Proses Verifikasi'}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 p-4 bg-[#1A1A1D] border border-neutral-700 flex flex-wrap items-center justify-between gap-4">
                    <div className="text-xs space-y-1 max-w-2xl">
                      <span className="text-[#E11D2E] font-bold tracking-wide block text-[11px]">
                        Keterangan Resmi Tindak Lanjut Kelurahan
                      </span>
                      <p className="text-neutral-100 font-medium leading-relaxed">
                        {trackedComplaint.adminNotes ||
                          'Laporan telah teregistrasi dan sedang dalam antrean verifikasi aparat kelurahan.'}
                      </p>
                      {trackedComplaint.verifiedByName && (
                        <span className="block text-[11px] text-emerald-400 font-semibold pt-0.5">
                          Petugas Verifikator: {trackedComplaint.verifiedByName}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {!trackedComplaint.isConfidential && (
                        <button
                          type="button"
                          onClick={() => onDownloadReferralPdf(trackedComplaint)}
                          className="px-3.5 py-2.5 bg-white hover:bg-neutral-200 text-neutral-950 font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Printer className="w-3.5 h-3.5 text-[#E11D2E]" />
                          <span>Unduh Surat Pengantar (.PDF)</span>
                        </button>
                      )}
                      {officerSession && (
                        <button
                          type="button"
                          onClick={() => onOpenAdminFromTrack(trackedComplaint.id)}
                          className="px-3.5 py-2.5 bg-[#E11D2E] hover:bg-red-700 text-white font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Perbarui Status (Petugas)</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {trackedComplaint && (
                <div className="mt-8 pl-2 space-y-0">
                  <div className="flex items-start gap-4">
                    <div className="flex flex-col items-center">
                      <div className="w-7 h-7 rounded-full bg-[#E11D2E] text-white font-bold text-xs flex items-center justify-center shrink-0 tabular-nums">
                        1
                      </div>
                      <div className="w-0.5 h-14 bg-[#E11D2E]" />
                    </div>
                    <div className="pb-5">
                      <h5 className="text-xs sm:text-sm font-extrabold text-neutral-900">
                        Laporan Diterima Sistem &amp; Pos RT {trackedComplaint.rtNumber}
                      </h5>
                      <p className="text-xs text-neutral-600 mt-1 leading-relaxed">
                        Laporan warga telah tercatat secara resmi di Kelurahan Fatululi dengan nomor
                        tiket #{trackedComplaint.ticketNumber}.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-4">
                    <div className="flex flex-col items-center">
                      <div
                        className={`w-7 h-7 rounded-full font-bold text-xs flex items-center justify-center shrink-0 tabular-nums ${
                          activeStepIdx >= 2
                            ? 'bg-[#E11D2E] text-white'
                            : 'bg-neutral-200 text-neutral-600'
                        }`}
                      >
                        2
                      </div>
                      <div
                        className={`w-0.5 h-14 ${
                          activeStepIdx >= 3 ? 'bg-[#E11D2E]' : 'bg-neutral-200'
                        }`}
                      />
                    </div>
                    <div className="pb-5">
                      <h5 className="text-xs sm:text-sm font-extrabold text-neutral-900">
                        Verifikasi Administrasi &amp; NIK Warga Fatululi
                      </h5>
                      <p className="text-xs text-neutral-600 mt-1 leading-relaxed">
                        Kasi Trantib memeriksa keabsahan laporan dan meneruskan koordinasi ke Ketua
                        RT {trackedComplaint.rtNumber}.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-4">
                    <div className="flex flex-col items-center">
                      <div
                        className={`w-7 h-7 rounded-full font-extrabold text-xs flex items-center justify-center shrink-0 tabular-nums ${
                          activeStepIdx === 3
                            ? 'bg-[#262629] text-white ring-2 ring-[#E11D2E]'
                            : activeStepIdx > 3
                            ? 'bg-[#E11D2E] text-white'
                            : 'bg-neutral-200 text-neutral-500'
                        }`}
                      >
                        3
                      </div>
                      <div className="h-14 border-l-2 border-dashed border-neutral-300" />
                    </div>
                    <div className="pb-5">
                      <h5
                        className={`text-xs sm:text-sm font-extrabold ${
                          activeStepIdx === 3 ? 'text-[#E11D2E]' : 'text-neutral-900'
                        }`}
                      >
                        Koordinasi RT/RW &amp; Mediasi Lapangan
                      </h5>
                      <p className="text-xs text-neutral-600 mt-1 leading-relaxed">
                        {trackedComplaint.adminNotes ||
                          `Petugas Kelurahan bersama Ketua RT ${trackedComplaint.rtNumber} melakukan peninjauan langsung ke lokasi aduan.`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-4">
                    <div className="flex flex-col items-center">
                      <div
                        className={`w-7 h-7 rounded-full font-bold text-xs flex items-center justify-center shrink-0 tabular-nums ${
                          activeStepIdx >= 4
                            ? 'bg-[#E11D2E] text-white'
                            : 'bg-neutral-200 text-neutral-500'
                        }`}
                      >
                        4
                      </div>
                    </div>
                    <div>
                      <h5
                        className={`text-xs sm:text-sm font-extrabold ${
                          activeStepIdx >= 4 ? 'text-neutral-950' : 'text-neutral-400'
                        }`}
                      >
                        Penyelesaian &amp; Penerbitan Surat Pengantar Instansi
                      </h5>
                      <p className="text-xs text-neutral-500 mt-1 leading-relaxed">
                        {activeStepIdx >= 4
                          ? `Tindak lanjut selesai. Surat Resmi Nomor ${
                              trackedComplaint.officialLetterNumber ||
                              'Diterbitkan oleh Kelurahan Fatululi'
                            } diterbitkan untuk ${trackedComplaint.targetAgency}.`
                          : 'Menunggu hasil mediasi akhir atau penerbitan surat pengantar dinas.'}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {trackedComplaint && trackedComplaint.logs && trackedComplaint.logs.length > 0 && (
                <div className="mt-8 pt-6 border-t border-neutral-200">
                  <h4 className="text-xs font-extrabold tracking-wide text-neutral-900 mb-3">
                    Riwayat Penanganan Resmi Kelurahan ({trackedComplaint.logs.length} Tahapan
                    Tercatat)
                  </h4>
                  <div className="space-y-2">
                    {trackedComplaint.logs.map((log) => (
                      <div
                        key={log.id}
                        className="p-3.5 bg-[#F9F9F9] border border-neutral-200 flex flex-wrap items-start justify-between gap-2 text-xs"
                      >
                        <div>
                          <span className="font-extrabold text-[#E11D2E] uppercase">
                            {log.status.replace(/_/g, ' ')}
                          </span>
                          <span className="mx-1.5 text-neutral-400">·</span>
                          <span className="text-neutral-800 font-medium">{log.note}</span>
                        </div>
                        <div className="text-[11px] text-neutral-500 font-bold shrink-0">
                          {log.actorName} ({log.actorRole})
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {citizenTab === 'aduan_subsidi' && (
            <div className="bg-white border border-t-0 border-neutral-300 p-6 sm:p-10 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center gap-2 bg-[#262629] text-white text-[11px] font-extrabold px-3.5 py-1.5 tracking-wide">
                  <Droplets className="w-3.5 h-3.5 text-[#E11D2E]" />
                  <span>Kanal Pengawasan Subsidi Warga</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPangkalan(PANGKALAN_OPTIONS[0].label);
                    setKendalaDistribusi('Stok Kosong / Harga di Atas HET / Kuota Warga');
                    setSubsidiNik('5371045203900001');
                    setSubsidiKeterangan(
                      'Pada pukul 08.30 WITA di Pangkalan Oebobo RT 008, stok minyak tanah subsidi dinyatakan habis namun masih ada antrean warga pemilik kartu kendali yang belum mendapat jatah kuota.'
                    );
                    setSubsidiErrors({});
                    onShowToast('Contoh format laporan subsidi telah dimuat ke formulir.');
                  }}
                  className="px-3.5 py-2 bg-red-50 hover:bg-red-100 border border-[#E11D2E]/40 text-[#E11D2E] font-extrabold text-xs cursor-pointer whitespace-nowrap"
                >
                  Gunakan Contoh Laporan Subsidi
                </button>
              </div>

              <h3 className="text-xl sm:text-2xl font-extrabold text-neutral-950 mt-4">
                Aduan Distribusi Minyak Tanah &amp; Bantuan Sosial
              </h3>
              <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed mt-1.5">
                Laporkan kelangkaan stok, harga jual melebihi HET, atau kendala pembagian kuota pada
                pangkalan resmi di wilayah Kelurahan Fatululi.
              </p>

              {subsidiFeedback && (
                <div
                  className={`mt-5 p-4 border text-xs font-medium flex flex-wrap items-center justify-between gap-3 ${
                    subsidiFeedback.type === 'success'
                      ? 'bg-emerald-50/70 border-emerald-300 text-neutral-900'
                      : 'bg-red-50 border-red-300 text-red-950'
                  }`}
                >
                  <div>
                    <span className="font-bold block">{subsidiFeedback.text}</span>
                    {subsidiFeedback.ticket && (
                      <div className="mt-2 inline-block bg-white border border-emerald-300 px-3 py-1.5 font-mono text-base font-black text-[#E11D2E]">
                        {subsidiFeedback.ticket}
                      </div>
                    )}
                  </div>
                  {subsidiFeedback.ticket && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => copyTicketNumber(subsidiFeedback.ticket || '')}
                        className="px-3.5 py-2 bg-white hover:bg-neutral-100 border border-neutral-300 text-neutral-950 font-bold text-xs inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5 text-[#E11D2E]" />
                        <span>Salin Nomor Tiket</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onExecuteTrackLookup(subsidiFeedback.ticket || '', true)}
                        className="px-4 py-2 bg-[#E11D2E] hover:bg-red-700 text-white font-bold text-xs shrink-0 cursor-pointer"
                      >
                        Lihat Status Tiket
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenAdminFromTrack()}
                        className="px-4 py-2 bg-[#0B0B0C] hover:bg-[#262629] text-white font-bold text-xs shrink-0 cursor-pointer"
                      >
                        Tindak Lanjut (Panel Petugas)
                      </button>
                    </div>
                  )}
                </div>
              )}

              <form onSubmit={handleSubsidiSubmit} noValidate className="mt-6 space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-extrabold text-neutral-900 mb-1.5">
                      Lokasi Pangkalan / Agen Minyak Tanah *
                    </label>
                    <select
                      value={selectedPangkalan}
                      onChange={(e) => setSelectedPangkalan(e.target.value)}
                      className="w-full bg-[#F7F7F7] border border-neutral-300 px-4 py-3 text-xs font-bold text-neutral-900 focus:outline-none focus:border-[#E11D2E] focus:bg-white"
                    >
                      {PANGKALAN_OPTIONS.map((p) => (
                        <option key={p.label} value={p.label}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-extrabold text-neutral-900 mb-1.5">
                      Jenis Kendala di Lapangan *
                    </label>
                    <select
                      value={kendalaDistribusi}
                      onChange={(e) => setKendalaDistribusi(e.target.value)}
                      className="w-full bg-[#F7F7F7] border border-neutral-300 px-4 py-3 text-xs font-bold text-neutral-900 focus:outline-none focus:border-[#E11D2E] focus:bg-white"
                    >
                      <option value="Stok Kosong / Harga di Atas HET / Kuota Warga">
                        Stok Kosong / Harga di Atas HET / Kuota Warga
                      </option>
                      <option value="Antrean Panjang & Pembelian Jeriken Berlebih">
                        Antrean Panjang &amp; Pembelian Jeriken Berlebih
                      </option>
                      <option value="Keterlambatan Pasokan Truk Tangki Agen">
                        Keterlambatan Pasokan Truk Tangki Agen
                      </option>
                      <option value="Kendala Pembagian Bantuan Sosial / Beras">
                        Kendala Pembagian Bantuan Sosial / Beras
                      </option>
                    </select>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-extrabold text-neutral-900">
                      NIK Pelapor (16 Digit KTP) *
                    </label>
                    <div className="flex items-center gap-3">
                      <span
                        className={`text-[11px] font-mono font-bold ${
                          subsidiNikDigitCount === 16 ? 'text-emerald-700' : 'text-neutral-500'
                        }`}
                      >
                        {subsidiNikDigitCount}/16 digit
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSubsidiNik('5371045203900001');
                          setSubsidiErrors((prev) => ({ ...prev, nik: '' }));
                        }}
                        className="text-[11px] font-bold text-[#E11D2E] hover:underline cursor-pointer"
                      >
                        Isi Contoh NIK
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={16}
                    value={subsidiNik}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '').slice(0, 16);
                      setSubsidiNik(val);
                      if (val.length === 16) {
                        setSubsidiErrors((prev) => ({ ...prev, nik: '' }));
                      }
                    }}
                    placeholder="Masukkan 16 digit NIK KTP"
                    className={`w-full bg-[#F7F7F7] border px-4 py-3 text-xs font-mono font-bold text-neutral-900 focus:outline-none focus:bg-white ${
                      subsidiErrors.nik
                        ? 'border-[#E11D2E] bg-red-50/40'
                        : 'border-neutral-300 focus:border-[#E11D2E]'
                    }`}
                  />
                  {subsidiErrors.nik && (
                    <p className="mt-1 text-[11px] font-bold text-[#E11D2E]">{subsidiErrors.nik}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-neutral-900 mb-1.5">
                    Keterangan Waktu Kejadian &amp; Harga *
                  </label>
                  <textarea
                    rows={3}
                    value={subsidiKeterangan}
                    onChange={(e) => {
                      setSubsidiKeterangan(e.target.value);
                      if (e.target.value.trim().length >= 10) {
                        setSubsidiErrors((prev) => ({ ...prev, desc: '' }));
                      }
                    }}
                    placeholder="Sebutkan jam kejadian, harga per liter yang diminta, atau kondisi antrean..."
                    className={`w-full bg-[#F7F7F7] border p-3.5 text-xs text-neutral-900 focus:outline-none focus:bg-white ${
                      subsidiErrors.desc
                        ? 'border-[#E11D2E] bg-red-50/40'
                        : 'border-neutral-300 focus:border-[#E11D2E]'
                    }`}
                  />
                  {subsidiErrors.desc && (
                    <p className="mt-1 text-[11px] font-bold text-[#E11D2E]">
                      {subsidiErrors.desc}
                    </p>
                  )}
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submittingSubsidi}
                    className="px-7 py-3.5 bg-[#E11D2E] hover:bg-red-700 disabled:opacity-50 text-white font-extrabold text-xs sm:text-sm transition-colors cursor-pointer"
                  >
                    {submittingSubsidi ? 'Mengirim Laporan...' : 'Kirim Laporan Subsidi'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
