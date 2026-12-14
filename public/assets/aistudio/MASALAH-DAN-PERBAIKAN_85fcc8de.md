# SIPEMAS Fatululi — Perbaikan CRUD agar Demo Berjalan Lancar

Instruksi untuk AI Studio: tujuan utama adalah **demo web berjalan lancar tanpa data hilang atau error**. Kerjakan berurutan dari **Tahap 0** sampai **Tahap 5**. Setiap butir punya **Hasil yang diharapkan** yang harus bisa diperiksa sebelum lanjut. Jangan mengubah tampilan yang sudah berjalan kecuali disebut.

Tanda: **[TERBUKTI]** = terlihat saat uji di web live (`https://lapor-fatululi.vercel.app`). **[DARI KODE]** = dari membaca kode, belum dicoba lewat request.

**Penting:** ada dua backend terpisah. `server.ts` + `src/services/postgresComplaintService.ts` dipakai di AI Studio/lokal. `api/index.js` dipakai di Vercel (sesuai `vercel.json`). Setiap perbaikan backend harus diterapkan di **keduanya**, atau disatukan (lihat M-14).

## Ringkasan status CRUD saat ini
| Operasi | Status | Masalah utama |
|---|---|---|
| Create pengaduan | Jalan, tapi data bisa hilang | M-01 |
| Create akun petugas | Jalan | M-04 (sandi disimpan polos) |
| Read / lacak | Jalan sebagian | M-01, M-08, M-09, M-10, M-11 |
| Update status | Jalan, tapi tanpa batas hak akses | M-02, M-03, M-07 |
| Delete | **Tidak ada** | M-16 |

---

## PRIORITAS PERBAIKAN (kerjakan menurut urutan ini)

Tahap 0–5 di bawah hanya pengelompokan per operasi CRUD. **Urutan pengerjaan mengikuti tabel prioritas ini.**

| Prioritas | Arti | Butir (urut kerja) | Alasan |
|---|---|---|---|
| **P0 — Wajib sebelum demo** | Tanpa ini demo bisa gagal di depan penonton | **M-01** data hilang → **M-10** kartu detail salah tiket → **M-11** cari dengan `#` → **M-09** cari dengan NIK → **M-13** tombol Ekspor PDF mati → **M-12** validasi formulir | Alur utama demo: kirim → lacak → verifikasi → selesai. Semua harus mulus dan datanya tidak boleh hilang |
| **P1 — CRUD lengkap dan aman** | Fitur inti yang kurang atau bisa disalahgunakan | **M-16** Hapus/Arsip → **M-02** celah `Authorization` → **M-07** hak akses per peran → **M-03** token JWT → **M-04** hash sandi | CRUD baru C, R, U; Update bisa dipakai siapa saja; peran belum dibedakan |
| **P2 — Kebocoran data dan akses terbuka** | Risiko bila web dibuka ke publik | **M-08** daftar publik membocorkan semua laporan → **M-05** sandi demo di halaman login → **M-06** endpoint `seed-dummy` dan kode daftar petugas terbuka | Wajib selesai sebelum hosting resmi, boleh menyusul setelah demo jika sandi dan endpoint sementara disembunyikan |
| **P3 — Stabilitas jangka menengah** | Perbaikan struktur, tidak terlihat saat demo | **M-14** satukan dua backend → **M-15** rate limit dan CAPTCHA → **M-17** foto ke storage objek | Mengurangi bug berulang dan beban database |
| **P4 — Kerapian** | Kosmetik dan perawatan | **M-18** nomor telepon placeholder → **M-19** gambar hero → **M-22** `npm install` bersih → **M-21** bundle besar → **M-20** konfigurasi Firebase → **M-23** pecah `App.tsx` | Tidak memblokir demo |

**Syarat lanjut:** setelah P0 selesai, jalankan skenario uji 1–5 dan 9. Setelah P1 selesai, jalankan skenario 6–8, 10, 11 dan 13. Setelah P2, jalankan skenario 12. Bila ada yang gagal, perbaiki dulu sebelum lanjut ke prioritas berikutnya.

---

## Tahap 0 — Fondasi data (wajib, sebelum yang lain)

