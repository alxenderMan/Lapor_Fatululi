import { Users, EyeOff, Droplets, Flame } from 'lucide-react';

export interface ActiveOfficerSession {
  id: string;
  username: string;
  token: string;
  name: string;
  jabatan: string;
  role: 'lurah' | 'kasi_trantib' | 'staf_admin' | 'ketua_rt';
  nipOrCode: string;
  rtScope?: string;
}

export type ScreenView = 'portal_warga' | 'login_aparat' | 'admin_panel';
export type CitizenTab = 'buat_laporan' | 'lacak_status' | 'aduan_subsidi';

export const AUTHORIZED_GOOGLE_EMAILS = new Set([
  'alxendergeghi@gmail.com',
  'lurah@fatululi.kupangkota.go.id',
  'admin@fatululi.kupangkota.go.id',
]);

export const DEMO_ACCOUNT_HINTS: Array<{
  username: string;
  jabatan: string;
  roleLabel: string;
}> = [
  { username: 'lurah', jabatan: 'Lurah Fatululi', roleLabel: 'Semua Aksi & Selesai' },
  { username: 'trantib', jabatan: 'Kasi Trantib Fatululi', roleLabel: 'Verifikasi & Disposisi' },
  { username: 'admin', jabatan: 'Admin & Arsip Kelurahan', roleLabel: 'Surat, Arsip & PDF' },
  { username: 'rt012', jabatan: 'Ketua RT 012 / RW 004', roleLabel: 'Mediasi Khusus RT 012' },
];

export const DUMMY_COMPLAINT_SCENARIOS = [
  {
    id: 'contoh-umum',
    label: 'Contoh 1 • Umum & Lingkungan',
    category: 'umum_lingkungan',
    nik: '5371041508850004',
    name: 'Dominggus Takaeb',
    phone: '081339445511',
    rt: '014',
    rw: '005',
    title: 'Drainase Tersumbat & Lampu Jalan Padam di Gang Melati RT 014',
    desc: 'Saluran drainase di depan pemukiman warga RT 014 / RW 005 tersumbat endapan lumpur dan sampah sehingga air meluap ke jalan saat hujan, serta 2 titik lampu penerangan jalan umum padam.',
  },
  {
    id: 'contoh-rahasia',
    label: 'Contoh 2 • Khusus / Rahasia',
    category: 'khusus_rahasia',
    nik: '5371042107790002',
    name: 'Kornelis Ndun',
    phone: '085239110445',
    rt: '012',
    rw: '004',
    title: 'Pembuangan Limbah Kandang & Gangguan Kebisingan Malam Hari',
    desc: 'Pembuangan limbah ternak langsung ke selokan warga di wilayah RT 012 / RW 004 menimbulkan bau menyengat serta gangguan kebisingan hingga larut malam.',
  },
  {
    id: 'contoh-subsidi',
    label: 'Contoh 3 • Subsidi Minyak',
    category: 'subsidi_minyak_tanah',
    nik: '5371045203900001',
    name: 'Maria L. Rihi',
    phone: '081239887700',
    rt: '008',
    rw: '003',
    title: 'Harga Minyak Tanah Melebihi HET & Kuota Warga Cepat Habis',
    desc: 'Warga RT 008 / RW 003 melaporkan penjualan minyak tanah subsidi di atas Harga Eceran Tertinggi (HET) serta antrean jeriken yang belum tertib di pangkalan.',
  },
  {
    id: 'contoh-darurat',
    label: 'Contoh 4 • Musibah / Darurat',
    category: 'musibah_darurat',
    nik: '5371040911880003',
    name: 'Yohanes B. Uly',
    phone: '082144559812',
    rt: '003',
    rw: '001',
    title: 'Genangan Banjir & Pohon Tumbang Menghalangi Akses Jalan RT 003',
    desc: 'Pohon tumbang menghalangi jalan utama warga dan genangan banjir di sekitar Pos RT 003 / RW 001 membutuhkan penanganan segera BPBD / Damkar Kota Kupang.',
  },
];

