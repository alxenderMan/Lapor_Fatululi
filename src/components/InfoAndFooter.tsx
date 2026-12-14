import React from 'react';
import { Bell, Check, ChevronDown, ChevronUp, Globe, Mail, MapPin, PhoneCall, QrCode, Search, ShieldCheck } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { CitizenTab } from '../constants/kelurahanData.ts';

interface InfoAndFooterProps {
  syaratRef: React.RefObject<HTMLDivElement | null>;
  perlindunganRef: React.RefObject<HTMLDivElement | null>;
  openAccordion: number | null;
  onToggleAccordion: (index: number) => void;
  selectedQrPosRt: string;
  onSelectQrPosRt: (rt: string, rw?: string) => void;
  onOpenReportFromQr: (rt: string) => void;
  onScrollToWorkspace: (tab: CitizenTab) => void;
  onOpenPortalPetugas: () => void;
  showFooter?: boolean;
  showMainInfo?: boolean;
}

export const InfoAndFooter: React.FC<InfoAndFooterProps> = ({
  syaratRef,
  perlindunganRef,
  openAccordion,
  onToggleAccordion,
  selectedQrPosRt,
  onSelectQrPosRt,
  onOpenReportFromQr,
  onScrollToWorkspace,
  onOpenPortalPetugas,
  showFooter = true,
  showMainInfo = true,
}) => {
  return (
    <>
      {showMainInfo && (
        <>
          <section ref={syaratRef} className="bg-[#EEEEEE] py-16 border-b border-neutral-300">
            <div className="max-w-5xl mx-auto px-6">
              <div className="text-center max-w-3xl mx-auto">
                <h2 className="text-2xl sm:text-4xl font-normal tracking-tight text-neutral-900">
                  <span className="text-[#E11D2E]">Syarat dan Ketentuan</span>
                  <span> Laporan Pengaduan Masyarakat</span>
                </h2>
                <p className="text-xs sm:text-sm text-neutral-700 mt-3 leading-relaxed">
                  Untuk membuat laporan pengaduan masyarakat di wilayah Kelurahan Fatululi, warga
                  diharapkan memperhatikan kelengkapan format laporan, alur verifikasi RT/RW, serta
                  data dukung agar laporan dapat segera ditindaklanjuti.
                </p>
              </div>

              <div className="mt-10 space-y-4">
                <div className="bg-white shadow-sm border border-neutral-200/90">
                  <button
                    type="button"
                    onClick={() => onToggleAccordion(1)}
                    className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 cursor-pointer hover:bg-neutral-50 transition-colors"
                  >
                    <span className="text-xs sm:text-sm font-extrabold text-neutral-900">
                      Format Laporan Pengaduan yang Baik &amp; Alur Penanganan 4 Tahap Kelurahan
                    </span>
                    {openAccordion === 1 ? (
                      <ChevronUp className="w-4 h-4 text-[#E11D2E] shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#E11D2E] shrink-0" />
                    )}
                  </button>

                  {openAccordion === 1 && (
                    <div className="px-6 pb-6 pt-2 border-t border-neutral-100">
                      <p className="text-xs text-neutral-600 mb-5 leading-relaxed">
                        Setiap pengaduan yang dikirimkan melalui web maupun pemindaian Barcode Pos
                        RT akan diproses melalui 4 tahapan standar pelayanan terpadu Kelurahan
                        Fatululi:
                      </p>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {[
                          {
                            step: '1',
                            title: 'Scan Barcode Pos RT / Input Web',
                            desc: 'Warga melapor mandiri melalui QR Pos RT setempat atau langsung lewat formulir web dengan mencantumkan 16 digit NIK KTP Kota Kupang.',
                          },
                          {
                            step: '2',
                            title: 'Verifikasi Pegawai Kelurahan',
                            desc: 'Petugas memvalidasi keabsahan NIK warga Fatululi, kronologi lokasi, dan meneruskan koordinasi kepada Ketua RT/RW wilayah terkait.',
                          },
                          {
                            step: '3',
                            title: 'Tindak Lanjut & Surat Pengantar',
                            desc: 'Pelaksanaan mediasi lapangan bersama RT/RW atau penerbitan surat pengantar resmi ke Polsek Oebobo, BPBD, Damkar, atau Disperindag.',
                          },
                          {
                            step: '4',
                            title: 'Selesai & Arsip Digital PDF',
                            desc: 'Status tiket diperbarui secara transparan sehingga dapat dilacak warga dan terekam otomatis ke dalam Buku Register Arsip Digital PDF.',
                          },
                        ].map((item) => (
                          <div
                            key={item.step}
                            className="p-4 bg-[#F9F9F9] border border-neutral-200 flex items-start gap-3.5"
                          >
                            <div className="w-7 h-7 rounded-full bg-[#E11D2E] text-white font-extrabold text-xs flex items-center justify-center shrink-0">
                              {item.step}
                            </div>
                            <div>
                              <h3 className="text-xs sm:text-sm font-extrabold text-neutral-900">
                                {item.title}
                              </h3>
                              <p className="text-xs text-neutral-600 mt-1 leading-relaxed">
                                {item.desc}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="bg-white shadow-sm border border-neutral-200/90">
                  <button
                    type="button"
                    onClick={() => onToggleAccordion(2)}
                    className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 cursor-pointer hover:bg-neutral-50 transition-colors"
                  >
                    <span className="text-xs sm:text-sm font-extrabold text-neutral-900">
                      Dokumen/Data Dukung Pengaduan &amp; Akses Cepat Barcode Pos QR RT/RW
                    </span>
                    {openAccordion === 2 ? (
                      <ChevronUp className="w-4 h-4 text-[#E11D2E] shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#E11D2E] shrink-0" />
                    )}
                  </button>

                  {openAccordion === 2 && (
                    <div className="px-6 pb-6 pt-3 border-t border-neutral-100">
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                        <div className="lg:col-span-7 space-y-3 text-xs text-neutral-700 leading-relaxed">
                          <p className="font-bold text-neutral-900">
                            Persyaratan Data Dukung Laporan Warga:
                          </p>
                          <ul className="space-y-2">
                            <li className="flex items-start gap-2.5">
                              <span className="w-4 h-4 rounded-full bg-[#E11D2E] text-white flex items-center justify-center shrink-0 mt-0.5">
                                <Check className="w-2.5 h-2.5 stroke-[3]" />
                              </span>
                              <span>
                                <strong>NIK 16 Digit Valid:</strong> Digunakan untuk memastikan
                                pelapor merupakan warga yang berdomisili atau berkepentingan di
                                wilayah Kelurahan Fatululi.
                              </span>
                            </li>
                            <li className="flex items-start gap-2.5">
                              <span className="w-4 h-4 rounded-full bg-[#E11D2E] text-white flex items-center justify-center shrink-0 mt-0.5">
                                <Check className="w-2.5 h-2.5 stroke-[3]" />
                              </span>
                              <span>
                                <strong>Bukti Foto Lapangan (Opsional namun Disarankan):</strong>{' '}
                                Foto kondisi drainase, pohon tumbang, antrean pangkalan minyak
                                tanah, atau patokan lokasi kejadian (JPG/PNG/WEBP, maks. 3 MB).
                              </span>
                            </li>
                            <li className="flex items-start gap-2.5">
                              <span className="w-4 h-4 rounded-full bg-[#E11D2E] text-white flex items-center justify-center shrink-0 mt-0.5">
                                <Check className="w-2.5 h-2.5 stroke-[3]" />
                              </span>
                              <span>
                                <strong>Pemindaian Barcode Pos QR RT/RW:</strong> Pilih nomor Pos
                                RT di samping untuk memindai QR Code yang otomatis mengisi wilayah
                                RT pada formulir laporan.
                              </span>
                            </li>
                          </ul>

                          <div className="pt-2 flex flex-wrap items-center gap-2">
                            <span className="text-[11px] font-bold text-neutral-900 mr-1">
                              Pilih Barcode Pos RT:
                            </span>
                            {['012', '008', '003', '015'].map((rt) => (
                              <button
                                key={rt}
                                type="button"
                                onClick={() => {
                                  const rtToRw: Record<string, string> = {
                                    '003': '001',
                                    '008': '003',
                                    '012': '004',
                                    '015': '005',
                                  };
                                  onSelectQrPosRt(rt, rtToRw[rt]);
                                }}
                                className={`px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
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

                        <div className="lg:col-span-5 flex justify-center">
                          <div className="bg-[#262629] text-white p-5 w-full max-w-xs flex flex-col items-center text-center border-t-4 border-[#E11D2E]">
                            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-white mb-3">
                              <QrCode className="w-4 h-4 text-[#E11D2E]" />
                              <span>Akses Cepat Pos QR RT {selectedQrPosRt}</span>
                            </div>
                            <div className="bg-white p-3.5 flex flex-col items-center justify-center">
                              <QRCodeSVG
                                value={`${window.location.origin}/?pos=POS-RT${selectedQrPosRt}`}
                                size={120}
                                fgColor="#0B0B0C"
                              />
                              <span className="mt-1.5 text-[10px] font-mono font-bold text-neutral-800">
                                POS-RT{selectedQrPosRt}-FATULULI
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => onOpenReportFromQr(selectedQrPosRt)}
                              className="mt-3 w-full py-2 px-3 bg-[#E11D2E] hover:bg-red-700 text-white font-bold text-xs transition-colors cursor-pointer"
                            >
                              Lapor dari Pos RT {selectedQrPosRt}
                            </button>
                            <span className="mt-2 text-[11px] text-neutral-300">
                              Portal Resmi Kelurahan Fatululi · Layanan 24 Jam
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>

          <section ref={perlindunganRef} className="bg-white py-16">
            <div className="max-w-7xl mx-auto px-6">
              <div className="max-w-3xl">
                <h2 className="text-2xl sm:text-4xl font-normal tracking-tight text-neutral-900">
                  <span className="text-[#E11D2E]">Perlindungan</span>
                  <span> Bagi Pelapor</span>
                </h2>
                <p className="text-xs sm:text-sm text-neutral-700 leading-relaxed mt-4">
                  Jika memiliki informasi maupun bukti terjadinya gangguan ketertiban lingkungan,
                  penyelewengan distribusi subsidi minyak tanah, atau permasalahan sensitif antar
                  warga, jangan ragu untuk melaporkannya kepada Pemerintah Kelurahan Fatululi.
                  Kerahasiaan identitas pelapor dijamin sepenuhnya melalui sistem penyamaran NIK
                  otomatis (<span className="font-mono font-bold">537104******0001</span>) dan opsi{' '}
                  <strong>Kategori Khusus / Rahasia</strong> yang menyembunyikan nama pelapor dari
                  publik maupun tetangga sekitar.
                </p>
              </div>
            </div>
          </section>

          <section className="bg-white">
            <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 items-stretch">
              <div className="lg:col-span-6 bg-[#262629] text-white p-8 sm:p-12 lg:p-14 flex flex-col justify-center">
                <h3 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
                  Prosedur Pelaporan Pengaduan Masyarakat
                </h3>
                <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed mt-3 max-w-xl">
                  Pahami prosedur dan tahapan verifikasi pada Sistem Layanan Pengaduan Masyarakat
                  saat Anda hendak membuat laporan atau memantau progres mediasi di Kelurahan
                  Fatululi.
                </p>
                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onScrollToWorkspace('lacak_status')}
                    className="px-5 py-3 bg-[#E11D2E] hover:bg-red-700 text-white font-extrabold text-xs sm:text-sm transition-colors cursor-pointer"
                  >
                    Lihat Prosedur &amp; Lacak Tiket
                  </button>
                  <button
                    type="button"
                    onClick={() => onScrollToWorkspace('aduan_subsidi')}
                    className="px-5 py-3 bg-[#E11D2E] hover:bg-red-700 text-white font-extrabold text-xs sm:text-sm transition-colors cursor-pointer"
                  >
                    Pengaduan Subsidi Minyak Tanah
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6 bg-[#EFEFEF] text-neutral-900 p-8 sm:p-12 lg:p-14 flex flex-col justify-center lg:mt-10">
                <h3 className="text-xl sm:text-2xl font-extrabold tracking-tight text-neutral-900">
                  Lapor Masalah &amp; Ketertiban Lingkungan
                </h3>
                <p className="text-xs sm:text-sm text-neutral-700 leading-relaxed mt-3 max-w-xl">
                  Sampaikan laporan lingkungan, fasilitas umum, maupun kondisi darurat di wilayah
                  RT/RW Anda dengan jaminan kerahasiaan identitas pelapor.
                </p>
                <div className="mt-7">
                  <button
                    type="button"
                    onClick={() => onScrollToWorkspace('buat_laporan')}
                    className="px-6 py-3 bg-[#E11D2E] hover:bg-red-700 text-white font-extrabold text-xs sm:text-sm transition-colors cursor-pointer"
                  >
                    Lapor Sekarang
                  </button>
                </div>
              </div>
            </div>
          </section>
        </>
      )}

      {showFooter && (
        <footer className="bg-[#050505] text-white border-t border-neutral-900">
          <div className="max-w-7xl mx-auto px-6 py-12">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-4 lg:pr-6 lg:border-r lg:border-neutral-800 space-y-3">
                <h4 className="text-sm font-extrabold text-white tracking-wide">
                  Kantor Kelurahan Fatululi
                </h4>
                <p className="text-xs text-neutral-300 leading-relaxed font-semibold">
                  Jl. Shopping Centre No. 9 / Jl. Frans Seda, Kelurahan Fatululi, Kecamatan Oebobo,
                  Kota Kupang, Provinsi Nusa Tenggara Timur 85111
                </p>
                <div className="pt-2 flex items-center gap-3 text-neutral-400">
                  <button
                    type="button"
                    onClick={() => onScrollToWorkspace('buat_laporan')}
                    title="Portal Web Resmi"
                    className="w-8 h-8 rounded-full bg-neutral-900 hover:bg-[#E11D2E] text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <Globe className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onScrollToWorkspace('lacak_status')}
                    title="Pelacakan Tiket"
                    className="w-8 h-8 rounded-full bg-neutral-900 hover:bg-[#E11D2E] text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <Search className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onToggleAccordion(2);
                      syaratRef.current?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    title="Pos QR RT/RW"
                    className="w-8 h-8 rounded-full bg-neutral-900 hover:bg-[#E11D2E] text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <QrCode className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onOpenPortalPetugas}
                    title="Portal Aparat Kelurahan"
                    className="w-8 h-8 rounded-full bg-neutral-900 hover:bg-[#E11D2E] text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="lg:col-span-2 lg:px-4 space-y-2.5">
                <h4 className="text-sm font-extrabold text-white tracking-wide">Bantuan</h4>
                <ul className="space-y-2 text-xs text-neutral-400">
                  <li>
                    <button
                      type="button"
                      onClick={() => onScrollToWorkspace('buat_laporan')}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      Buat Pengaduan
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => onScrollToWorkspace('lacak_status')}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      FAQ &amp; Lacak Tiket
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => onScrollToWorkspace('aduan_subsidi')}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      Subsidi Minyak Tanah
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => {
                        onToggleAccordion(2);
                        syaratRef.current?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      Pos QR RT/RW
                    </button>
                  </li>
                </ul>
              </div>

              <div className="lg:col-span-2 lg:px-4 lg:border-r lg:border-neutral-800 space-y-2.5">
                <h4 className="text-sm font-extrabold text-white tracking-wide">Informasi</h4>
                <ul className="space-y-2 text-xs text-neutral-400">
                  <li>
                    <button
                      type="button"
                      onClick={() =>
                        perlindunganRef.current?.scrollIntoView({ behavior: 'smooth' })
                      }
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      Kebijakan Privasi
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => syaratRef.current?.scrollIntoView({ behavior: 'smooth' })}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      Syarat &amp; Ketentuan
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={onOpenPortalPetugas}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      Portal Aparat &amp; Lurah
                    </button>
                  </li>
                </ul>
              </div>

              <div className="lg:col-span-4 lg:pl-4 space-y-3 text-xs text-neutral-300">
                <div className="flex items-center gap-3">
                  <PhoneCall className="w-4 h-4 text-white shrink-0" />
                  <span>(0380) 8080249 (Kantor Kelurahan Fatululi)</span>
                </div>
                <div className="flex items-center gap-3">
                  <Bell className="w-4 h-4 text-white shrink-0" />
                  <span>112 (Call Center Darurat Kota Kupang)</span>
                </div>
                <div className="flex items-center gap-3">
                  <MapPin className="w-4 h-4 text-white shrink-0" />
                  <span>Posko Trantib &amp; Mediasi RT 001 – RT 015</span>
                </div>
                <div className="flex items-center gap-3">
                  <Mail className="w-4 h-4 text-white shrink-0" />
                  <span>pengaduan@fatululi.kupangkota.go.id</span>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-[#0B0B0C] border-t border-neutral-900">
            <div className="max-w-7xl mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-xs text-neutral-400">
              <span>
                Hak Cipta © 2026 Kelurahan Fatululi Pemerintah Kota Kupang. Semua Hak Dilindungi.
              </span>

              <button
                type="button"
                onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                className="inline-flex items-center gap-2.5 text-white font-bold text-xs hover:text-[#E11D2E] transition-colors cursor-pointer"
              >
                <span>Kembali ke Atas</span>
                <span className="w-7 h-7 rounded-full border border-white/70 flex items-center justify-center">
                  <ChevronUp className="w-4 h-4" />
                </span>
              </button>
            </div>
          </div>
        </footer>
      )}
    </>
  );
};