### M-01. Data pengaduan hilang / tidak konsisten [TERBUKTI]
**Gejala:** tiket baru hilang saat dicek lagi. Tiket `FTL-202612-3880` yang sudah ditandai selesai tidak bisa dilacak publik. `GET /api/complaints/track` sempat mengembalikan 4 tiket, lalu 3 tiket. Jumlah di dashboard petugas berbeda dengan pelacakan publik.

**Penyebab (dari kode):** `api/index.js` membungkus setiap query dengan `try { ... } catch { ...fallback memori... }` (baris sekitar 184, 243, 309, 429, 580). `fallbackComplaints` dan `fallbackOfficers` hidup di memori satu instance serverless. Jika koneksi DB gagal (mis. `DATABASE_URL` kosong/salah, atau timeout 8 detik), data hanya tersimpan di memori instance itu, lalu hilang atau tidak terlihat dari instance lain. Error DB tidak pernah ditampilkan.

**Perbaikan:**
1. Hapus `fallbackComplaints`, `fallbackOfficers`, dan semua blok `catch { ...fallback... }` di `api/index.js`. Ganti dengan `catch (err) { console.error(err); return res.status(503).json({ error: 'Database tidak tersedia, coba lagi.' }); }`.
2. Tambah `GET /api/health` yang menjalankan `SELECT 1` dan mengembalikan `{ ok: true }` atau 503.
3. Pastikan `DATABASE_URL` terpasang di Vercel (Settings → Environment Variables) dan skema `src/db/init_sipemas_fatululi.sql` sudah dijalankan di database itu.
4. Di frontend, tampilkan toast error jelas saat API mengembalikan 503. Jangan menampilkan "belum ada pengaduan" saat sebenarnya gagal memuat.
5. Seed data demo lewat skrip (`npm run seed`), bukan lewat endpoint publik (lihat M-06).

**Hasil yang diharapkan:**
- Kirim 1 pengaduan lalu panggil `GET /api/complaints/track?q=<nomor tiket>` 10 kali berturut-turut: tiket muncul di **10 dari 10** panggilan.
- Reload halaman berkali-kali: tiket dan jumlah di dashboard tidak berubah.
- `GET /api/health` mengembalikan `{ "ok": true }`.
- Jika `DATABASE_URL` dikosongkan, semua endpoint menjawab 503 dengan pesan jelas, bukan data kosong.

---

## Tahap 1 — CREATE (kirim pengaduan, buat akun)

### M-12. Validasi formulir pengaduan [TERBUKTI]
**Gejala:** penghitung NIK menampilkan "16/16 digit" untuk 10 digit. Kolom kosong hanya ditangkap validasi bawaan browser ("Please fill out this field"), tanpa pesan Bahasa Indonesia. Nomor HP tidak divalidasi.

**Perbaikan:**
1. Penghitung NIK memakai panjang angka yang sebenarnya (`nik.replace(/\D/g,'').length`).
2. Tambah `noValidate` pada form dan validasi sendiri dengan pesan per kolom, contoh: "Nama lengkap wajib diisi", "NIK harus 16 digit angka", "Nomor HP tidak valid (contoh 0812xxxxxxx)".
3. Validasi server tetap dipertahankan (NIK 16 digit, kolom wajib, foto ≤ 3 MB).
4. Setelah sukses: tampilkan nomor tiket besar dengan tombol "Salin nomor tiket", dan kosongkan form.

**Hasil yang diharapkan:**
- NIK 10 digit → penghitung "10/16" dan pesan merah "NIK harus 16 digit angka"; tidak ada tiket terbit.
- Form kosong → pesan Bahasa Indonesia di bawah tiap kolom wajib.
- Data valid → toast sukses, nomor tiket tampil dan bisa disalin, tiket langsung terlihat di Lacak Status dan di dashboard petugas.

### M-04. Pembuatan akun petugas: sandi disimpan polos [DARI KODE]
**Lokasi:** `src/services/postgresComplaintService.ts` sekitar baris 320 (`phone: input.password`) dan 356 (`u.phone === password`); logika serupa di `api/index.js`. Sandi disimpan tanpa hash di kolom `phone`, dan login memuat seluruh tabel `users` lalu mencocokkan di memori.

