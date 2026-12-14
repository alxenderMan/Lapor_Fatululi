import {
  ComplaintItem,
  ComplaintStats,
  CreateComplaintPayload,
  CreateSubsidyComplaintPayload,
  UpdateComplaintStatusPayload,
} from '../types/complaint.ts';

export function normalizeTicketQuery(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/[\s#]+/g, '')
    .toUpperCase();
}

export async function fetchComplaintStats(): Promise<ComplaintStats> {
  const response = await fetch('/api/complaints/stats');
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || 'Database tidak tersedia, coba lagi.');
  }
  return {
    total: Number(data.total || 0),
    inProgress: Number(data.inProgress || 0),
    resolved: Number(data.resolved || 0),
  };
}

export async function fetchComplaints(query?: string): Promise<ComplaintItem[]> {
  const normalized = query ? normalizeTicketQuery(query) : '';
  if (!normalized) {
    return [];
  }
  const url = `/api/complaints/track?q=${encodeURIComponent(normalized)}`;
  const response = await fetch(url);
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || 'Gagal memuat data pelacakan pengaduan.');
  }

  return Array.isArray(data.items) ? (data.items as ComplaintItem[]) : [];
}

export async function fetchAdminComplaints(
  officerJwt: string,
  archived = false
): Promise<ComplaintItem[]> {
  const url = archived ? '/api/admin/complaints?archived=true' : '/api/admin/complaints';
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${officerJwt}`,
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || 'Gagal memuat daftar pengaduan petugas.');
  }
  return Array.isArray(data.items) ? (data.items as ComplaintItem[]) : [];
}

export async function saveComplaint(payload: CreateComplaintPayload): Promise<ComplaintItem> {
  const response = await fetch('/api/complaints', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.complaint) {
    throw new Error(data.error || 'Gagal menyimpan pengaduan warga.');
  }
  return data.complaint as ComplaintItem;
}

export async function saveSubsidyComplaint(
  input: CreateSubsidyComplaintPayload
): Promise<ComplaintItem> {
  return saveComplaint({
    nik: input.nik,
    reporterName: 'Warga Pelapor Subsidi',
    reporterPhone: '081239001122',
    rtNumber: input.rtNumber,
    rwNumber: input.rwNumber,
    addressDetail: input.addressDetail,
    category: 'subsidi_minyak_tanah',
    subCategory: 'Subsidi Minyak',
    urgency: 'tinggi',
    isConfidential: false,
    title: `${input.kendalaDistribusi} — ${input.pangkalanLabel}`,
    description: input.description.trim(),
    qrSourcePost: `Pos RT ${input.rtNumber} / RW ${input.rwNumber}`,
    turnstileToken: input.turnstileToken,
  });
}

export async function updateComplaintStatus(
  complaintId: number,
  payload: UpdateComplaintStatusPayload,
  officerJwt: string
): Promise<ComplaintItem> {
  const response = await fetch(`/api/complaints/${complaintId}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${officerJwt}`,
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.complaint) {
    throw new Error(data.error || 'Gagal memperbarui status pengaduan.');
  }
  return data.complaint as ComplaintItem;
}

export async function archiveComplaint(
  complaintId: number,
  reason: string,
  officerJwt: string
): Promise<ComplaintItem> {
  const response = await fetch(`/api/admin/complaints/${complaintId}`, {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${officerJwt}`,
    },
    body: JSON.stringify({ reason }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.complaint) {
    throw new Error(data.error || 'Gagal mengarsipkan laporan pengaduan.');
  }
  return data.complaint as ComplaintItem;
}

export async function restoreComplaint(
  complaintId: number,
  officerJwt: string
): Promise<ComplaintItem> {
  const response = await fetch(`/api/admin/complaints/${complaintId}/restore`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${officerJwt}`,
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.complaint) {
    throw new Error(data.error || 'Gagal memulihkan laporan pengaduan.');
  }
  return data.complaint as ComplaintItem;
}

export interface OfficerAccountPayload {
  username: string;
  nipOrCode: string;
  password: string;
  name: string;
  jabatan: string;
  role: 'lurah' | 'kasi_trantib' | 'staf_admin' | 'ketua_rt';
  rtScope?: string;
  officeRegistrationCode: string;
}

export interface OfficerAccountResponse {
  id: string;
  username: string;
  token: string;
  name: string;
  jabatan: string;
  role: 'lurah' | 'kasi_trantib' | 'staf_admin' | 'ketua_rt';
  nipOrCode: string;
  rtScope?: string;
}

export async function registerOfficerAccount(
  payload: OfficerAccountPayload
): Promise<OfficerAccountResponse> {
  const response = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.account) {
    throw new Error(data.error || 'Gagal membuat akun petugas baru.');
  }
  return data.account as OfficerAccountResponse;
}

export async function loginOfficerAccount(
  usernameOrNip: string,
  password: string
): Promise<OfficerAccountResponse> {
  const response = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ usernameOrNip, password }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.account) {
    throw new Error(data.error || 'Username/NIP atau Kata Sandi tidak sesuai.');
  }
  return data.account as OfficerAccountResponse;
}

export async function exchangeFirebaseLogin(idToken: string): Promise<OfficerAccountResponse> {
  const response = await fetch('/api/auth/firebase-login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.account) {
    throw new Error(data.error || 'Gagal memverifikasi akun Google.');
  }
  return data.account as OfficerAccountResponse;
}
