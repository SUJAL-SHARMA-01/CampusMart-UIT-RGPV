import { CheckCircle2, KeyRound, ShieldAlert, ShieldCheck } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { apiRequest } from '../lib/api.ts';
import type { AppRoute, User } from '../types.ts';

interface AuthViewProps {
  initialMode?: 'login' | 'register' | 'reset' | 'admin_bootstrap';
  currentUser: User | null;
  token: string | null;
  onAuthSuccess: (token: string, user: User) => void;
  onUserUpdated: (user: User) => void;
  onNavigate: (route: AppRoute) => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

export function AuthView({
  initialMode = 'login',
  currentUser,
  token,
  onAuthSuccess,
  onUserUpdated,
  onNavigate,
  onToast,
}: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'register' | 'reset' | 'admin_bootstrap'>(initialMode);
  const [hasSuperAdmin, setHasSuperAdmin] = useState(true);
  const [requiresSetupKey, setRequiresSetupKey] = useState(false);

  // Login state
  const [loginEnrollment, setLoginEnrollment] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Multi-step Registration state
  const [regStep, setRegStep] = useState<1 | 2 | 3>(1);
  const [enrollmentNumber, setEnrollmentNumber] = useState('');
  const [verifiedRegistryMeta, setVerifiedRegistryMeta] = useState<{
    enrollmentNumber: string;
    branch: string;
    admissionYear: number;
    maskedName: string;
  } | null>(null);
  const [fullName, setFullName] = useState('');
  const [collegeEmail, setCollegeEmail] = useState('');
  const [personalEmail, setPersonalEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [branch, setBranch] = useState('Information Technology');
  const [admissionYear, setAdmissionYear] = useState('2024');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // OTP Verification state
  const [otpCode, setOtpCode] = useState('');
  const [otpDeliveryMode, setOtpDeliveryMode] = useState<'smtp' | 'unconfigured'>('unconfigured');

  // Password reset state
  const [resetEnrollment, setResetEnrollment] = useState('');
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetNewPass, setResetNewPass] = useState('');
  const [resetConfirmPass, setResetConfirmPass] = useState('');
  const [resetStep, setResetStep] = useState<1 | 2>(1);

  // First-run Super Admin claim state
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPhone, setAdminPhone] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfirmPassword, setAdminConfirmPassword] = useState('');
  const [adminSetupKey, setAdminSetupKey] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    apiRequest<{ hasSuperAdmin: boolean; requiresSetupKey: boolean }>('/api/auth/bootstrap-status')
      .then((res) => {
        setHasSuperAdmin(res.hasSuperAdmin);
        setRequiresSetupKey(res.requiresSetupKey);
      })
      .catch(() => {});
  }, []);

  // If already logged in and pending verification, show Step 3 verification screen
  useEffect(() => {
    if (currentUser && currentUser.verificationStatus !== 'verified' && mode === 'register') {
      setRegStep(3);
    }
  }, [currentUser, mode]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      setBusy(true);
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: { enrollmentNumber: loginEnrollment.trim(), password: loginPassword },
      });
      onAuthSuccess(res.token, res.user);
      onToast(`Welcome back, ${res.user.fullName}`, 'success');
      if (res.user.role === 'admin' || res.user.role === 'super_admin') {
        onNavigate({ name: 'admin' });
      } else {
        onNavigate({ name: 'dashboard' });
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Sign in failed');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckEnrollment = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      setBusy(true);
      const res = await apiRequest<{
        eligible: boolean;
        enrollmentNumber: string;
        branch: string;
        admissionYear: number;
        maskedName: string;
      }>('/api/auth/check-enrollment', {
        method: 'POST',
        body: { enrollmentNumber: enrollmentNumber.trim() },
      });
      setVerifiedRegistryMeta(res);
      setBranch(res.branch);
      setAdmissionYear(String(res.admissionYear));
      setRegStep(2);
    } catch (err: any) {
      setErrorMsg(err.message || 'Enrollment verification failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    try {
      setBusy(true);
      const res = await apiRequest<{
        token: string;
        user: User;
        otpDeliveryMode: 'smtp' | 'unconfigured';
      }>('/api/auth/register', {
        method: 'POST',
        body: {
          enrollmentNumber: verifiedRegistryMeta?.enrollmentNumber || enrollmentNumber.trim(),
          fullName,
          collegeEmail,
          personalEmail,
          phone,
          branch,
          admissionYear: Number(admissionYear),
          password,
          confirmPassword,
        },
      });
      onAuthSuccess(res.token, res.user);
      setOtpDeliveryMode(res.otpDeliveryMode);
      setRegStep(3);
      onToast('Registration details saved. Complete verification to activate listing.', 'success');
    } catch (err: any) {
      setErrorMsg(err.message || 'Registration failed');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      setBusy(true);
      const res = await apiRequest<{ user: User }>('/api/auth/verify-otp', {
        method: 'POST',
        token,
        body: { otp: otpCode.trim() },
      });
      onUserUpdated(res.user);
      onToast('Student account verified and activated!', 'success');
      onNavigate({ name: 'dashboard' });
    } catch (err: any) {
      setErrorMsg(err.message || 'Invalid verification code');
    } finally {
      setBusy(false);
    }
  };

  const handleRequestAdminVerification = async () => {
    setErrorMsg(null);
    try {
      setBusy(true);
      const res = await apiRequest<{ user: User; message: string }>('/api/auth/request-admin-verification', {
        method: 'POST',
        token,
      });
      onUserUpdated(res.user);
      onToast(res.message, 'success');
      onNavigate({ name: 'dashboard' });
    } catch (err: any) {
      setErrorMsg(err.message || 'Unable to submit verification request');
    } finally {
      setBusy(false);
    }
  };

  const handleForgotRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      setBusy(true);
      const res = await apiRequest<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: { enrollmentNumber: resetEnrollment.trim(), email: resetEmail.trim() },
      });
      onToast(res.message, 'success');
      setResetStep(2);
    } catch (err: any) {
      setErrorMsg(err.message || 'Reset request failed');
    } finally {
      setBusy(false);
    }
  };

  const handleResetComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      setBusy(true);
      const res = await apiRequest<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: {
          enrollmentNumber: resetEnrollment.trim(),
          resetCode: resetCode.trim(),
          newPassword: resetNewPass,
          confirmPassword: resetConfirmPass,
        },
      });
      onToast(res.message, 'success');
      setMode('login');
      setResetStep(1);
    } catch (err: any) {
      setErrorMsg(err.message || 'Password reset failed');
    } finally {
      setBusy(false);
    }
  };

  const handleAdminBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      setBusy(true);
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/admin/bootstrap', {
        method: 'POST',
        body: {
          fullName: adminName,
          email: adminEmail,
          phone: adminPhone,
          password: adminPassword,
          confirmPassword: adminConfirmPassword,
          setupKey: adminSetupKey || undefined,
        },
      });
      onAuthSuccess(res.token, res.user);
      setHasSuperAdmin(true);
      onToast('Super Administrator account claimed and activated!', 'success');
      onNavigate({ name: 'admin' });
    } catch (err: any) {
      setErrorMsg(err.message || 'Super Admin setup failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto px-4 sm:px-6 py-10 pb-20">
      {/* First-Run Admin Bootstrap Notice Banner */}
      {!hasSuperAdmin && mode !== 'admin_bootstrap' && (
        <div className="mb-6 p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-xl flex items-center justify-between gap-4">
          <div className="text-xs text-emerald-900 dark:text-emerald-200">
            <p className="font-semibold">Initial Super Admin Setup Available</p>
            <p>Claim the first administrator account for this UIT CampusMart instance.</p>
          </div>
          <button
            type="button"
            onClick={() => setMode('admin_bootstrap')}
            className="px-3 py-1.5 bg-emerald-700 text-white text-xs font-medium rounded-lg whitespace-nowrap shrink-0"
          >
            Claim Admin
          </button>
        </div>
      )}

      <div className="bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl p-6 sm:p-8">
        {/* Mode Switcher Tabs */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#0A1220] rounded-lg mb-6">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setErrorMsg(null);
            }}
            className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors ${
              mode === 'login' ? 'bg-white dark:bg-[#111C2F] text-[#0F1E36] dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setErrorMsg(null);
            }}
            className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors ${
              mode === 'register' ? 'bg-white dark:bg-[#111C2F] text-[#0F1E36] dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Student Register
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('reset');
              setErrorMsg(null);
            }}
            className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors ${
              mode === 'reset' ? 'bg-white dark:bg-[#111C2F] text-[#0F1E36] dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Reset Password
          </button>
        </div>

        {errorMsg && (
          <div className="mb-5 p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-lg text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* LOGIN */}
        {mode === 'login' && (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <h1 className="font-display text-xl font-bold text-[#0F1E36] dark:text-white">
                Student & Admin Sign In
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Sign in with your official RGPV enrollment number (e.g. 0101IT241068) or admin ID.
              </p>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Enrollment Number</label>
              <input
                type="text"
                required
                value={loginEnrollment}
                onChange={(e) => setLoginEnrollment(e.target.value)}
                placeholder="0101IT241068"
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm font-mono uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Password</label>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50"
            >
              {busy ? 'Signing In...' : 'Sign In'}
            </button>
          </form>
        )}

        {/* ENROLLMENT-BASED REGISTRATION */}
        {mode === 'register' && (
          <div>
            <div className="mb-5">
              <h1 className="font-display text-xl font-bold text-[#0F1E36] dark:text-white">
                UIT RGPV Student Registration
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Step {regStep} of 3 — {regStep === 1 ? 'Verify Enrollment Registry' : regStep === 2 ? 'Student Details & Password' : 'Account Verification'}
              </p>
            </div>

            {regStep === 1 && (
              <form onSubmit={handleCheckEnrollment} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium mb-1">
                    Official RGPV Enrollment Number
                  </label>
                  <input
                    type="text"
                    required
                    value={enrollmentNumber}
                    onChange={(e) => setEnrollmentNumber(e.target.value)}
                    placeholder="e.g. 0101IT241068"
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm font-mono uppercase"
                  />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                    Checked against the administrator-approved UIT RGPV student registry. Leading zeros are preserved.
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 bg-[#0F1E36] dark:bg-emerald-600 text-white text-sm font-medium rounded-lg disabled:opacity-50"
                >
                  {busy ? 'Checking Registry...' : 'Verify Enrollment Number'}
                </button>
              </form>
            )}

            {regStep === 2 && verifiedRegistryMeta && (
              <form onSubmit={handleRegister} className="space-y-4">
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 rounded-lg text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    Active UIT RGPV Record Found: <strong className="font-mono">{verifiedRegistryMeta.enrollmentNumber}</strong> ({verifiedRegistryMeta.maskedName})
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium mb-1">Full Name</label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Enter your full name"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">College Email (Optional)</label>
                    <input
                      type="email"
                      value={collegeEmail}
                      onChange={(e) => setCollegeEmail(e.target.value)}
                      placeholder="name@rgpv.ac.in"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Personal Email</label>
                    <input
                      type="email"
                      required
                      value={personalEmail}
                      onChange={(e) => setPersonalEmail(e.target.value)}
                      placeholder="student@gmail.com"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Phone Number (10 digits)</label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="9876543210"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Admission Year</label>
                    <input
                      type="number"
                      readOnly
                      value={admissionYear}
                      className="w-full px-3 py-2 bg-slate-100 dark:bg-[#0E1728] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm font-mono text-slate-600 dark:text-slate-300"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium mb-1">Branch (Official Registry)</label>
                    <input
                      type="text"
                      readOnly
                      value={branch}
                      className="w-full px-3 py-2 bg-slate-100 dark:bg-[#0E1728] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm text-slate-600 dark:text-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Password (min 8 chars)</label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Confirm Password</label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm"
                    />
                  </div>
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setRegStep(1)}
                    className="px-4 py-2.5 border border-slate-200 dark:border-[#1E2D45] text-sm rounded-lg"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="flex-1 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium rounded-lg disabled:opacity-50"
                  >
                    {busy ? 'Creating Account...' : 'Create Student Account'}
                  </button>
                </div>
              </form>
            )}

            {regStep === 3 && (
              <div className="space-y-5">
                {otpDeliveryMode === 'smtp' ? (
                  <form onSubmit={handleVerifyOtp} className="space-y-4">
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      A 6-digit verification code has been sent to your registered email address.
                    </p>
                    <div>
                      <label className="block text-xs font-medium mb-1">6-Digit Email OTP</label>
                      <input
                        type="text"
                        required
                        maxLength={6}
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        placeholder="123456"
                        className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-base font-mono tracking-widest text-center"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full py-2.5 bg-emerald-700 text-white text-sm font-medium rounded-lg"
                    >
                      Verify & Activate Account
                    </button>
                  </form>
                ) : (
                  <div className="p-4 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-lg text-xs text-amber-900 dark:text-amber-200 space-y-2">
                    <p className="font-semibold">SMTP Email Delivery Not Configured in Preview</p>
                    <p>
                      If you do not have institutional email delivery configured, submit a Manual Administrator Verification request below so a CampusMart Admin can approve your enrollment record.
                    </p>
                  </div>
                )}

                <div className="pt-3 border-t border-slate-100 dark:border-[#1E2D45] flex flex-col gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleRequestAdminVerification}
                    className="w-full py-2.5 bg-[#0F1E36] dark:bg-emerald-600 text-white text-sm font-medium rounded-lg"
                  >
                    Request Manual Administrator Verification
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate({ name: 'dashboard' })}
                    className="w-full py-2 text-xs text-slate-600 dark:text-slate-300"
                  >
                    Continue to Student Dashboard
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* PASSWORD RESET */}
        {mode === 'reset' && (
          <div className="space-y-4">
            <div>
              <h1 className="font-display text-xl font-bold text-[#0F1E36] dark:text-white">
                Reset Account Password
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Verify your enrollment number and registered email to receive a reset code.
              </p>
            </div>
            {resetStep === 1 ? (
              <form onSubmit={handleForgotRequest} className="space-y-3.5">
                <input
                  type="text"
                  required
                  value={resetEnrollment}
                  onChange={(e) => setResetEnrollment(e.target.value)}
                  placeholder="Enrollment Number (e.g. 0101IT241068)"
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm font-mono uppercase"
                />
                <input
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="Registered Personal or College Email"
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 bg-[#0F1E36] dark:bg-emerald-600 text-white text-sm font-medium rounded-lg"
                >
                  Send Reset Code
                </button>
              </form>
            ) : (
              <form onSubmit={handleResetComplete} className="space-y-3.5">
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value)}
                  placeholder="6-Digit Reset Code"
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm font-mono"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={resetNewPass}
                  onChange={(e) => setResetNewPass(e.target.value)}
                  placeholder="New Password (min 8 chars)"
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={resetConfirmPass}
                  onChange={(e) => setResetConfirmPass(e.target.value)}
                  placeholder="Confirm New Password"
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 bg-emerald-700 text-white text-sm font-medium rounded-lg"
                >
                  Update Password
                </button>
              </form>
            )}
          </div>
        )}

        {/* FIRST-RUN SUPER ADMIN CLAIM */}
        {mode === 'admin_bootstrap' && (
          <form onSubmit={handleAdminBootstrap} className="space-y-4">
            <div className="flex items-start gap-2.5">
              <KeyRound className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <h1 className="font-display text-xl font-bold text-[#0F1E36] dark:text-white">
                  First-Run Super Admin Setup
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  This one-time setup creates the Super Administrator account (ID: UIT-ADMIN-001) and permanently locks once claimed.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={adminName}
                onChange={(e) => setAdminName(e.target.value)}
                placeholder="Administrator Full Name"
                className="sm:col-span-2 px-3 py-2 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm"
              />
              <input
                type="email"
                required
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                placeholder="Admin Email"
                className="px-3 py-2 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm"
              />
              <input
                type="tel"
                required
                value={adminPhone}
                onChange={(e) => setAdminPhone(e.target.value)}
                placeholder="10-Digit Mobile"
                className="px-3 py-2 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm font-mono"
              />
              <input
                type="password"
                required
                minLength={10}
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                placeholder="Strong Password (min 10 chars)"
                className="px-3 py-2 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm"
              />
              <input
                type="password"
                required
                minLength={10}
                value={adminConfirmPassword}
                onChange={(e) => setAdminConfirmPassword(e.target.value)}
                placeholder="Confirm Password"
                className="px-3 py-2 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm"
              />
              {requiresSetupKey && (
                <input
                  type="password"
                  required
                  value={adminSetupKey}
                  onChange={(e) => setAdminSetupKey(e.target.value)}
                  placeholder="SUPER_ADMIN_SETUP_KEY"
                  className="sm:col-span-2 px-3 py-2 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm font-mono"
                />
              )}
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium rounded-lg"
            >
              {busy ? 'Creating Super Admin...' : 'Claim Super Administrator Account'}
            </button>
          </form>
        )}
      </div>

      {!hasSuperAdmin && mode !== 'admin_bootstrap' && (
        <p className="mt-4 text-center text-xs text-slate-500">
          Setting up a fresh deployment?{' '}
          <button
            type="button"
            onClick={() => setMode('admin_bootstrap')}
            className="text-emerald-700 dark:text-emerald-400 underline"
          >
            Initialize Super Admin
          </button>
        </p>
      )}
    </div>
  );
}
