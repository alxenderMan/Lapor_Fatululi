import { db } from '../db/index.ts';
import { users, complaints, complaintLogs } from '../db/schema.ts';
import { eq, desc, asc } from 'drizzle-orm';
import {
  ComplaintItem,
  ComplaintLogItem,
  CreateComplaintPayload,
  UpdateComplaintStatusPayload,
} from '../types/complaint.ts';

function maskNik(nik: string): string {
  if (!nik || nik.length < 10) return '537104**********';
  return `${nik.slice(0, 6)}******${nik.slice(-4)}`;
}

function maskName(name: string, isConfidential: boolean): string {
  if (isConfidential) {
    return 'Pelapor Rahasia (Dilindungi Kelurahan)';
  }
  const parts = name.trim().split(/\s+/);
  return parts
    .map((p, idx) => (idx === 0 ? p : `${p.charAt(0)}.`))
    .join(' ');
}

function toIsoString(val: Date | string | null | undefined): string {
  if (!val) return new Date().toISOString();
  if (val instanceof Date) return val.toISOString();
  return String(val);
}

function mapLogRowToItem(log: typeof complaintLogs.$inferSelect): ComplaintLogItem {
  return {
    id: log.id,
    complaintId: log.complaintId,
    status: log.status,
    note: log.note,
    actorName: log.actorName,
    actorRole: log.actorRole,
    createdAt: toIsoString(log.createdAt),
  };
}

function mapComplaintRowToItem(
  row: typeof complaints.$inferSelect,
  logs: (typeof complaintLogs.$inferSelect)[],
  isExactOwnerLookup = false
): ComplaintItem {
  return {
    id: row.id,
    ticketNumber: row.ticketNumber,
    nikMasked: maskNik(row.nik),
    reporterName:
      isExactOwnerLookup && !row.isConfidential
        ? row.reporterName
        : maskName(row.reporterName, row.isConfidential),
    rtNumber: row.rtNumber,
    rwNumber: row.rwNumber,
    addressDetail: row.isConfidential
      ? `Wilayah RT ${row.rtNumber} / RW ${row.rwNumber}, Kel. Fatululi (Lokasi Spesifik Dirahasiakan)`
      : row.addressDetail,
    category: row.category,
    subCategory: row.subCategory,
    urgency: row.urgency,
    isConfidential: row.isConfidential,
    title: row.title,
    description: row.description,
    photoDataUrl: row.photoDataUrl || '',
    qrSourcePost: row.qrSourcePost || 'PORTAL-UTAMA',
    status: row.status,
    targetAgency: row.targetAgency || 'Internal Kelurahan Fatululi',
    officialLetterNumber: row.officialLetterNumber || '',
    adminNotes: row.adminNotes || '',
    verifiedByName: row.verifiedByName || '',
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
    logs: logs.map(mapLogRowToItem),
  };
}

/**
 * Fetches complaints and their timeline logs directly from Cloud SQL PostgreSQL.
 */
