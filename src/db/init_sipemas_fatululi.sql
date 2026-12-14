-- ============================================================================
-- SKRIP SQL INISIALISASI & MIGRASI DATABASE POSTGRESQL: sipemas_fatululi
-- Jalankan di database PostgreSQL (Vercel / Neon / Supabase / Cloud SQL)
-- ============================================================================

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  uid TEXT NOT NULL UNIQUE,
  username TEXT UNIQUE,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'kasi_trantib',
  jabatan TEXT NOT NULL DEFAULT 'Kasi Ketentraman & Ketertiban Umum',
  nip_or_code TEXT DEFAULT '',
  rt_number TEXT DEFAULT '',
  rw_number TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  password_hash TEXT DEFAULT '',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS username TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS nip_or_code TEXT DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT DEFAULT '';

CREATE TABLE IF NOT EXISTS complaints (
  id SERIAL PRIMARY KEY,
  ticket_number TEXT NOT NULL UNIQUE,
  nik TEXT NOT NULL,
  reporter_name TEXT NOT NULL,
  reporter_phone TEXT NOT NULL,
  rt_number TEXT NOT NULL,
  rw_number TEXT NOT NULL,
  address_detail TEXT NOT NULL,
  category TEXT NOT NULL,
  sub_category TEXT NOT NULL,
  urgency TEXT NOT NULL DEFAULT 'normal',
  is_confidential BOOLEAN NOT NULL DEFAULT FALSE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  photo_data_url TEXT DEFAULT '',
  qr_source_post TEXT DEFAULT 'PORTAL-UTAMA',
  status TEXT NOT NULL DEFAULT 'menunggu_verifikasi',
  target_agency TEXT DEFAULT 'Internal Kelurahan Fatululi',
  official_letter_number TEXT DEFAULT '',
  admin_notes TEXT DEFAULT '',
  verified_by_uid TEXT DEFAULT '',
  verified_by_name TEXT DEFAULT '',
  deleted_at TIMESTAMP NULL,
  deleted_by TEXT DEFAULT '',
  delete_reason TEXT DEFAULT '',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE complaints ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP NULL;
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS deleted_by TEXT DEFAULT '';
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS delete_reason TEXT DEFAULT '';

CREATE TABLE IF NOT EXISTS complaint_logs (
  id SERIAL PRIMARY KEY,
  complaint_id INTEGER NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  note TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS rate_limits (
  id SERIAL PRIMARY KEY,
  limit_key TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_complaints_deleted_at ON complaints (deleted_at);
CREATE INDEX IF NOT EXISTS idx_complaints_nik ON complaints (nik);
CREATE INDEX IF NOT EXISTS idx_rate_limits_key_created ON rate_limits (limit_key, created_at);