**Perbaikan:**
1. Tambah kolom `password_hash TEXT` dan `username TEXT UNIQUE` pada tabel `users` (ubah `src/db/schema.ts` dan `init_sipemas_fatululi.sql`). Jangan memakai `email`/`rw_number`/`phone` untuk data yang bukan miliknya.
2. Hash dengan `bcryptjs` saat register. Login memakai `SELECT ... WHERE username = $1` lalu `bcrypt.compare`.
3. Seed ulang 4 akun demo dengan sandi ter-hash.

**Hasil yang diharapkan:**
- Kolom sandi di DB berisi hash (`$2b$...`), bukan teks asli.
- Akun baru dan akun demo tetap bisa login dengan sandi yang sama seperti sebelumnya.
- Mendaftar dengan username yang sudah ada → pesan "Username sudah terdaftar".

---

## Tahap 2 — READ (lacak, daftar, dashboard)

### M-11. Pencarian tiket gagal jika memakai awalan `#` [TERBUKTI]
Input `#FTL-202612-3880` gagal, `FTL-202612-3880` berhasil.
**Perbaikan:** normalisasi input di klien dan server: `trim()`, hapus `#` dan spasi, huruf besar.
**Hasil yang diharapkan:** `#FTL-202612-3880`, `ftl-202612-3880`, dan ` FTL-202612-3880 ` semuanya menemukan tiket yang sama.

### M-09. Pencarian dengan NIK tidak berfungsi [TERBUKTI]
**Gejala:** kolom bertuliskan "Nomor Tiket atau 16 digit NIK", tapi NIK valid hasilnya "tidak ditemukan".
**Perbaikan:** server mencocokkan `nik = $1` (NIK penuh hanya di server) untuk input 16 digit angka, lalu mengembalikan laporan milik NIK itu dengan NIK tersamar. Hapus pencocokan NIK tersamar di klien (`src/App.tsx` sekitar baris 690–715).
**Hasil yang diharapkan:** mencari `5371000000000001` menampilkan semua tiket milik NIK itu, dengan NIK tampil `537100******0001`.

### M-10. Kartu detail menampilkan data tiket sebelumnya; data publik tidak sinkron [TERBUKTI]
**Perbaikan:**
1. Sumber data tunggal dari API. Hapus pencocokan di data lokal klien sebelum memanggil server.
2. Reset state `trackedComplaint` sebelum memuat hasil baru, dan beri `key={ticketNumber}` pada kartu detail.
3. Tombol "Perbarui Status Terbaru" selalu memanggil ulang API.

**Hasil yang diharapkan:**
- Mencari tiket A lalu tiket B: kartu detail langsung menampilkan data B, tidak pernah data A.
- Setelah petugas mengubah status, "Perbarui Status Terbaru" menampilkan tahap dan riwayat terbaru, sama dengan dashboard petugas.

### M-08. Daftar pengaduan publik membuka semua laporan [TERBUKTI]
**Gejala:** `GET /api/complaints/track?q=` tanpa login dan tanpa kata kunci mengembalikan **seluruh** pengaduan: judul, uraian, RT/RW, instansi, dan nama pelapor lengkap.
**Perbaikan:**
1. Tanpa kata kunci → daftar kosong (penghitung beranda memakai endpoint agregat terpisah, hanya angka).
2. Pencarian hanya mengembalikan tiket yang cocok **persis** (bukan `includes`).
3. Nama pelapor selalu disamarkan di jalur publik (`Dodi D.`). Untuk laporan rahasia (`is_confidential`) jangan tampilkan uraian dan lokasi detail.
4. Hapus daftar "Nomor Tiket Pengaduan Terdaftar" dari panel Lacak Status.

**Hasil yang diharapkan:** panggilan tanpa kata kunci → `{ "items": [] }`. Mencari nomor tiket persis → tepat 1 hasil, nama pelapor tersamar. Penghitung di beranda tetap menampilkan jumlah yang benar.

### M-17. Foto bukti ikut terkirim di daftar [DARI KODE]
`photo_data_url` menyimpan base64 di kolom teks dan ikut di respons daftar. Pindahkan ke penyimpanan objek (Firebase Storage, karena proyek Firebase sudah ada), simpan URL saja, batasi tipe (jpg/png/webp) dan ukuran di server.
**Hasil yang diharapkan:** respons daftar kecil (tanpa base64), foto tampil di detail tiket petugas, unggah file non-gambar ditolak.