export async function fetchComplaintsFromPostgres(query?: string): Promise<ComplaintItem[]> {
  try {
    const allRows = await db
      .select()
      .from(complaints)
      .orderBy(desc(complaints.createdAt));

    const allLogs = await db
      .select()
      .from(complaintLogs)
      .orderBy(asc(complaintLogs.createdAt));

    const logsByComplaintId = new Map<number, (typeof complaintLogs.$inferSelect)[]>();
    for (const log of allLogs) {
      const existing = logsByComplaintId.get(log.complaintId) || [];
      existing.push(log);
      logsByComplaintId.set(log.complaintId, existing);
    }

    const rawTrimmed = (query || '').trim();
    const trimmedQuery = rawTrimmed.replace(/^#/, '').toUpperCase();
    const cleanDigits = rawTrimmed.replace(/\D/g, '');

    const filteredRows = trimmedQuery
      ? allRows.filter((row) => {
          const upperTicket = row.ticketNumber.toUpperCase();
          const shortTicket = upperTicket.replace('FTL-2026-', 'FTL-');
          if (
            upperTicket === trimmedQuery ||
            shortTicket === trimmedQuery ||
            upperTicket.includes(trimmedQuery) ||
            shortTicket.includes(trimmedQuery)
          ) {
            return true;
          }
          if (cleanDigits.length === 16 && row.nik === cleanDigits) {
            return true;
          }
          if (cleanDigits.length >= 6 && row.nik.includes(cleanDigits)) {
            return true;
          }
          return false;
        })
      : allRows;

    const isExactOwnerLookup =
      cleanDigits.length === 16 ||
      allRows.some(
        (r) =>
          r.ticketNumber.toUpperCase() === trimmedQuery ||
          r.ticketNumber.toUpperCase().replace('FTL-2026-', 'FTL-') === trimmedQuery
      );

    return filteredRows.map((row) =>
      mapComplaintRowToItem(row, logsByComplaintId.get(row.id) || [], isExactOwnerLookup)
    );
  } catch (error) {
    console.error('PostgreSQL Service Error in fetchComplaintsFromPostgres:', error);
    throw new Error('Gagal mengambil data pengaduan dari database PostgreSQL.', { cause: error });
  }
}

/**
 * Saves a new citizen or subsidy complaint into Cloud SQL PostgreSQL.
 */
export async function saveComplaintToPostgres(
  input: CreateComplaintPayload
): Promise<ComplaintItem> {
  try {
    const now = new Date();
    const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
    const randSuffix = String(Math.floor(1000 + Math.random() * 9000));
    const ticketNumber = `FTL-${ym}-${randSuffix}`;

    const insertedComplaints = await db
      .insert(complaints)
      .values({
        ticketNumber,
        nik: input.nik.trim(),
        reporterName: input.reporterName.trim(),
        reporterPhone: input.reporterPhone.trim(),
        rtNumber: input.rtNumber.trim().padStart(3, '0'),
        rwNumber: input.rwNumber.trim().padStart(3, '0'),
        addressDetail: input.addressDetail.trim(),
        category: input.category,
        subCategory: input.subCategory,
        urgency: input.urgency,
        isConfidential: input.isConfidential || input.category === 'khusus_rahasia',
        title: input.title.trim(),
        description: input.description.trim(),
        photoDataUrl: input.photoDataUrl || '',
        qrSourcePost: input.qrSourcePost || 'PORTAL-UTAMA',
        status: input.urgency === 'darurat' ? 'ditinjau_kelurahan' : 'menunggu_verifikasi',
        targetAgency:
          input.category === 'musibah_darurat'
            ? 'BPBD Kota Kupang & Damkar'
            : input.category === 'subsidi_minyak_tanah'
            ? 'Disperindag Kota Kupang & Agen Pertamina'
            : input.category === 'khusus_rahasia'
            ? 'Polsek Oebobo & Kasi Trantib'
            : 'Internal Kelurahan Fatululi',
      })
      .returning();

    const createdRow = insertedComplaints[0];

    const insertedLogs = await db
      .insert(complaintLogs)
      .values({
        complaintId: createdRow.id,
        status: createdRow.status,
        note:
          input.urgency === 'darurat'
            ? `Laporan DARURAT diterima dari ${createdRow.qrSourcePost} dan langsung masuk antrean prioritas Kasi Trantib & Posko Siaga.`
            : `Laporan warga berhasil diregistrasi melalui ${createdRow.qrSourcePost} dengan Nomor Tiket ${createdRow.ticketNumber}.`,
        actorName: 'Sistem E-Lapor Fatululi',
        actorRole: 'Registrasi Digital',
      })
      .returning();

    return mapComplaintRowToItem(createdRow, insertedLogs, true);
  } catch (error) {
    console.error('PostgreSQL Service Error in saveComplaintToPostgres:', error);
    throw new Error('Gagal menyimpan laporan pengaduan ke database PostgreSQL.', { cause: error });
  }
}

/**
 * Updates the status, disposition agency, official referral letter number,
 * and mediation notes of a complaint in Cloud SQL PostgreSQL.
 */
export async function updateComplaintStatusInPostgres(
  complaintId: number,
  input: UpdateComplaintStatusPayload
): Promise<ComplaintItem> {
  try {
    const now = new Date();
    let letterNo = (input.officialLetterNumber || '').trim();
    if (!letterNo && (input.status === 'diteruskan_instansi' || input.status === 'selesai')) {
      const romanMonths = [
        'I',
        'II',
        'III',
        'IV',
        'V',
        'VI',
        'VII',
        'VIII',
        'IX',
        'X',
        'XI',
        'XII',
      ];
      const monthRoman = romanMonths[now.getMonth()];
      letterNo = `400.10.2/${100 + complaintId}/KEL-FTL/${monthRoman}/${now.getFullYear()}`;
    }

    const updatedRows = await db
      .update(complaints)
      .set({
        status: input.status,
        targetAgency: input.targetAgency,
        officialLetterNumber: letterNo,
        adminNotes: input.adminNotes,
        verifiedByUid: input.actorUid || 'aparat-fatululi',
        verifiedByName: `${input.actorName} (${input.actorRole})`,
        updatedAt: now,
      })
      .where(eq(complaints.id, complaintId))
      .returning();

    if (!updatedRows.length) {
      throw new Error('Data pengaduan tidak ditemukan di database PostgreSQL.');
    }

    await db.insert(complaintLogs).values({
      complaintId,
      status: input.status,
      note:
        input.adminNotes.trim() ||
        `Status diperbarui menjadi ${input.status} dengan instansi tujuan ${input.targetAgency}.`,
      actorName: input.actorName,
      actorRole: input.actorRole,
    });

    const updatedLogs = await db
      .select()
      .from(complaintLogs)
      .where(eq(complaintLogs.complaintId, complaintId))
      .orderBy(asc(complaintLogs.createdAt));

    return mapComplaintRowToItem(updatedRows[0], updatedLogs, true);
  } catch (error) {
    console.error('PostgreSQL Service Error in updateComplaintStatusInPostgres:', error);
    throw new Error('Gagal memperbarui status pengaduan di database PostgreSQL.', {
      cause: error,
    });
  }
}

/**
 * Registers a new officer account into the PostgreSQL users table via Drizzle ORM.
 */
export async function registerOfficerInPostgres(input: {
  username: string;
  nipOrCode: string;
  password: string;
  name: string;
  jabatan: string;
  role: string;
  rtScope: string;
}) {
  try {
    const uidKey = `acct-${input.username.toLowerCase()}`;
    const existingUsers = await db.select().from(users);
    const alreadyExists = existingUsers.some(
      (u) =>
        u.uid.toLowerCase() === uidKey ||
        u.email.toLowerCase() === input.username.toLowerCase() ||
        (u.rwNumber || '').toLowerCase() === input.nipOrCode.toLowerCase()
    );

    if (alreadyExists) {
      throw new Error('Username atau NIP tersebut sudah terdaftar. Silakan langsung masuk (Login).');
    }

    const inserted = await db
      .insert(users)
      .values({
        uid: uidKey,
        email: input.username.toLowerCase(),
        fullName: input.name,
        role: input.role,
        jabatan: input.jabatan,
        rtNumber: input.rtScope,
        rwNumber: input.nipOrCode,
        phone: input.password,
      })
      .returning();

    const row = inserted[0];
    return {
      id: row.uid,
      username: row.email,
      securityToken: 'FTL-SEC-CUSTOM-2026',
      name: row.fullName,
      jabatan: row.jabatan,
      role: row.role,
      nipOrCode: row.rwNumber || row.email,
      rtScope: row.rtNumber || undefined,
    };
  } catch (error: any) {
    console.error('PostgreSQL Service Error in registerOfficerInPostgres:', error);
    throw new Error(error.message || 'Gagal mendaftarkan akun petugas di PostgreSQL.', {
      cause: error,
    });
  }
}

/**
 * Authenticates a registered officer account from the PostgreSQL users table via Drizzle ORM.
 */
export async function loginOfficerFromPostgres(usernameOrNip: string, password: string) {
  try {
    const cleanInput = usernameOrNip.trim().toLowerCase();
    const allUsers = await db.select().from(users);

    const matched = allUsers.find(
      (u) =>
        (u.email.toLowerCase() === cleanInput ||
          u.uid.toLowerCase() === `acct-${cleanInput}` ||
          (u.rwNumber || '').toLowerCase() === cleanInput) &&
        u.phone === password
    );

    if (!matched) {
      return null;
    }

    return {
      id: matched.uid,
      username: matched.email,
      securityToken: 'FTL-SEC-CUSTOM-2026',
      name: matched.fullName,
      jabatan: matched.jabatan,
      role: matched.role,
      nipOrCode: matched.rwNumber || matched.email,
      rtScope: matched.rtNumber || undefined,
    };
  } catch (error) {
    console.error('PostgreSQL Service Error in loginOfficerFromPostgres:', error);
    throw new Error('Gagal memverifikasi akun petugas di database PostgreSQL.', { cause: error });
  }
}

/**
 * Ensures all 6 realistic dummy complaints, their timeline logs, and the 4 preset officer accounts
 * are present in PostgreSQL for end-to-end testing of Buat Aduan, Cek Status, Login Admin, and Perbarui Status.
 */
export async function seedOrResetDummyDataInPostgres(): Promise<ComplaintItem[]> {
  try {
    const presetOfficers = [
      {
        uid: 'acct-lurah',
        email: 'lurah',
        fullName: 'Yuliana Manafe, S.IP',
        role: 'lurah',
        jabatan: 'Lurah Fatululi',
        rtNumber: '001',
        rwNumber: '197808192005012008',
        phone: 'Fatululi#Lurah2026',
      },
      {
        uid: 'acct-trantib',
        email: 'trantib',
        fullName: 'Melkianus Bria, S.Sos',
        role: 'kasi_trantib',
        jabatan: 'Kasi Trantib Fatululi',
        rtNumber: '014',
        rwNumber: '198204122009031004',
        phone: 'Fatululi#Trantib2026',
      },
      {
        uid: 'acct-admin',
        email: 'admin',
        fullName: 'Hendrikus Lulan, A.Md',
        role: 'staf_admin',
        jabatan: 'Admin & Arsip Kelurahan',
        rtNumber: '005',
        rwNumber: '199110042015031002',
        phone: 'Fatululi#Admin2026',
      },
      {
        uid: 'acct-rt012',
        email: 'rt012',
        fullName: 'Bpk. Petrus Tari (Ketua RT 012)',
        role: 'ketua_rt',
        jabatan: 'Ketua RT 012 / RW 004',
        rtNumber: '012',
        rwNumber: 'RT012-FATULULI',
        phone: 'Fatululi#RT2026',
      },
    ];

    for (const officer of presetOfficers) {
      await db
        .insert(users)
        .values(officer)
        .onConflictDoUpdate({
          target: users.uid,
          set: {
            email: officer.email,
            fullName: officer.fullName,
            role: officer.role,
            jabatan: officer.jabatan,
            rtNumber: officer.rtNumber,
            rwNumber: officer.rwNumber,
            phone: officer.phone,
          },
        });
    }

    const dummyComplaints = [
      {
        ticketNumber: 'FTL-045',
        nik: '5371040911880003',
        reporterName: 'Yohanes B.',
        reporterPhone: '082144559812',
        rtNumber: '003',
        rwNumber: '001',
        addressDetail: 'RT 003 / RW 001, Dekat Kali Dendeng, Kelurahan Fatululi',
        category: 'musibah_darurat',
        subCategory: 'Musibah / Darurat',
        urgency: 'darurat',
        isConfidential: false,
        title: 'Genangan Banjir & Pohon Tumbang di Sekitar Pos RT 003',
        description:
          'Darurat: Pohon tumbang menghalangi jalan warga dan genangan banjir di sekitar Pos RT 003 / RW 001 membutuhkan penanganan segera BPBD & Damkar.',
        photoDataUrl: '',
        qrSourcePost: 'Barcode Pos RT 003',
        status: 'ditinjau_kelurahan',
        targetAgency: 'BPBD Kota Kupang & Damkar',
        officialLetterNumber: '360.2.4/045/KEL-FTL/X/2026',
        adminNotes: 'Ada Bukti Foto • Siap diteruskan ke BPBD / Damkar Kota Kupang.',
        verifiedByUid: 'kasi-trantib',
        verifiedByName: 'Melkianus Bria, S.Sos (Kasi Trantib Fatululi)',
      },
      {
        ticketNumber: 'FTL-2026-042',
        nik: '5371042107790002',
        reporterName: 'Kornelis Ndun',
        reporterPhone: '085239110445',
        rtNumber: '012',
        rwNumber: '004',
        addressDetail: 'RT 012 / RW 004, Pemukiman Fatululi Tengah',
        category: 'khusus_rahasia',
        subCategory: 'Khusus / Sensitif',
        urgency: 'tinggi',
        isConfidential: true,
        title: 'Polusi Bau & Pembuangan Limbah Kandang Ternak ke Selokan Warga',
        description:
          'Laporan rahasia: Pembuangan limbah kandang ternak langsung ke saluran drainase warga di wilayah RT 012 / RW 004 menimbulkan bau menyengat dan risiko penyakit.',
        photoDataUrl: '',
        qrSourcePost: 'Barcode Pos RT 012',
        status: 'koordinasi_rt_rw',
        targetAgency: 'Dinas Lingkungan Hidup & Kebersihan Kota Kupang',
        officialLetterNumber: '600.4.3/042/KEL-FTL/X/2026',
        adminNotes:
          'Petugas Kasi Trantib bersama Ketua RT 012 sedang melakukan peninjauan ke lokasi pemilik ternak untuk penertiban saluran limbah.',
        verifiedByUid: 'kasi-trantib',
        verifiedByName: 'Melkianus Bria, S.Sos (Kasi Trantib Fatululi)',
      },
      {
        ticketNumber: 'FTL-039',
        nik: '5371045203900001',
        reporterName: 'Maria L.',
        reporterPhone: '081239887700',
        rtNumber: '008',
        rwNumber: '003',
        addressDetail: 'RT 008 / RW 003 • Pangkalan Oebobo',
        category: 'subsidi_minyak_tanah',
        subCategory: 'Subsidi Minyak',
        urgency: 'tinggi',
        isConfidential: false,
        title: 'Stok Kosong & Harga Jual Minyak Tanah di Atas HET — Pangkalan Oebobo',
        description:
          'Warga RT 008 / RW 003 melaporkan stok minyak tanah subsidi cepat habis dan harga eceran melebihi HET resmi Pemerintah Kota Kupang.',
        photoDataUrl: '',
        qrSourcePost: 'Pos RT 008 / RW 003',
        status: 'menunggu_verifikasi',
        targetAgency: 'Disperindag Kota Kupang & Agen Pertamina',
        officialLetterNumber: '500.2.1/039/KEL-FTL/X/2026',
        adminNotes: 'Pangkalan Oebobo • Perlu verifikasi kuota warga bersama Ketua RT 008.',
        verifiedByUid: 'admin-kelurahan',
        verifiedByName: 'Hendrikus Lulan, A.Md (Admin & Arsip Kelurahan)',
      },
      {
        ticketNumber: 'FTL-035',
        nik: '5371041904820006',
        reporterName: 'Hendrikus T.',
        reporterPhone: '081339220011',
        rtNumber: '015',
        rwNumber: '005',
        addressDetail: 'RT 015 / RW 005, Kelurahan Fatululi',
        category: 'umum_lingkungan',
        subCategory: 'Umum / Batas Tanah',
        urgency: 'normal',
        isConfidential: false,
        title: 'Sengketa Patok Batas Pekarangan Antar Warga di RT 015',
        description:
          'Permohonan mediasi kelurahan terkait pergeseran patok batas tanah pekarangan sepanjang 1,5 meter di RT 015 / RW 005.',
        photoDataUrl: '',
        qrSourcePost: 'PORTAL-UTAMA',
        status: 'diteruskan_instansi',
        targetAgency: 'Kepolisian Sektor (Polsek Oebobo) / Bhabinkamtibmas',
        officialLetterNumber: '300.1.1/035/KEL-FTL/X/2026',
        adminNotes: 'Perlu Mediasi Lanjutan bersama Bhabinkamtibmas Polsek Oebobo.',
        verifiedByUid: 'lurah-fatululi',
        verifiedByName: 'Yuliana Manafe, S.IP (Lurah Fatululi)',
      },
      {
        ticketNumber: 'FTL-050',
        nik: '5371041508850004',
        reporterName: 'Dominggus Takaeb',
        reporterPhone: '081339445511',
        rtNumber: '014',
        rwNumber: '005',
        addressDetail: 'RT 014 / RW 005, Jl. Frans Seda, Kelurahan Fatululi',
        category: 'umum_lingkungan',
        subCategory: 'Umum / Drainase & Fasilitas',
        urgency: 'normal',
        isConfidential: false,
        title: 'Drainase Tersumbat & Lampu Penerangan Jalan Padam di RT 014',
        description:
          'Saluran drainase di sekitar pemukiman warga RT 014 / RW 005 tersumbat endapan lumpur sehingga air meluap ke jalan saat hujan, serta 2 titik lampu penerangan jalan umum padam.',
        photoDataUrl: '',
        qrSourcePost: 'Barcode Pos RT 014',
        status: 'selesai',
        targetAgency: 'Dinas Lingkungan Hidup & Kebersihan Kota Kupang',
        officialLetterNumber: '660.1.2/050/KEL-FTL/X/2026',
        adminNotes:
          'Kerja bakti pembersihan drainase bersama Ketua RT 014 dan petugas DLHK telah selesai dilaksanakan. Lampu jalan telah menyala kembali.',
        verifiedByUid: 'lurah-fatululi',
        verifiedByName: 'Yuliana Manafe, S.IP (Lurah Fatululi)',
      },
      {
        ticketNumber: 'FTL-052',
        nik: '5371042802920007',
        reporterName: 'Agustina Neno',
        reporterPhone: '082237119088',
        rtNumber: '012',
        rwNumber: '004',
        addressDetail: 'RT 012 / RW 004, Pemukiman Fatululi Tengah',
        category: 'subsidi_minyak_tanah',
        subCategory: 'Subsidi Minyak',
        urgency: 'tinggi',
        isConfidential: false,
        title: 'Kelangkaan Kuota Minyak Tanah Subsidi & Antrean Jeriken di Pangkalan RT 012',
        description:
          'Warga RT 012 / RW 004 kesulitan mendapatkan kuota minyak tanah subsidi karena antrean jeriken dari luar wilayah RT pada saat truk tangki menurunkan pasokan.',
        photoDataUrl: '',
        qrSourcePost: 'Pos RT 012 / RW 004',
        status: 'menunggu_verifikasi',
        targetAgency: 'Disperindag Kota Kupang & Agen Pertamina',
        officialLetterNumber: '',
        adminNotes:
          'Menunggu verifikasi kartu kendali kuota warga oleh Kasi Trantib dan Ketua RT 012.',
        verifiedByUid: 'admin-kelurahan',
        verifiedByName: 'Hendrikus Lulan, A.Md (Admin & Arsip Kelurahan)',
      },
    ];

    for (const item of dummyComplaints) {
      await db
        .insert(complaints)
        .values(item)
        .onConflictDoUpdate({
          target: complaints.ticketNumber,
          set: {
            status: item.status,
            targetAgency: item.targetAgency,
            officialLetterNumber: item.officialLetterNumber,
            adminNotes: item.adminNotes,
            verifiedByUid: item.verifiedByUid,
            verifiedByName: item.verifiedByName,
            updatedAt: new Date(),
          },
        });
    }

    return fetchComplaintsFromPostgres();
  } catch (error) {
    console.error('Error seeding dummy data in PostgreSQL:', error);
    throw new Error('Gagal memuat ulang data dummy ke database PostgreSQL.', { cause: error });
  }
}

