import * as dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import { getDbPool } from '../src/server/backend.js';

dotenv.config();

const DEFAULT_OFFICERS = [
  {
    uid: 'acct-lurah',
    username: 'lurah',
    fullName: 'Test Lurah',
    role: 'lurah',
    jabatan: 'Lurah Fatululi',
    nipOrCode: '197808192005012008',
    rtNumber: '001',
    rwNumber: '001',
    passwordEnvKey: 'SEED_LURAH_PASS',
    fallbackPass: 'Fatululi#Lurah99',
  },
  {
    uid: 'acct-trantib',
    username: 'trantib',
    fullName: 'Test Kasi Trantib',
    role: 'kasi_trantib',
    jabatan: 'Kasi Trantib Fatululi',
    nipOrCode: '198204122009031004',
    rtNumber: '014',
    rwNumber: '005',
    passwordEnvKey: 'SEED_TRANTIB_PASS',
    fallbackPass: 'Fatululi#Trantib99',
  },
  {
    uid: 'acct-admin',
    username: 'admin',
    fullName: 'Test Admin Kelurahan',
    role: 'staf_admin',
    jabatan: 'Admin & Arsip Kelurahan',
    nipOrCode: '199110042015031002',
    rtNumber: '005',
    rwNumber: '002',
    passwordEnvKey: 'SEED_ADMIN_PASS',
    fallbackPass: 'Fatululi#Admin99',
  },
  {
    uid: 'acct-rt012',
    username: 'rt012',
    fullName: 'Test Ketua RT 012',
    role: 'ketua_rt',
    jabatan: 'Ketua RT 012 / RW 004',
    nipOrCode: 'RT012-FATULULI',
    rtNumber: '012',
    rwNumber: '004',
    passwordEnvKey: 'SEED_RT012_PASS',
    fallbackPass: 'Fatululi#RT01299',
  },
];

async function main() {
  const db = getDbPool();
  console.log('Menjalankan seed akun petugas SIPEMAS Fatululi (bcryptjs)...');

  for (const officer of DEFAULT_OFFICERS) {
    const rawPass = (process.env[officer.passwordEnvKey] || officer.fallbackPass).trim();
    const hash = await bcrypt.hash(rawPass, 10);
    await db.query(
      `INSERT INTO users (uid, username, email, full_name, role, jabatan, nip_or_code, rt_number, rw_number, phone, password_hash)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'',$10)
       ON CONFLICT (uid) DO UPDATE SET
         username = EXCLUDED.username,
         email = EXCLUDED.email,
         full_name = EXCLUDED.full_name,
         role = EXCLUDED.role,
         jabatan = EXCLUDED.jabatan,
         nip_or_code = EXCLUDED.nip_or_code,
         rt_number = EXCLUDED.rt_number,
         rw_number = EXCLUDED.rw_number,
         phone = '',
         password_hash = EXCLUDED.password_hash`,
      [
        officer.uid,
        officer.username,
        officer.username,
        officer.fullName,
        officer.role,
        officer.jabatan,
        officer.nipOrCode,
        officer.rtNumber,
        officer.rwNumber,
        hash,
      ]
    );
    console.log(`  ✓ ${officer.username} (${officer.jabatan}) -> password hashed`);
  }

  if (process.argv.includes('--with-complaints')) {
    console.log('Menambahkan contoh laporan pengaduan demo...');
    const sample = {
      ticketNumber: 'FTL-202612-1001',
      nik: '5371042107790002',
      reporterName: 'Kornelis Ndun',
      reporterPhone: '085239110445',
      rtNumber: '012',
      rwNumber: '004',
      addressDetail: 'RT 012 / RW 004, Kelurahan Fatululi',
      category: 'umum_lingkungan',
      subCategory: 'Umum / Drainase',
      urgency: 'normal',
      isConfidential: false,
      title: 'Drainase Tersumbat di Wilayah RT 012 / RW 004',
      description: 'Saluran drainase tersumbat endapan lumpur dan membutuhkan kerja bakti pembersihan.',
    };
    const res = await db.query(
      `INSERT INTO complaints (
        ticket_number, nik, reporter_name, reporter_phone, rt_number, rw_number,
        address_detail, category, sub_category, urgency, is_confidential,
        title, description, qr_source_post, status, target_agency
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'PORTAL-UTAMA','menunggu_verifikasi','Internal Kelurahan Fatululi')
      ON CONFLICT (ticket_number) DO NOTHING
      RETURNING id`,
      [
        sample.ticketNumber,
        sample.nik,
        sample.reporterName,
        sample.reporterPhone,
        sample.rtNumber,
        sample.rwNumber,
        sample.addressDetail,
        sample.category,
        sample.subCategory,
        sample.urgency,
        sample.isConfidential,
        sample.title,
        sample.description,
      ]
    );
    if (res.rows[0]?.id) {
      await db.query(
        `INSERT INTO complaint_logs (complaint_id, status, note, actor_name, actor_role)
         VALUES ($1,'menunggu_verifikasi','Laporan demo dicatat melalui skrip seed.','Sistem E-Lapor Fatululi','Registrasi Digital')`,
        [res.rows[0].id]
      );
    }
  }

  await db.end();
  console.log('Selesai.');
}

main().catch((err) => {
  console.error('Gagal menjalankan seed:', err);
  process.exit(1);
});