---

## Tahap 3 — UPDATE (verifikasi, disposisi, surat, selesai)

### M-02. Status bisa diubah siapa saja yang mengirim header `Authorization` apa pun [DARI KODE]
**Lokasi:** `server.ts` (`PATCH /api/complaints/:id/status`, sekitar baris 395) dan `api/index.js` baris 476–495. Kondisi `if ((!officerHeader || !validTokens.has(officerToken)) && !authHeader)` meloloskan request dengan header `Authorization` sembarang.
**Perbaikan:** hapus pengecekan `authHeader` yang longgar. Pakai satu fungsi `requireOfficer(req)` bersama untuk kedua backend (lihat M-03).
**Hasil yang diharapkan:** `curl -X PATCH .../api/complaints/1/status -H "Authorization: x" -d '{"status":"selesai"}'` → 401/403 dan data tidak berubah.

### M-03. Token petugas statis dan dikirim dari klien [DARI KODE]
**Lokasi:** `src/App.tsx` sekitar baris 83–114 dan 480 (`securityToken: 'FTL-SEC-...'`), `server.ts` (`VALID_OFFICER_TOKENS`), `api/index.js` (`validTokens`). Token sama untuk semua sesi, ada di bundle publik, dan tidak kedaluwarsa.
**Perbaikan:** `POST /api/auth/login` mengembalikan JWT bertanda tangan (`jose`) dengan `sub`, `role`, `rtScope`, `exp` 8 jam, rahasia dari env `JWT_SECRET`. Klien mengirim `Authorization: Bearer <jwt>`. Server membaca role dari token, bukan dari header `x-officer-role`. Aktor di log (`actorName`, `actorRole`) diambil dari token, bukan dari body request.
**Hasil yang diharapkan:** login normal tetap lancar untuk semua akun; token yang diubah satu karakter → 401; token kedaluwarsa → 401; riwayat penanganan mencatat nama petugas yang sebenarnya login.

### M-07. Hak akses per peran tidak ditegakkan [TERBUKTI]
**Gejala:** `rt012` bisa melihat tiket RT 003 lewat filter, melihat semua tiket di dropdown tindak lanjut, mengubah status tiket RT lain, dan memundurkan tahap tiket (4 → 3). Semua peran punya menu dan tombol sama.
**Perbaikan (di server, bukan hanya UI):**
1. Matriks izin:
   - `ketua_rt`: hanya tiket dengan `rt_number = rtScope`; hanya boleh status `koordinasi_rt_rw` dan catatan; tidak boleh disposisi instansi atau selesai.
   - `kasi_trantib`: verifikasi dan disposisi ke instansi, semua RT.
   - `lurah`: semua aksi, termasuk "Selesai".
   - `staf_admin`: lihat semua, buat surat, ekspor arsip; tidak mengubah status verifikasi.
2. Endpoint daftar petugas memfilter `WHERE rt_number = $rtScope` untuk `ketua_rt`, dan dropdown tindak lanjut memakai daftar yang sudah terfilter itu.
3. Urutan tahap: `menunggu_verifikasi → ditinjau_kelurahan → koordinasi_rt_rw → diteruskan_instansi → selesai`. Tolak perubahan mundur kecuali oleh Lurah (dengan catatan alasan).
4. Sembunyikan tombol di UI sesuai peran, sebagai tambahan pemeriksaan server.

**Hasil yang diharapkan:**
- Login `rt012`: daftar dan dropdown hanya berisi tiket RT 012. PATCH status tiket RT 003 → 403. PATCH ke `selesai` → 403.
- Login `trantib`: verifikasi dan disposisi berhasil di semua RT.
- Login `lurah`: dapat menandai selesai; nomor surat otomatis terbentuk (`400.10.2/<n>/KEL-FTL/<bulan romawi>/<tahun>`).
- Alur demo utama (RT mediasi → Trantib disposisi → Lurah selesai) berjalan tanpa error.

