import pg from 'pg';
import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import crypto from 'crypto';

const { Pool } = pg;

export const STATUS_ORDER = [
  'menunggu_verifikasi',
  'ditinjau_kelurahan',
  'koordinasi_rt_rw',
  'diteruskan_instansi',
  'selesai',
];

const VALID_ROLES = new Set(['lurah', 'kasi_trantib', 'staf_admin', 'ketua_rt']);

let sharedPool = null;
let schemaEnsured = false;

function getJwtSecretBytes() {
  const envSecret = (process.env.JWT_SECRET || '').trim();
  if (envSecret.length >= 16) {
    return new TextEncoder().encode(envSecret);
  }
  if (!globalThis.__sipemasEphemeralJwtSecret) {
    if (process.env.NODE_ENV === 'production') {
      console.warn(
        '[SIPEMAS Security Warning] JWT_SECRET belum diatur di environment production; menggunakan kunci sementara per-instance.'
      );
    }
    globalThis.__sipemasEphemeralJwtSecret = crypto.randomBytes(32).toString('hex');
  }
  return new TextEncoder().encode(globalThis.__sipemasEphemeralJwtSecret);
}

export function getDbPool() {
  if (sharedPool) return sharedPool;

  const rawUrl = (process.env.DATABASE_URL || '').trim();
  if (process.env.SQL_HOST && process.env.SQL_DB_NAME) {
    sharedPool = new Pool({
      host: process.env.SQL_HOST,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      ssl: process.env.SQL_SSL === 'true' ? { rejectUnauthorized: false } : false,
      max: 10,
      connectionTimeoutMillis: 15000,
    });
  } else if (rawUrl) {
    const cleanUrl = rawUrl.replace(/:(\[)([^\]]+)(\])@/, ':$2@');
    const isLocal = /localhost|127\.0\.0\.1|\/cloudsql/i.test(cleanUrl);
    sharedPool = new Pool({
      connectionString: cleanUrl,
      ssl: isLocal ? false : { rejectUnauthorized: false },
      max: 8,
      connectionTimeoutMillis: 8000,
    });
  } else {
    throw new Error('Konfigurasi database PostgreSQL tidak ditemukan.');
  }

  sharedPool.on('error', (err) => {
    console.error('PostgreSQL idle pool error:', err);
  });

  return sharedPool;
}

async function ensureSchemaOnce(db) {
  if (schemaEnsured) return;

  try {
    const check = await db.query(`
      SELECT
        to_regclass('public.users') IS NOT NULL AS has_users,
        to_regclass('public.complaints') IS NOT NULL AS has_complaints,
        to_regclass('public.complaint_logs') IS NOT NULL AS has_logs,
        to_regclass('public.rate_limits') IS NOT NULL AS has_rate_limits,
        EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'password_hash'
        ) AS has_password_hash,
        EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'complaints' AND column_name = 'deleted_at'
        ) AS has_deleted_at
    `);
    const row = check.rows[0];
    if (
      row &&
      row.has_users &&
      row.has_complaints &&
      row.has_logs &&
      row.has_rate_limits &&
      row.has_password_hash &&
      row.has_deleted_at
    ) {
      schemaEnsured = true;
      return;
    }
  } catch {
    // Proceed to DDL attempt below for fresh owner-level external databases
  }

  await db.query(`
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
  `);
  schemaEnsured = true;
}

export function getClientIp(req) {
  const fwd = req.headers?.['x-forwarded-for'];
  const first = Array.isArray(fwd) ? fwd[0] : typeof fwd === 'string' ? fwd.split(',')[0] : '';
  return (first || req.socket?.remoteAddress || 'unknown').trim() || 'unknown';
}

export function maskNik(nik) {
  const clean = String(nik || '').replace(/\D/g, '');
  if (clean.length < 10) return '537104**********';
  return `${clean.slice(0, 6)}******${clean.slice(-4)}`;
}

export function maskName(name, isConfidential) {
  if (isConfidential) {
    return 'Pelapor Rahasia (Dilindungi Kelurahan)';
  }
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return 'Warga Fatululi';
  return parts.map((p, idx) => (idx === 0 ? p : `${p.charAt(0)}.`)).join(' ');
}