export const PRESET_FOLLOWUP_NOTES = [
  {
    label: '2. Verifikasi Kelurahan',
    status: 'ditinjau_kelurahan',
    agency: 'Internal Kelurahan Fatululi / Mediasi RT-RW',
    note: 'NIK & lokasi telah diverifikasi pegawai kelurahan, diteruskan kepada Ketua RT setempat untuk peninjauan awal.',
  },
  {
    label: '3. Hasil Mediasi RT/RW',
    status: 'koordinasi_rt_rw',
    agency: 'Internal Kelurahan Fatululi / Mediasi RT-RW',
    note: 'Telah dilaksanakan mediasi lapangan bersama Kasi Trantib dan Ketua RT/RW dengan kesepakatan penertiban dalam 3x24 jam.',
  },
  {
    label: '4. Disposisi Instansi',
    status: 'diteruskan_instansi',
    agency: 'Kepolisian Sektor (Polsek Oebobo) / Bhabinkamtibmas',
    note: 'Diterbitkan Surat Pengantar Resmi Kelurahan Fatululi untuk penanganan lintas instansi (Polsek Oebobo / BPBD / Damkar / Disperindag).',
  },
  {
    label: '5. Selesai & Arsip',
    status: 'selesai',
    agency: 'Internal Kelurahan Fatululi / Mediasi RT-RW',
    note: 'Penanganan lapangan telah tuntas dilaksanakan bersama warga dan instansi terkait. Aduan dinyatakan selesai dan diarsipkan.',
  },
];

export const PANGKALAN_OPTIONS = [
  {
    label: 'Pangkalan Oebobo (RT 008 / RW 003)',
    rt: '008',
    rw: '003',
    address: 'RT 008 / RW 003 • Pangkalan Oebobo',
  },
  {
    label: 'Pangkalan Jl. Frans Seda (RT 014 / RW 005)',
    rt: '014',
    rw: '005',
    address: 'RT 014 / RW 005 • Pangkalan Jl. Frans Seda',
  },
  {
    label: 'Pangkalan Pemukiman Padat (RT 012 / RW 004)',
    rt: '012',
    rw: '004',
    address: 'RT 012 / RW 004 • Pangkalan Fatululi Tengah',
  },
  {
    label: 'Pangkalan Kali Dendeng (RT 003 / RW 001)',
    rt: '003',
    rw: '001',
    address: 'RT 003 / RW 001 • Pangkalan Kali Dendeng',
  },
];

export const AGENCY_LIST = [
  'Kepolisian Sektor (Polsek Oebobo) / Bhabinkamtibmas',
  'BPBD Kota Kupang & Damkar',
  'Dinas Pemadam Kebakaran Kota Kupang',
  'Dinas Sosial Kota Kupang',
  'Disperindag Kota Kupang & Agen Pertamina',
  'Dinas Lingkungan Hidup & Kebersihan Kota Kupang',
  'Internal Kelurahan Fatululi / Mediasi RT-RW',
];

export const CATEGORY_CARDS = [
  {
    id: 'umum_lingkungan',
    title: 'Umum & Lingkungan',
    desc: 'Perselisihan batas tanah warga, polusi limbah ternak, drainase tersumbat, serta ketertiban fasilitas umum di lingkungan RT/RW.',
    icon: Users,
  },
  {
    id: 'khusus_rahasia',
    title: 'Khusus / Rahasia',
    desc: 'Pengaduan sensitif dengan perlindungan penuh: identitas pelapor dan NIK disamarkan secara otomatis dari publik maupun tetangga.',
    icon: EyeOff,
  },
  {
    id: 'subsidi_minyak_tanah',
    title: 'Subsidi Minyak Tanah',
    desc: 'Pengawasan antrean pangkalan minyak tanah subsidi, kelangkaan stok kuota warga, atau harga jual melebihi HET Pemerintah.',
    icon: Droplets,
  },
  {
    id: 'musibah_darurat',
    title: 'Musibah / Darurat',
    desc: 'Kejadian pohon tumbang, genangan banjir, kebakaran pemukiman, dan penerusan surat darurat ke Polsek, BPBD, atau Damkar.',
    icon: Flame,
  },
];
