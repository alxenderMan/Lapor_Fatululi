import {
  ComplaintItem,
  CreateComplaintPayload,
  CreateSubsidyComplaintPayload,
  UpdateComplaintStatusPayload,
} from '../types/complaint.ts';

/**
 * Fetches complaints from the PostgreSQL-backed API endpoint.
 * Supports optional ticket number or 16-digit NIK filtering.
 */
export async function fetchComplaints(query?: string): Promise<ComplaintItem[]> {
  const url = query
    ? `/api/complaints/track?q=${encodeURIComponent(query.trim())}`
    : '/api/complaints/track';

  const response = await fetch(url);
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || 'Gagal memuat data pengaduan dari database PostgreSQL.');
  }

  return Array.isArray(data.items) ? (data.items as ComplaintItem[]) : [];
}

/**
 * Saves a general citizen complaint to the PostgreSQL database
 * and returns the newly created ComplaintItem.
 */
export async function saveComplaint(payload: CreateComplaintPayload): Promise<ComplaintItem> {
  const response = await fetch('/api/complaints', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = await response.json();

  if (!response.ok || !data.complaint) {
    throw new Error(data.error || 'Gagal menyimpan pengaduan warga ke database PostgreSQL.');
  }

  return data.complaint as ComplaintItem;
}

/**
 * Saves a subsidy (kerosene / social aid) complaint to the PostgreSQL database
 * and returns the newly created ComplaintItem.
 */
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
  });
}

/**
 * Updates the status, referral agency, and mediation notes of an existing complaint
 * in the PostgreSQL database (requires authenticated Officer / Lurah role).
 */
export async function updateComplaintStatus(
  complaintId: number,
  payload: UpdateComplaintStatusPayload,
  officerRole: string,
  officerToken?: string
): Promise<ComplaintItem> {
  const response = await fetch(`/api/complaints/${complaintId}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'x-officer-role': officerRole,
      ...(officerToken ? { 'x-officer-token': officerToken } : {}),
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json();

  if (!response.ok || !data.complaint) {
    throw new Error(data.error || 'Gagal memperbarui status pengaduan di database PostgreSQL.');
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
  securityToken: string;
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

  const data = await response.json();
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

  const data = await response.json();
  if (!response.ok || !data.account) {
    throw new Error(data.error || 'Username/NIP atau Kata Sandi tidak sesuai.');
  }

  return data.account as OfficerAccountResponse;
}

export async function seedDummyData(): Promise<ComplaintItem[]> {
  const response = await fetch('/api/testing/seed-dummy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Gagal memuat ulang data dummy testing.');
  }

  return Array.isArray(data.items) ? (data.items as ComplaintItem[]) : [];
}