export function normalizeTicketQuery(raw) {
  return String(raw || '')
    .trim()
    .replace(/[\s#]+/g, '')
    .toUpperCase();
}

function toIsoString(val) {
  if (!val) return new Date().toISOString();
  if (val instanceof Date) return val.toISOString();
  return String(val);
}

function getPhotoRef(row, includeConfidential) {
  const hasPhoto = Boolean(row.has_photo ?? (row.photo_data_url && String(row.photo_data_url).length > 0));
  if (!hasPhoto) return '';
  if (row.is_confidential && !includeConfidential) return '';
  if (typeof row.photo_ref === 'string' && row.photo_ref) return row.photo_ref;
  if (typeof row.photo_data_url === 'string' && row.photo_data_url.startsWith('https://')) {
    return row.photo_data_url;
  }
  return `/api/complaints/${row.id}/photo`;
}

export function mapComplaintRow(row, logs, options = {}) {
  const { publicView = true, maskConfidentialIdentity = true } = options;
  const isConfidential = Boolean(row.is_confidential);
  const hideSensitiveText = publicView && isConfidential;
  const hasPhoto = Boolean(row.has_photo ?? (row.photo_data_url && String(row.photo_data_url).length > 0));

  return {
    id: row.id,
    ticketNumber: row.ticket_number,
    nikMasked: maskNik(row.nik),
    reporterName: publicView
      ? maskName(row.reporter_name, isConfidential)
      : isConfidential && maskConfidentialIdentity
      ? 'Pelapor Rahasia (Identitas Dilindungi)'
      : row.reporter_name,
    reporterPhone:
      publicView || (isConfidential && maskConfidentialIdentity)
        ? undefined
        : row.reporter_phone || undefined,
    rtNumber: row.rt_number,
    rwNumber: row.rw_number,
    addressDetail: isConfidential
      ? `Wilayah RT ${row.rt_number} / RW ${row.rw_number}, Kel. Fatululi (Lokasi Spesifik Dirahasiakan)`
      : row.address_detail,
    category: row.category,
    subCategory: row.sub_category,
    urgency: row.urgency,
    isConfidential,
    title: row.title,
    description: hideSensitiveText
      ? 'Laporan bersifat khusus/rahasia. Isi kronologi hanya dapat dilihat oleh Lurah dan Kasi Trantib Fatululi.'
      : row.description,
    photoDataUrl: getPhotoRef(row, !publicView),
    hasPhoto,
    qrSourcePost: row.qr_source_post || 'PORTAL-UTAMA',
    status: row.status,
    targetAgency: row.target_agency || 'Internal Kelurahan Fatululi',
    officialLetterNumber: row.official_letter_number || '',
    adminNotes: row.admin_notes || '',
    verifiedByName: row.verified_by_name || '',
    deletedAt: row.deleted_at ? toIsoString(row.deleted_at) : null,
    deletedBy: row.deleted_by || '',
    deleteReason: row.delete_reason || '',
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
    logs: (logs || []).map((l) => ({
      id: l.id,
      complaintId: l.complaint_id,
      status: l.status,
      note: l.note,
      actorName: l.actor_name,
      actorRole: l.actor_role,
      createdAt: toIsoString(l.created_at),
    })),
  };
}

export async function issueOfficerJwt(account) {
  return new SignJWT({
    username: account.username,
    name: account.name,
    jabatan: account.jabatan,
    role: account.role,
    nipOrCode: account.nipOrCode || '',
    rtScope: account.rtScope || '',
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(String(account.id))
    .setIssuedAt()
    .setExpirationTime('8h')
    .sign(getJwtSecretBytes());
}

export async function requireOfficer(req) {
  const authHeader = String(req.headers?.authorization || '');
  if (!authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  if (!token || token.length < 20) {
    return null;
  }
  try {
    const { payload } = await jwtVerify(token, getJwtSecretBytes(), {
      algorithms: ['HS256'],
    });
    const role = String(payload.role || '');
    if (!VALID_ROLES.has(role) || !payload.sub) {
      return null;
    }
    return {
      uid: String(payload.sub),
      username: String(payload.username || ''),
      name: String(payload.name || 'Aparat Kelurahan'),
      jabatan: String(payload.jabatan || 'Aparat Kelurahan Fatululi'),
      role,
      nipOrCode: String(payload.nipOrCode || ''),
      rtScope: payload.rtScope ? String(payload.rtScope).padStart(3, '0') : undefined,
    };
  } catch {
    return null;
  }
}

async function isRateLimited(db, key, windowMinutes, maxAttempts) {
  await db.query(
    `DELETE FROM rate_limits WHERE limit_key = $1 AND created_at < NOW() - ($2 * INTERVAL '1 minute')`,
    [key, windowMinutes]
  );
  const countRes = await db.query(
    `SELECT COUNT(*)::int AS cnt FROM rate_limits WHERE limit_key = $1`,
    [key]
  );
  return (countRes.rows[0]?.cnt || 0) >= maxAttempts;
}

async function recordRateLimitHit(db, key) {
  await db.query(`INSERT INTO rate_limits (limit_key) VALUES ($1)`, [key]);
}

async function clearRateLimit(db, key) {
  await db.query(`DELETE FROM rate_limits WHERE limit_key = $1`, [key]);
}

function validateAndNormalizePhoto(raw) {
  const val = String(raw || '').trim();
  if (!val) return '';

  if (val.startsWith('https://')) {
    if (val.length > 1024) {
      throw new Error('URL foto bukti tidak valid.');
    }
    return val;
  }

  const match = val.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=\r\n]+)$/i);
  if (!match) {
    throw new Error('Format foto bukti harus berupa file gambar JPG, PNG, atau WEBP.');
  }

  const cleanBase64 = match[2].replace(/[\r\n]/g, '');
  const bytes = Buffer.from(cleanBase64, 'base64').length;
  if (bytes === 0 || bytes > 3 * 1024 * 1024) {
    throw new Error('Ukuran foto bukti terlalu besar (maksimal 3 MB).');
  }
  return `data:image/${match[1].toLowerCase()};base64,${cleanBase64}`;
}

async function verifyTurnstileIfConfigured(token, ip) {
  const secret = (process.env.TURNSTILE_SECRET_KEY || '').trim();
  if (!secret) return true;
  if (!token) return false;
  try {
    const resp = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret, response: String(token), remoteip: ip }),
    });
    const data = await resp.json();
    return Boolean(data?.success);
  } catch {
    return false;
  }
}