### M-13. Tombol "Ekspor Laporan PDF" di navigasi atas tidak memberi respons [TERBUKTI]
Tombol lain (surat pengantar, surat resmi, buku arsip) menampilkan toast dan mengunduh PDF; tombol ini tidak.
**Perbaikan:** hubungkan ke fungsi di `src/utils/pdfGenerator.ts` atau hapus bila duplikat. Tampilkan toast sukses/gagal; jika belum ada data tampilkan "Belum ada data untuk diekspor".
**Hasil yang diharapkan:** klik tombol → file PDF terunduh berisi daftar pengaduan, disertai toast "Laporan PDF berhasil diunduh".

---

## Tahap 4 — DELETE (belum ada sama sekali)

### M-16. Tidak ada hapus/arsip pengaduan [TERBUKTI]
Tidak ada tombol hapus atau arsip di UI mana pun. Untuk data pemerintah, gunakan **soft delete**, bukan hapus fisik.
**Perbaikan:**
1. Tambah kolom `deleted_at TIMESTAMP NULL` dan `deleted_by TEXT` di tabel `complaints` (ubah `schema.ts` dan SQL awal).
2. Endpoint `DELETE /api/admin/complaints/:id` (hanya `lurah` dan `staf_admin`), mengisi `deleted_at`, `deleted_by`, dan menulis baris di `complaint_logs` ("Diarsipkan oleh X, alasan: ...").
3. Tombol "Arsipkan" di tabel dan form tindak lanjut, dengan dialog konfirmasi dan kolom alasan wajib. Jangan memakai `alert()`/`confirm()` bawaan browser, pakai modal sendiri.
4. Semua query publik dan petugas menambahkan `WHERE deleted_at IS NULL`. Tambah tab/filter "Diarsipkan" untuk Lurah dan Admin dengan tombol "Pulihkan".

**Hasil yang diharapkan:**
- Lurah mengarsipkan tiket → langsung hilang dari daftar petugas dan dari Lacak Status publik (hasil "tidak ditemukan"), penghitung dashboard berkurang.
- Tiket muncul di filter "Diarsipkan" dengan alasan dan nama pengarsip; "Pulihkan" mengembalikannya.
- `ketua_rt` dan `kasi_trantib` tidak melihat tombol Arsipkan, dan DELETE dari mereka → 403.

---

## Tahap 5 — Keamanan dan kerapian sebelum demo

### M-05. Sandi akun demo tampil di halaman login [TERBUKTI]
Layar "Masuk Akun" menampilkan username dan sandi 4 akun beserta tombol "Masuk Langsung"; sandi juga tertanam di `src/App.tsx` sekitar baris 83–114.
**Perbaikan:** pindahkan akun demo ke database (seed, sandi ter-hash). Tampilkan panel "Akun Demo" hanya jika `VITE_DEMO_MODE=true`, mati secara default. Ganti sandi keempat akun karena sudah terlanjur terbuka.
**Hasil yang diharapkan:** build produksi tidak menampilkan sandi di UI maupun di bundle JS (`grep "Fatululi#" dist -r` tidak menemukan apa pun). Untuk demo, nyalakan `VITE_DEMO_MODE` secara sadar.

### M-06. Endpoint testing dan pendaftaran petugas terbuka [DARI KODE]
- `POST /api/testing/seed-dummy` tanpa autentikasi bisa mereset data. Hapus dari produksi atau batasi ke `NODE_ENV !== 'production'` dan token admin.
- Kode pendaftaran `FATULULI-2026` tertulis di UI (`src/App.tsx` sekitar baris 2995–3117) dan di server. Pindahkan ke env `OFFICE_REGISTRATION_CODE`, hapus dari UI, tambah rate limit untuk login dan register.

**Hasil yang diharapkan:** `curl -X POST .../api/testing/seed-dummy` di produksi → 404/403. Registrasi dengan kode salah → 403. Login salah 10 kali berturut-turut → 429.

### M-14. Dua backend berbeda perilaku [DARI KODE]
Satukan logika bisnis ke modul bersama (mis. `src/server/*.ts`) yang dipakai `server.ts` dan handler Vercel. Minimal, semua perbaikan di atas diterapkan di keduanya.
**Hasil yang diharapkan:** skenario uji akhir memberi hasil sama di AI Studio dan di Vercel.

