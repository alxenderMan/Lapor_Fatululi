import React, { useState } from 'react';
import { Home, LogIn, UserCheck } from 'lucide-react';
import { ActiveOfficerSession, DEMO_ACCOUNT_HINTS } from '../constants/kelurahanData.ts';
import {
  loginOfficerAccount,
  registerOfficerAccount,
} from '../services/complaintService.ts';

interface LoginScreenProps {
  loginError: string | null;
  onClearError: () => void;
  onSetError: (msg: string | null) => void;
  onNavigateHome: () => void;
  onLoginSuccess: (session: ActiveOfficerSession) => void;
  onGoogleLogin: () => Promise<void>;
  onShowToast: (msg: string) => void;
}

const DEMO_MODE_ENABLED = import.meta.env.VITE_DEMO_MODE === 'true';

const LoginScreen: React.FC<LoginScreenProps> = ({
  loginError,
  onClearError,
  onSetError,
  onNavigateHome,
  onLoginSuccess,
  onGoogleLogin,
  onShowToast,
}) => {
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [loginNipInput, setLoginNipInput] = useState('');
  const [loginPinInput, setLoginPinInput] = useState('');
  const [submittingAuth, setSubmittingAuth] = useState(false);

  const [regName, setRegName] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regNip, setRegNip] = useState('');
  const [regRole, setRegRole] = useState<'lurah' | 'kasi_trantib' | 'staf_admin' | 'ketua_rt'>(
    'staf_admin'
  );
  const [regRtScope, setRegRtScope] = useState('012');
  const [regPassword, setRegPassword] = useState('');
  const [regOfficeCode, setRegOfficeCode] = useState('');

  const handleOfficerLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    onClearError();

    const inputUser = loginNipInput.trim();
    const inputPass = loginPinInput.trim();

    if (!inputUser || !inputPass) {
      onSetError('Mohon masukkan Username / NIP Aparat dan Kata Sandi.');
      return;
    }

    setSubmittingAuth(true);
    try {
      const dbAccount = await loginOfficerAccount(inputUser, inputPass);
      const session: ActiveOfficerSession = {
        id: dbAccount.id,
        username: dbAccount.username,
        token: dbAccount.token,
        name: dbAccount.name,
        jabatan: dbAccount.jabatan,
        role: dbAccount.role,
        nipOrCode: dbAccount.nipOrCode,
        rtScope: dbAccount.rtScope,
      };
      setLoginPinInput('');
      onLoginSuccess(session);
      onShowToast(`Selamat datang, ${session.name} (${session.jabatan}).`);
    } catch (err: any) {
      onSetError(
        err.message ||
          'Akses Ditolak: Username/NIP atau Kata Sandi Aparat tidak sesuai.'
      );
    } finally {
      setSubmittingAuth(false);
    }
  };

  const handleOfficerRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    onClearError();

    if (!regName.trim() || !regUsername.trim() || !regPassword.trim() || !regOfficeCode.trim()) {
      onSetError('Mohon lengkapi Nama Lengkap, Username, Kata Sandi, dan Kode Otorisasi Kantor.');
      return;
    }

    if (regPassword.trim().length < 6) {
      onSetError('Kata Sandi minimal 6 karakter.');
      return;
    }

    setSubmittingAuth(true);
    try {
      const jabatanMap: Record<string, string> = {
        lurah: 'Lurah Fatululi',
        kasi_trantib: 'Kasi Trantib Fatululi',
        staf_admin: 'Staf Administrasi Kelurahan',
        ketua_rt: `Ketua RT ${regRtScope.padStart(3, '0')} Fatululi`,
      };

      const created = await registerOfficerAccount({
        username: regUsername.trim(),
        nipOrCode: regNip.trim() || regUsername.trim().toUpperCase(),
        password: regPassword.trim(),
        name: regName.trim(),
        jabatan: jabatanMap[regRole] || 'Staf Administrasi Kelurahan',
        role: regRole,
        rtScope: regRole === 'ketua_rt' ? regRtScope.padStart(3, '0') : undefined,
        officeRegistrationCode: regOfficeCode.trim(),
      });

      const session: ActiveOfficerSession = {
        id: created.id,
        username: created.username,
        token: created.token,
        name: created.name,
        jabatan: created.jabatan,
        role: created.role,
        nipOrCode: created.nipOrCode,
        rtScope: created.rtScope,
      };

      setRegPassword('');
      setRegOfficeCode('');
      onLoginSuccess(session);
      onShowToast(`Akun berhasil dibuat! Selamat datang, ${session.name}.`);
    } catch (err: any) {
      onSetError(err.message || 'Gagal mendaftarkan akun baru.');
    } finally {
      setSubmittingAuth(false);
    }
  };

  return (
    <main className="flex-1 bg-[#EEEEEE] flex items-center justify-center px-6 py-12">
      <div className="max-w-xl w-full bg-white border border-neutral-300 border-t-4 border-t-[#E11D2E] p-7 sm:p-9 shadow-md">
        <div className="flex items-center gap-3 mb-5">
          <button
            type="button"
            onClick={onNavigateHome}
            title="Kembali ke Beranda"
            className="w-11 h-11 bg-[#0B0B0C] text-white hover:bg-[#E11D2E] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <Home className="w-5 h-5" />
          </button>
          <div>
            <span className="text-[11px] font-bold text-[#E11D2E] tracking-wide">
              Portal Internal Kelurahan Fatululi
            </span>
            <h1 className="text-lg font-extrabold text-neutral-950">
              Masuk Portal Aparatur &amp; Lurah Fatululi
            </h1>
            <p className="text-xs text-neutral-500">
              Verifikasi aduan warga, pembaruan status tindak lanjut, dan penerbitan surat pengantar
              resmi
            </p>
          </div>
        </div>

        <div className="mb-5 bg-[#EEEEEE] p-1 grid grid-cols-2 gap-1 border border-neutral-300">
          <button
            type="button"
            onClick={() => {
              setAuthTab('login');
              onClearError();
            }}
            className={`py-2.5 px-3 text-xs font-extrabold transition-all cursor-pointer ${
              authTab === 'login'
                ? 'bg-[#E11D2E] text-white'
                : 'bg-white text-neutral-700 hover:text-neutral-950'
            }`}
          >
            Masuk Akun
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthTab('register');
              onClearError();
            }}
            className={`py-2.5 px-3 text-xs font-extrabold transition-all cursor-pointer ${
              authTab === 'register'
                ? 'bg-[#E11D2E] text-white'
                : 'bg-white text-neutral-700 hover:text-neutral-950'
            }`}
          >
            Buat Akun Baru
          </button>
        </div>

        {loginError && (
          <div className="mb-5 p-3.5 bg-red-50 border border-red-300 text-xs font-medium text-red-900">
            {loginError}
          </div>
        )}

        {authTab === 'login' ? (
          <>
            {DEMO_MODE_ENABLED && (
              <div className="mb-5 p-4 bg-[#F9F9F9] border border-neutral-200">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                  <span className="text-xs font-extrabold text-neutral-950">
                    Bantuan Akun Demo (Mode Demo Aktif)
                  </span>
                  <span className="text-[11px] text-neutral-500">
                    Klik jabatan untuk mengisi username, lalu masukkan kata sandi
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {DEMO_ACCOUNT_HINTS.map((acc) => (
                    <button
                      key={acc.username}
                      type="button"
                      onClick={() => {
                        setLoginNipInput(acc.username);
                        onClearError();
                      }}
                      className="p-2.5 bg-white hover:bg-neutral-100 border border-neutral-300 text-left cursor-pointer"
                    >
                      <div className="text-xs font-extrabold text-neutral-950">{acc.jabatan}</div>
                      <div className="text-[11px] text-neutral-600">{acc.roleLabel}</div>
                      <div className="mt-1 text-[11px] font-mono text-[#E11D2E] font-bold">
                        ID: {acc.username}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <form onSubmit={handleOfficerLoginSubmit} noValidate className="space-y-4">
              <div>
                <label className="block text-xs font-extrabold text-neutral-900 mb-1.5">
                  Username / NIP Akun Dinas *
                </label>
                <input
                  type="text"
                  value={loginNipInput}
                  onChange={(e) => setLoginNipInput(e.target.value)}
                  placeholder="Masukkan username atau NIP akun dinas..."
                  autoComplete="username"
                  className="w-full bg-[#F7F7F7] border border-neutral-300 px-4 py-3 text-xs font-mono font-bold text-neutral-900 focus:outline-none focus:border-[#E11D2E] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-neutral-900 mb-1.5">
                  Kata Sandi / Password Aparat *
                </label>
                <input
                  type="password"
                  value={loginPinInput}
                  onChange={(e) => setLoginPinInput(e.target.value)}
                  placeholder="Masukkan kata sandi akun dinas..."
                  autoComplete="current-password"
                  className="w-full bg-[#F7F7F7] border border-neutral-300 px-4 py-3 text-xs font-mono text-neutral-900 focus:outline-none focus:border-[#E11D2E] focus:bg-white"
                />
              </div>

              <button
                type="submit"
                disabled={submittingAuth}
                className="w-full py-3.5 bg-[#E11D2E] hover:bg-red-700 disabled:opacity-60 text-white font-extrabold text-xs sm:text-sm transition-colors cursor-pointer flex items-center justify-center gap-2"
              >
                <UserCheck className="w-4 h-4" />
                <span>{submittingAuth ? 'Memverifikasi...' : 'Masuk ke Dashboard Admin'}</span>
              </button>
            </form>
          </>
        ) : (
          <form onSubmit={handleOfficerRegisterSubmit} noValidate className="space-y-3.5">
            <div className="p-3.5 bg-[#F7F7F7] border border-neutral-300 text-[11px] text-neutral-700 leading-relaxed">
              Pendaftaran akun aparatur memerlukan <strong>Kode Otorisasi Kantor Kelurahan</strong>{' '}
              resmi yang diberikan oleh Lurah / Admin Utama Kelurahan Fatululi.
            </div>

            <div>
              <label className="block text-xs font-extrabold text-neutral-900 mb-1">
                Nama Lengkap &amp; Gelar Petugas *
              </label>
              <input
                type="text"
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                placeholder="Nama lengkap petugas"
                className="w-full bg-[#F7F7F7] border border-neutral-300 px-3.5 py-2.5 text-xs text-neutral-900 focus:outline-none focus:border-[#E11D2E] focus:bg-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-extrabold text-neutral-900 mb-1">
                  Username Login *
                </label>
                <input
                  type="text"
                  value={regUsername}
                  onChange={(e) => setRegUsername(e.target.value.replace(/\s+/g, ''))}
                  placeholder="Contoh: lukas_ftl"
                  className="w-full bg-[#F7F7F7] border border-neutral-300 px-3.5 py-2.5 text-xs font-mono font-bold text-neutral-900 focus:outline-none focus:border-[#E11D2E] focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-extrabold text-neutral-900 mb-1">
                  NIP / Kode RT (Opsional)
                </label>
                <input
                  type="text"
                  value={regNip}
                  onChange={(e) => setRegNip(e.target.value)}
                  placeholder="NIP atau Kode RT"
                  className="w-full bg-[#F7F7F7] border border-neutral-300 px-3.5 py-2.5 text-xs font-mono text-neutral-900 focus:outline-none focus:border-[#E11D2E] focus:bg-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-extrabold text-neutral-900 mb-1">
                  Jabatan / Peran *
                </label>
                <select
                  value={regRole}
                  onChange={(e) =>
                    setRegRole(
                      e.target.value as 'lurah' | 'kasi_trantib' | 'staf_admin' | 'ketua_rt'
                    )
                  }
                  className="w-full bg-[#F7F7F7] border border-neutral-300 px-3.5 py-2.5 text-xs font-bold text-neutral-900 focus:outline-none focus:border-[#E11D2E] focus:bg-white"
                >
                  <option value="staf_admin">Staf Administrasi</option>
                  <option value="kasi_trantib">Kasi Trantib &amp; Pelayanan</option>
                  <option value="lurah">Lurah Fatululi</option>
                  <option value="ketua_rt">Ketua RT / RW</option>
                </select>
              </div>
              {regRole === 'ketua_rt' && (
                <div>
                  <label className="block text-xs font-extrabold text-neutral-900 mb-1">
                    Nomor Wilayah RT *
                  </label>
                  <input
                    type="text"
                    maxLength={3}
                    value={regRtScope}
                    onChange={(e) => setRegRtScope(e.target.value.replace(/\D/g, ''))}
                    placeholder="012"
                    className="w-full bg-[#F7F7F7] border border-neutral-300 px-3.5 py-2.5 text-xs font-mono font-bold text-neutral-900 focus:outline-none focus:border-[#E11D2E] focus:bg-white"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-extrabold text-neutral-900 mb-1">
                  Buat Kata Sandi Baru *
                </label>
                <input
                  type="password"
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="w-full bg-[#F7F7F7] border border-neutral-300 px-3.5 py-2.5 text-xs font-mono text-neutral-900 focus:outline-none focus:border-[#E11D2E] focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-extrabold text-neutral-900 mb-1">
                  Kode Otorisasi Kantor *
                </label>
                <input
                  type="password"
                  value={regOfficeCode}
                  onChange={(e) => setRegOfficeCode(e.target.value)}
                  placeholder="Masukkan kode otorisasi kantor"
                  className="w-full bg-[#F7F7F7] border border-neutral-300 px-3.5 py-2.5 text-xs font-mono font-bold text-neutral-900 focus:outline-none focus:border-[#E11D2E] focus:bg-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submittingAuth}
              className="w-full py-3.5 bg-[#0B0B0C] hover:bg-[#262629] disabled:opacity-60 text-white font-extrabold text-xs sm:text-sm transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              <UserCheck className="w-4 h-4 text-[#E11D2E]" />
              <span>
                {submittingAuth
                  ? 'Menyimpan Akun ke Database...'
                  : 'Daftarkan Akun & Masuk Dashboard'}
              </span>
            </button>
          </form>
        )}

        <div className="my-5 flex items-center gap-3 text-[11px] text-neutral-500">
          <div className="h-px flex-1 bg-neutral-200" />
          <span>Atau masuk melalui</span>
          <div className="h-px flex-1 bg-neutral-200" />
        </div>

        <button
          type="button"
          onClick={onGoogleLogin}
          className="w-full py-3 bg-[#EEEEEE] hover:bg-neutral-300 text-neutral-900 font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <LogIn className="w-4 h-4 text-[#E11D2E]" />
          <span>Login dengan Akun Google Resmi</span>
        </button>
      </div>
    </main>
  );
};

export default LoginScreen;