export function validateStatusUpdate({ officer, complaint, nextStatus, adminNotes }) {
  if (!STATUS_ORDER.includes(nextStatus)) {
    return { ok: false, code: 400, error: 'Tahapan status tindak lanjut tidak valid.' };
  }

  if (officer.role === 'staf_admin') {
    return {
      ok: false,
      code: 403,
      error: 'Akses Ditolak: Staf Administrasi tidak memiliki kewenangan mengubah status tindak lanjut.',
    };
  }

  if (officer.role === 'ketua_rt') {
    if (!officer.rtScope || complaint.rt_number !== officer.rtScope) {
      return {
        ok: false,
        code: 403,
        error: `Akses Ditolak: Ketua RT ${officer.rtScope || '-'} hanya berwenang menindaklanjuti laporan wilayah RT sendiri.`,
      };
    }
    if (nextStatus !== 'koordinasi_rt_rw') {
      return {
        ok: false,
        code: 403,
        error:
          'Akses Ditolak: Ketua RT hanya berwenang memperbarui koordinasi/mediasi RT/RW (bukan disposisi instansi atau penyelesaian akhir).',
      };
    }
  }

  if (officer.role === 'kasi_trantib' && nextStatus === 'selesai') {
    return {
      ok: false,
      code: 403,
      error: 'Akses Ditolak: Hanya Lurah Fatululi yang berwenang menetapkan status Selesai.',
    };
  }

  const currIdx = STATUS_ORDER.indexOf(complaint.status);
  const nextIdx = STATUS_ORDER.indexOf(nextStatus);
  if (currIdx !== -1 && nextIdx < currIdx) {
    if (officer.role !== 'lurah') {
      return {
        ok: false,
        code: 403,
        error:
          'Akses Ditolak: Tahapan status tidak dapat dimundurkan kecuali oleh Lurah dengan catatan alasan.',
      };
    }
    if (!String(adminNotes || '').trim() || String(adminNotes || '').trim().length < 5) {
      return {
        ok: false,
        code: 400,
        error: 'Wajib mengisi catatan alasan minimal 5 karakter saat mengembalikan tahapan status.',
      };
    }
  }

  return { ok: true };
}

function sendJson(res, status, data) {
  res.statusCode = status;
  if (typeof res.json === 'function') {
    return res.json(data);
  }
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(data));
}

function parseBody(req) {
  if (!req.body) return {};
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  return req.body;
}

const COMPLAINT_SELECT_COLUMNS = `
  id, ticket_number, nik, reporter_name, reporter_phone, rt_number, rw_number,
  address_detail, category, sub_category, urgency, is_confidential, title, description,
  CASE WHEN LENGTH(COALESCE(photo_data_url, '')) > 0 THEN TRUE ELSE FALSE END AS has_photo,
  CASE WHEN photo_data_url LIKE 'https://%' THEN photo_data_url ELSE '' END AS photo_ref,
  qr_source_post, status, target_agency, official_letter_number, admin_notes,
  verified_by_uid, verified_by_name, deleted_at, deleted_by, delete_reason,
  created_at, updated_at
`;

async function fetchLogsMap(db, complaintIds) {
  const map = new Map();
  if (!complaintIds.length) return map;
  const logsRes = await db.query(
    `SELECT * FROM complaint_logs WHERE complaint_id = ANY($1::int[]) ORDER BY created_at ASC`,
    [complaintIds]
  );
  for (const log of logsRes.rows) {
    const arr = map.get(log.complaint_id) || [];
    arr.push(log);
    map.set(log.complaint_id, arr);
  }
  return map;
}

function sendDbUnavailable(res, err) {
  console.error('Database operation failed:', err);
  return sendJson(res, 503, { error: 'Database tidak tersedia, coba lagi.' });
}