### M-15. Rate limit pengiriman hanya di memori [DARI KODE]
`submissionTimestampsByIp` di `server.ts` (30 laporan/menit) tidak efektif di serverless. Simpan di DB atau layanan seperti Upstash, batasi sekitar 5 laporan/jam per IP dan per NIK, tambah CAPTCHA (Cloudflare Turnstile) di formulir publik.
**Hasil yang diharapkan:** pengiriman ke-6 dalam satu jam dari IP yang sama → 429 dengan pesan jelas; pengiriman normal tidak terganggu.

### Kerapian (tidak memblokir demo)
- **M-18.** Nomor telepon posko masih placeholder `(0380) 821xxx`. Isi nomor asli atau hapus.
- **M-19.** Gambar hero terkesan generik. Ganti foto Kelurahan Fatululi.
- **M-20.** `firebase-applet-config.json` ada di repo. Kunci web Firebase boleh publik, tapi pastikan Firestore/Storage rules ketat dan jangan commit `.env`.
- **M-21.** Bundle JS utama 929 kB. Pecah dengan `React.lazy` dan impor dinamis `jspdf`/`html2canvas` hanya saat ekspor PDF.
- **M-22.** `npm install` gagal tanpa `--legacy-peer-deps` (konflik `vite` dengan `@vitejs/plugin-react`). Selaraskan versi di `package.json`. **Hasil:** `npm install` bersih tanpa flag.
- **M-23.** `src/App.tsx` 4.941 baris. Pecah per halaman/komponen agar mudah dirawat.

---

## Skenario uji akhir (semua harus lulus sebelum demo)
Jalankan di **Vercel** dan di **AI Studio**.

| # | Langkah | Hasil yang diharapkan |
|---|---|---|
| 1 | Kirim pengaduan sebagai warga (data valid) | Tiket terbit dan bisa disalin; muncul di Lacak Status dan dashboard petugas |
| 2 | Reload halaman dan panggil API 10 kali | Tiket dan jumlah tidak berubah, tidak ada yang hilang |
| 3 | Kirim dengan NIK 10 digit dan form kosong | Pesan Bahasa Indonesia per kolom, tidak ada tiket terbit |
| 4 | Cari dengan nomor tiket (dengan dan tanpa `#`) dan dengan NIK | Tiket ditemukan, NIK tersamar |
| 5 | `GET /api/complaints/track?q=` tanpa kata kunci | `{ "items": [] }`, tidak ada kebocoran data |
| 6 | Login `rt012` → hanya tiket RT 012; ubah status tiket RT lain | Daftar terfilter; aksi ditolak 403 |
| 7 | Login `trantib` → verifikasi → disposisi + nomor surat → unduh PDF surat | Status berubah, riwayat mencatat nama petugas, PDF terunduh |
| 8 | Login `lurah` → tandai selesai | Status publik berubah menjadi selesai; nomor surat otomatis |
| 9 | Login `admin` → Ekspor Laporan PDF dan Buku Arsip | Kedua file terunduh dengan toast sukses |
| 10 | Lurah arsipkan tiket, lalu pulihkan | Hilang dari daftar dan Lacak Status; muncul di "Diarsipkan"; pulih dengan benar |
| 11 | PATCH tanpa token valid (`Authorization: x`) | 401/403, data tidak berubah |
| 12 | Halaman login produksi | Tidak ada sandi yang tampil |
| 13 | Daftarkan akun petugas baru dan login | Berhasil; sandi di DB berupa hash |

## Urutan kerja (menurut prioritas)
1. **P0:** M-01 → M-10 → M-11 → M-09 → M-13 → M-12. Uji skenario 1–5 dan 9.
2. **P1:** M-16 → M-02 → M-07 → M-03 → M-04. Uji skenario 6–8, 10, 11, dan 13.
3. **P2:** M-08 → M-05 → M-06. Uji skenario 12 dan 5.
4. **P3:** M-14 → M-15 → M-17.
5. **P4:** M-18, M-19, M-22, M-21, M-20, M-23.
6. Uji ulang seluruh 13 skenario di Vercel dan di AI Studio.