export async function handleApiRequest(req, res, firebaseVerifier = null) {
  const urlObj = new URL(req.url || '/', `http://${req.headers?.host || 'localhost'}`);
  const pathname = urlObj.pathname;
  const method = (req.method || 'GET').toUpperCase();
  const clientIp = getClientIp(req);

  // 1. Health Check
  if (method === 'GET' && pathname === '/api/health') {
    try {
      const db = getDbPool();
      await db.query('SELECT 1');
      return sendJson(res, 200, { ok: true });
    } catch (err) {
      console.error('Health check failed:', err);
      return sendJson(res, 503, { ok: false, error: 'Database tidak tersedia, coba lagi.' });
    }
  }

  // 2. Public Aggregate Stats (counts only, zero PII)
  if (method === 'GET' && pathname === '/api/complaints/stats') {
    try {
      const db = getDbPool();
      await ensureSchemaOnce(db);
      const statsRes = await db.query(`
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE status <> 'selesai')::int AS in_progress,
          COUNT(*) FILTER (WHERE status IN ('selesai', 'diteruskan_instansi'))::int AS resolved
        FROM complaints
        WHERE deleted_at IS NULL
      `);
      const row = statsRes.rows[0] || {};
      return sendJson(res, 200, {
        total: Number(row.total || 0),
        inProgress: Number(row.in_progress || 0),
        resolved: Number(row.resolved || 0),
      });
    } catch (err) {
      return sendDbUnavailable(res, err);
    }
  }

  // 3. Public Tracking Lookup (Empty without query; exact ticket or exact 16-digit NIK only)
  if (method === 'GET' && pathname === '/api/complaints/track') {
    try {
      const rawQuery = urlObj.searchParams.get('q') || '';
      const normalized = normalizeTicketQuery(rawQuery);
      if (!normalized) {
        return sendJson(res, 200, { items: [] });
      }

      const db = getDbPool();
      await ensureSchemaOnce(db);
      const cleanDigits = rawQuery.replace(/\D/g, '');

      let matchedRes;
      if (cleanDigits.length === 16 && /^[0-9]{16}$/.test(normalized)) {
        matchedRes = await db.query(
          `SELECT ${COMPLAINT_SELECT_COLUMNS}
           FROM complaints
           WHERE deleted_at IS NULL AND nik = $1
           ORDER BY created_at DESC`,
          [cleanDigits]
        );
      } else {
        matchedRes = await db.query(
          `SELECT ${COMPLAINT_SELECT_COLUMNS}
           FROM complaints
           WHERE deleted_at IS NULL
             AND (
               UPPER(REPLACE(REPLACE(ticket_number, '#', ''), ' ', '')) = $1
               OR UPPER(REPLACE(REPLACE(REPLACE(ticket_number, 'FTL-2026-', 'FTL-'), '#', ''), ' ', '')) = $1
             )
           ORDER BY created_at DESC`,
          [normalized]
        );
      }

      const ids = matchedRes.rows.map((r) => r.id);
      const logsMap = await fetchLogsMap(db, ids);
      const items = matchedRes.rows.map((row) =>
        mapComplaintRow(row, logsMap.get(row.id) || [], { publicView: true })
      );
      return sendJson(res, 200, { items });
    } catch (err) {
      return sendDbUnavailable(res, err);
    }
  }

  // 4. Complaint Evidence Photo Stream
  const photoMatch = pathname.match(/^\/api\/complaints\/(\d+)\/photo$/);
  if (method === 'GET' && photoMatch) {
    try {
      const complaintId = Number(photoMatch[1]);
      const db = getDbPool();
      await ensureSchemaOnce(db);
      const photoRes = await db.query(
        `SELECT photo_data_url, is_confidential, rt_number, deleted_at FROM complaints WHERE id = $1 LIMIT 1`,
        [complaintId]
      );
      if (!photoRes.rows.length || photoRes.rows[0].deleted_at) {
        return sendJson(res, 404, { error: 'Foto bukti tidak ditemukan.' });
      }
      const row = photoRes.rows[0];
      if (row.is_confidential) {
        const officer = await requireOfficer(req);
        if (
          !officer ||
          (officer.role === 'ketua_rt' && officer.rtScope !== row.rt_number)
        ) {
          return sendJson(res, 403, { error: 'Akses foto rahasia ditolak.' });
        }
      }
      const dataUrl = String(row.photo_data_url || '');
      if (!dataUrl) {
        return sendJson(res, 404, { error: 'Lampiran foto tidak tersedia.' });
      }
      if (dataUrl.startsWith('https://')) {
        res.statusCode = 302;
        res.setHeader('Location', dataUrl);
        return res.end();
      }
      const m = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i);
      if (!m) {
        return sendJson(res, 404, { error: 'Format foto tidak valid.' });
      }
      const buf = Buffer.from(m[2], 'base64');
      res.statusCode = 200;
      res.setHeader('Content-Type', m[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : m[1].toLowerCase());
      res.setHeader('Cache-Control', 'private, max-age=3600');
      return res.end(buf);
    } catch (err) {
      return sendDbUnavailable(res, err);
    }
  }

  // 5. Public Submit Complaint
  if (method === 'POST' && pathname === '/api/complaints') {
    try {
      const body = parseBody(req);
      const db = getDbPool();
      await ensureSchemaOnce(db);

      const ipLimited = await isRateLimited(db, `complaint_ip:${clientIp}`, 60, 5);
      if (ipLimited) {
        return sendJson(res, 429, {
          error: 'Batas pengiriman tercapai (maksimal 5 laporan per jam). Silakan coba lagi nanti.',
        });
      }

      const turnstileOk = await verifyTurnstileIfConfigured(body.turnstileToken, clientIp);
      if (!turnstileOk) {
        return sendJson(res, 400, {
          error: 'Verifikasi keamanan anti-bot gagal. Mohon muat ulang verifikasi dan coba lagi.',
        });
      }

      const cleanNik = String(body.nik || '').replace(/\D/g, '');
      if (cleanNik.length !== 16) {
        return sendJson(res, 400, {
          error: 'NIK harus 16 digit angka.',
        });
      }

      const nikLimited = await isRateLimited(db, `complaint_nik:${cleanNik}`, 60, 5);
      if (nikLimited) {
        return sendJson(res, 429, {
          error: 'Batas pengiriman untuk NIK ini tercapai (maksimal 5 laporan per jam).',
        });
      }

      const reporterName = String(body.reporterName || '').trim();
      const reporterPhone = String(body.reporterPhone || '').trim();
      const cleanPhone = reporterPhone.replace(/[\s\-()]/g, '');
      const rtRaw = String(body.rtNumber || '').replace(/\D/g, '');
      const rwRaw = String(body.rwNumber || '').replace(/\D/g, '');
      const title = String(body.title || '').trim();
      const description = String(body.description || '').trim();

      if (reporterName.length < 2) {
        return sendJson(res, 400, { error: 'Nama lengkap wajib diisi (minimal 2 karakter).' });
      }
      if (!/^(\+?62|0)[0-9]{8,13}$/.test(cleanPhone)) {
        return sendJson(res, 400, {
          error: 'Nomor HP tidak valid (contoh 0812xxxxxxx).',
        });
      }
      if (!rtRaw || !rwRaw) {
        return sendJson(res, 400, { error: 'Nomor RT dan RW wajib diisi.' });
      }
      if (title.length < 5) {
        return sendJson(res, 400, { error: 'Judul laporan wajib diisi (minimal 5 karakter).' });
      }
      if (description.length < 10) {
        return sendJson(res, 400, {
          error: 'Kronologi pengaduan wajib diisi secara jelas (minimal 10 karakter).',
        });
      }

      let normalizedPhoto = '';
      try {
        normalizedPhoto = validateAndNormalizePhoto(body.photoDataUrl);
      } catch (photoErr) {
        return sendJson(res, 400, { error: photoErr.message });
      }

      const rtNumber = rtRaw.padStart(3, '0');
      const rwNumber = rwRaw.padStart(3, '0');
      const cat = String(body.category || 'umum_lingkungan');
      const urg = String(body.urgency || (cat === 'musibah_darurat' ? 'darurat' : 'normal'));
      const conf = Boolean(body.isConfidential) || cat === 'khusus_rahasia';
      const initialStatus = urg === 'darurat' ? 'ditinjau_kelurahan' : 'menunggu_verifikasi';
      const targetAgency =
        cat === 'musibah_darurat'
          ? 'BPBD Kota Kupang & Damkar'
          : cat === 'subsidi_minyak_tanah'
          ? 'Disperindag Kota Kupang & Agen Pertamina'
          : cat === 'khusus_rahasia'
          ? 'Polsek Oebobo & Kasi Trantib'
          : 'Internal Kelurahan Fatululi';

      const now = new Date();
      const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
      const randSuffix = String(crypto.randomInt(1000, 9999));
      const ticketNumber = `FTL-${ym}-${randSuffix}`;

      const insertRes = await db.query(
        `INSERT INTO complaints (
          ticket_number, nik, reporter_name, reporter_phone, rt_number, rw_number,
          address_detail, category, sub_category, urgency, is_confidential,
          title, description, photo_data_url, qr_source_post, status, target_agency
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
        RETURNING ${COMPLAINT_SELECT_COLUMNS}`,
        [
          ticketNumber,
          cleanNik,
          reporterName,
          cleanPhone,
          rtNumber,
          rwNumber,
          String(body.addressDetail || `RT ${rtNumber} / RW ${rwNumber}, Kelurahan Fatululi`).trim(),
          cat,
          String(body.subCategory || 'Layanan Umum Lingkungan'),
          urg,
          conf,
          title,
          description,
          normalizedPhoto,
          String(body.qrSourcePost || 'PORTAL-UTAMA'),
          initialStatus,
          targetAgency,
        ]
      );

      const createdRow = insertRes.rows[0];
      const logNote =
        urg === 'darurat'
          ? `Laporan DARURAT diterima dari ${createdRow.qr_source_post} dan langsung masuk antrean prioritas Kasi Trantib & Posko Siaga.`
          : `Laporan warga berhasil diregistrasi melalui ${createdRow.qr_source_post} dengan Nomor Tiket ${createdRow.ticket_number}.`;

      const logRes = await db.query(
        `INSERT INTO complaint_logs (complaint_id, status, note, actor_name, actor_role)
         VALUES ($1,$2,$3,$4,$5) RETURNING *`,
        [
          createdRow.id,
          createdRow.status,
          logNote,
          'Sistem E-Lapor Fatululi',
          'Registrasi Digital',
        ]
      );

      await recordRateLimitHit(db, `complaint_ip:${clientIp}`);
      await recordRateLimitHit(db, `complaint_nik:${cleanNik}`);

      return sendJson(res, 201, {
        complaint: mapComplaintRow(createdRow, logRes.rows, { publicView: true }),
      });
    } catch (err) {
      return sendDbUnavailable(res, err);
    }
  }

  // 6. Officer Registration (bcrypt + env OFFICE_REGISTRATION_CODE + rate limit)
  if (method === 'POST' && pathname === '/api/auth/register') {
    try {
      const db = getDbPool();
      await ensureSchemaOnce(db);

      const authLimited = await isRateLimited(db, `auth_fail_ip:${clientIp}`, 15, 10);
      if (authLimited) {
        return sendJson(res, 429, {
          error: 'Terlalu banyak percobaan gagal. Silakan coba lagi setelah 15 menit.',
        });
      }

      const configuredCode = (process.env.OFFICE_REGISTRATION_CODE || '').trim().toUpperCase();
      const body = parseBody(req);
      const submittedCode = String(body.officeRegistrationCode || '').trim().toUpperCase();

      if (!configuredCode || submittedCode !== configuredCode) {
        await recordRateLimitHit(db, `auth_fail_ip:${clientIp}`);
        return sendJson(res, 403, {
          error:
            'Kode Otorisasi Kantor Kelurahan salah atau pendaftaran belum diaktifkan. Hubungi Lurah / Admin Utama.',
        });
      }

      const cleanUser = String(body.username || '')
        .trim()
        .toLowerCase();
      const cleanPass = String(body.password || '').trim();
      const cleanName = String(body.name || '').trim();
      const cleanNip = String(body.nipOrCode || cleanUser).trim();

      if (!/^[a-z0-9_.-]{3,32}$/.test(cleanUser) || cleanPass.length < 6 || cleanName.length < 2) {
        return sendJson(res, 400, {
          error:
            'Username (3-32 karakter huruf/angka), Nama Lengkap, dan Kata Sandi (minimal 6 karakter) wajib diisi.',
        });
      }

      const validRole = VALID_ROLES.has(body.role) ? body.role : 'staf_admin';
      const rtVal =
        validRole === 'ketua_rt'
          ? String(body.rtScope || '012')
              .replace(/\D/g, '')
              .padStart(3, '0')
          : '';
      const defaultJabatan =
        String(body.jabatan || '').trim() ||
        (validRole === 'lurah'
          ? 'Lurah Fatululi'
          : validRole === 'kasi_trantib'
          ? 'Kasi Trantib Fatululi'
          : validRole === 'ketua_rt'
          ? `Ketua RT ${rtVal}`
          : 'Staf Administrasi Kelurahan');

      const uidKey = `acct-${cleanUser}`;
      const existing = await db.query(
        `SELECT id FROM users WHERE LOWER(username) = $1 OR LOWER(uid) = $2 LIMIT 1`,
        [cleanUser, uidKey]
      );
      if (existing.rows.length > 0) {
        return sendJson(res, 409, {
          error: 'Username sudah terdaftar. Silakan langsung masuk (Login).',
        });
      }

      const passwordHash = await bcrypt.hash(cleanPass, 10);
      const inserted = await db.query(
        `INSERT INTO users (uid, username, email, full_name, role, jabatan, nip_or_code, rt_number, rw_number, phone, password_hash)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'','',$9)
         RETURNING *`,
        [uidKey, cleanUser, cleanUser, cleanName, validRole, defaultJabatan, cleanNip, rtVal, passwordHash]
      );

      const row = inserted.rows[0];
      const account = {
        id: row.uid,
        username: row.username || row.email,
        name: row.full_name,
        jabatan: row.jabatan,
        role: row.role,
        nipOrCode: row.nip_or_code || row.username || row.email,
        rtScope: row.rt_number || undefined,
      };
      const token = await issueOfficerJwt(account);
      await clearRateLimit(db, `auth_fail_ip:${clientIp}`);

      return sendJson(res, 201, { account: { ...account, token } });
    } catch (err) {
      return sendDbUnavailable(res, err);
    }
  }

  // 7. Officer Login (bcrypt.compare + JWT + DB rate limit)
  if (method === 'POST' && pathname === '/api/auth/login') {
    try {
      const db = getDbPool();
      await ensureSchemaOnce(db);

      const authLimited = await isRateLimited(db, `auth_fail_ip:${clientIp}`, 15, 10);
      if (authLimited) {
        return sendJson(res, 429, {
          error: 'Terlalu banyak percobaan login gagal (10 kali). Silakan tunggu 15 menit.',
        });
      }

      const body = parseBody(req);
      const cleanInput = String(body.usernameOrNip || '')
        .trim()
        .toLowerCase();
      const cleanPass = String(body.password || '').trim();

      if (!cleanInput || !cleanPass) {
        return sendJson(res, 400, { error: 'Username/NIP dan Kata Sandi wajib diisi.' });
      }

      const found = await db.query(
        `SELECT * FROM users
         WHERE LOWER(COALESCE(username, '')) = $1
            OR LOWER(email) = $1
            OR LOWER(COALESCE(nip_or_code, '')) = $1
            OR LOWER(uid) = $2
         LIMIT 1`,
        [cleanInput, `acct-${cleanInput}`]
      );

      const userRow = found.rows[0];
      const passwordHash = userRow?.password_hash || '';
      const validPassword =
        Boolean(userRow) &&
        Boolean(passwordHash) &&
        (await bcrypt.compare(cleanPass, passwordHash));

      if (!validPassword) {
        await recordRateLimitHit(db, `auth_fail_ip:${clientIp}`);
        return sendJson(res, 401, { error: 'Username/NIP atau Kata Sandi tidak sesuai.' });
      }

      const account = {
        id: userRow.uid,
        username: userRow.username || userRow.email,
        name: userRow.full_name,
        jabatan: userRow.jabatan,
        role: VALID_ROLES.has(userRow.role) ? userRow.role : 'staf_admin',
        nipOrCode: userRow.nip_or_code || userRow.rw_number || userRow.email,
        rtScope: userRow.rt_number || undefined,
      };
      const token = await issueOfficerJwt(account);
      await clearRateLimit(db, `auth_fail_ip:${clientIp}`);

      return sendJson(res, 200, { account: { ...account, token } });
    } catch (err) {
      return sendDbUnavailable(res, err);
    }
  }

  // 7b. Exchange verified Firebase Google ID token for SIPEMAS Officer JWT
  if (method === 'POST' && pathname === '/api/auth/firebase-login') {
    if (!firebaseVerifier) {
      return sendJson(res, 501, { error: 'Autentikasi Google belum diaktifkan pada server ini.' });
    }
    try {
      const body = parseBody(req);
      const idToken = String(body.idToken || '').trim();
      if (!idToken) {
        return sendJson(res, 400, { error: 'Token Google wajib disertakan.' });
      }
      const decoded = await firebaseVerifier(idToken);
      const emailLower = String(decoded.email || '').toLowerCase();
      const allowedEmails = new Set([
        'alxendergeghi@gmail.com',
        'lurah@fatululi.kupangkota.go.id',
        'admin@fatululi.kupangkota.go.id',
      ]);
      if (!allowedEmails.has(emailLower) && !emailLower.endsWith('@fatululi.kupangkota.go.id')) {
        return sendJson(res, 403, { error: 'Email Google tidak terdaftar sebagai Aparat Fatululi.' });
      }
      const db = getDbPool();
      await ensureSchemaOnce(db);
      const upsert = await db.query(
        `INSERT INTO users (uid, username, email, full_name, role, jabatan, rt_number, rw_number)
         VALUES ($1, $2, $3, $4, 'lurah', 'Lurah / Aparat Fatululi', '001', '001')
         ON CONFLICT (uid) DO UPDATE SET email = EXCLUDED.email
         RETURNING *`,
        [decoded.uid, emailLower, emailLower, decoded.name || 'Pegawai Kelurahan Fatululi']
      );
      const row = upsert.rows[0];
      const account = {
        id: row.uid,
        username: row.username || row.email,
        name: row.full_name,
        jabatan: row.jabatan,
        role: VALID_ROLES.has(row.role) ? row.role : 'kasi_trantib',
        nipOrCode: row.nip_or_code || row.email,
        rtScope: row.rt_number || undefined,
      };
      const token = await issueOfficerJwt(account);
      return sendJson(res, 200, { account: { ...account, token } });
    } catch (err) {
      console.error('Firebase login error:', err);
      return sendJson(res, 401, { error: 'Token Google tidak valid atau kedaluwarsa.' });
    }
  }

  // 8. Admin Complaints List (Strictly Officer JWT, supports ?archived=true for lurah/staf_admin, server RT scope for ketua_rt)
  if (method === 'GET' && pathname === '/api/admin/complaints') {
    const officer = await requireOfficer(req);
    if (!officer) {
      return sendJson(res, 401, {
        error: 'Akses Ditolak: Sesi petugas tidak valid atau sudah kedaluwarsa. Silakan login kembali.',
      });
    }

    const showArchived = urlObj.searchParams.get('archived') === 'true';
    if (showArchived && officer.role !== 'lurah' && officer.role !== 'staf_admin') {
      return sendJson(res, 403, {
        error: 'Akses Ditolak: Hanya Lurah dan Admin Kelurahan yang dapat mengakses arsip terhapus.',
      });
    }

    try {
      const db = getDbPool();
      await ensureSchemaOnce(db);
      const params = [];
      const conditions = [showArchived ? 'deleted_at IS NOT NULL' : 'deleted_at IS NULL'];

      if (officer.role === 'ketua_rt') {
        params.push(officer.rtScope || '000');
        conditions.push(`rt_number = $${params.length}`);
      }

      const listRes = await db.query(
        `SELECT ${COMPLAINT_SELECT_COLUMNS}
         FROM complaints
         WHERE ${conditions.join(' AND ')}
         ORDER BY created_at DESC`,
        params
      );

      const ids = listRes.rows.map((r) => r.id);
      const logsMap = await fetchLogsMap(db, ids);
      const maskConfidentialIdentity = officer.role === 'ketua_rt';

      const items = listRes.rows.map((row) =>
        mapComplaintRow(row, logsMap.get(row.id) || [], {
          publicView: false,
          maskConfidentialIdentity,
        })
      );
      return sendJson(res, 200, { items, profile: officer });
    } catch (err) {
      return sendDbUnavailable(res, err);
    }
  }

  // 9. Protected Officer Status Update (Both /api/complaints/:id/status and /api/admin/complaints/:id/status)
  const statusMatch = pathname.match(/^\/api\/(?:admin\/)?complaints\/(\d+)\/status$/);
  if (method === 'PATCH' && statusMatch) {
    const officer = await requireOfficer(req);
    if (!officer) {
      return sendJson(res, 401, {
        error: 'Akses Ditolak: Token otorisasi petugas tidak valid atau kedaluwarsa. Silakan login kembali.',
      });
    }

    const complaintId = Number(statusMatch[1]);
    if (!complaintId || Number.isNaN(complaintId)) {
      return sendJson(res, 400, { error: 'ID pengaduan tidak valid.' });
    }

    const body = parseBody(req);
    const nextStatus = String(body.status || '').trim();
    const targetAgency = String(body.targetAgency || 'Internal Kelurahan Fatululi').trim();
    const adminNotes = String(body.adminNotes || '').trim();
    const requestedLetterNo = String(body.officialLetterNumber || '').trim();

    if (!nextStatus) {
      return sendJson(res, 400, { error: 'Status tindak lanjut wajib dipilih.' });
    }

    try {
      const db = getDbPool();
      await ensureSchemaOnce(db);

      const currentRes = await db.query(
        `SELECT * FROM complaints WHERE id = $1 AND deleted_at IS NULL LIMIT 1`,
        [complaintId]
      );
      if (!currentRes.rows.length) {
        return sendJson(res, 404, { error: 'Data pengaduan tidak ditemukan atau sudah diarsipkan.' });
      }

      const current = currentRes.rows[0];
      const validation = validateStatusUpdate({
        officer,
        complaint: current,
        nextStatus,
        adminNotes,
      });
      if (!validation.ok) {
        return sendJson(res, validation.code, { error: validation.error });
      }

      const now = new Date();
      let letterNo = requestedLetterNo || current.official_letter_number || '';
      if (!letterNo && (nextStatus === 'diteruskan_instansi' || nextStatus === 'selesai')) {
        const romanMonths = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
        letterNo = `400.10.2/${100 + complaintId}/KEL-FTL/${romanMonths[now.getMonth()]}/${now.getFullYear()}`;
      }

      const updateRes = await db.query(
        `UPDATE complaints
         SET status = $1,
             target_agency = $2,
             official_letter_number = $3,
             admin_notes = $4,
             verified_by_uid = $5,
             verified_by_name = $6,
             updated_at = NOW()
         WHERE id = $7 AND deleted_at IS NULL
         RETURNING ${COMPLAINT_SELECT_COLUMNS}`,
        [
          nextStatus,
          targetAgency,
          letterNo,
          adminNotes,
          officer.uid,
          `${officer.name} (${officer.jabatan})`,
          complaintId,
        ]
      );

      await db.query(
        `INSERT INTO complaint_logs (complaint_id, status, note, actor_name, actor_role)
         VALUES ($1,$2,$3,$4,$5)`,
        [
          complaintId,
          nextStatus,
          adminNotes || `Status diperbarui menjadi ${nextStatus} dengan instansi tujuan ${targetAgency}.`,
          officer.name,
          officer.jabatan,
        ]
      );

      const logsMap = await fetchLogsMap(db, [complaintId]);
      return sendJson(res, 200, {
        complaint: mapComplaintRow(updateRes.rows[0], logsMap.get(complaintId) || [], {
          publicView: false,
          maskConfidentialIdentity: officer.role === 'ketua_rt',
        }),
      });
    } catch (err) {
      return sendDbUnavailable(res, err);
    }
  }

  // 10. Soft Delete / Archive Complaint (Only lurah and staf_admin)
  const deleteMatch = pathname.match(/^\/api\/admin\/complaints\/(\d+)$/);
  if (method === 'DELETE' && deleteMatch) {
    const officer = await requireOfficer(req);
    if (!officer) {
      return sendJson(res, 401, { error: 'Akses Ditolak: Token petugas tidak valid.' });
    }
    if (officer.role !== 'lurah' && officer.role !== 'staf_admin') {
      return sendJson(res, 403, {
        error: 'Akses Ditolak: Hanya Lurah atau Admin Kelurahan yang dapat mengarsipkan laporan.',
      });
    }

    const complaintId = Number(deleteMatch[1]);
    const body = parseBody(req);
    const reason = String(body.reason || '').trim();
    if (reason.length < 3) {
      return sendJson(res, 400, { error: 'Alasan pengarsipan wajib diisi (minimal 3 karakter).' });
    }

    try {
      const db = getDbPool();
      await ensureSchemaOnce(db);

      const archRes = await db.query(
        `UPDATE complaints
         SET deleted_at = NOW(),
             deleted_by = $1,
             delete_reason = $2,
             updated_at = NOW()
         WHERE id = $3 AND deleted_at IS NULL
         RETURNING ${COMPLAINT_SELECT_COLUMNS}`,
        [`${officer.name} (${officer.jabatan})`, reason, complaintId]
      );

      if (!archRes.rows.length) {
        return sendJson(res, 404, { error: 'Data pengaduan tidak ditemukan atau sudah diarsipkan.' });
      }

      await db.query(
        `INSERT INTO complaint_logs (complaint_id, status, note, actor_name, actor_role)
         VALUES ($1,$2,$3,$4,$5)`,
        [
          complaintId,
          archRes.rows[0].status,
          `Diarsipkan oleh ${officer.name}, alasan: ${reason}`,
          officer.name,
          officer.jabatan,
        ]
      );

      const logsMap = await fetchLogsMap(db, [complaintId]);
      return sendJson(res, 200, {
        complaint: mapComplaintRow(archRes.rows[0], logsMap.get(complaintId) || [], {
          publicView: false,
          maskConfidentialIdentity: false,
        }),
      });
    } catch (err) {
      return sendDbUnavailable(res, err);
    }
  }

  // 11. Restore Archived Complaint (Only lurah and staf_admin)
  const restoreMatch = pathname.match(/^\/api\/admin\/complaints\/(\d+)\/restore$/);
  if (method === 'POST' && restoreMatch) {
    const officer = await requireOfficer(req);
    if (!officer) {
      return sendJson(res, 401, { error: 'Akses Ditolak: Token petugas tidak valid.' });
    }
    if (officer.role !== 'lurah' && officer.role !== 'staf_admin') {
      return sendJson(res, 403, {
        error: 'Akses Ditolak: Hanya Lurah atau Admin Kelurahan yang dapat memulihkan laporan.',
      });
    }

    const complaintId = Number(restoreMatch[1]);
    try {
      const db = getDbPool();
      await ensureSchemaOnce(db);

      const restoreRes = await db.query(
        `UPDATE complaints
         SET deleted_at = NULL,
             deleted_by = '',
             delete_reason = '',
             updated_at = NOW()
         WHERE id = $1 AND deleted_at IS NOT NULL
         RETURNING ${COMPLAINT_SELECT_COLUMNS}`,
        [complaintId]
      );

      if (!restoreRes.rows.length) {
        return sendJson(res, 404, { error: 'Data arsip pengaduan tidak ditemukan.' });
      }

      await db.query(
        `INSERT INTO complaint_logs (complaint_id, status, note, actor_name, actor_role)
         VALUES ($1,$2,$3,$4,$5)`,
        [
          complaintId,
          restoreRes.rows[0].status,
          `Dipulihkan dari arsip oleh ${officer.name} (${officer.jabatan}).`,
          officer.name,
          officer.jabatan,
        ]
      );

      const logsMap = await fetchLogsMap(db, [complaintId]);
      return sendJson(res, 200, {
        complaint: mapComplaintRow(restoreRes.rows[0], logsMap.get(complaintId) || [], {
          publicView: false,
          maskConfidentialIdentity: false,
        }),
      });
    } catch (err) {
      return sendDbUnavailable(res, err);
    }
  }

  // 12. Disabled/Protected Testing Endpoint
  if (pathname === '/api/testing/seed-dummy') {
    if (process.env.NODE_ENV === 'production') {
      return sendJson(res, 404, { error: 'Endpoint tidak tersedia di produksi.' });
    }
    const officer = await requireOfficer(req);
    if (!officer || officer.role !== 'lurah') {
      return sendJson(res, 403, { error: 'Akses Ditolak: Gunakan skrip npm run seed di server.' });
    }
    return sendJson(res, 403, { error: 'Gunakan perintah npm run seed untuk seeding data demo.' });
  }

  return sendJson(res, 404, { error: 'Endpoint API tidak ditemukan.' });
}
