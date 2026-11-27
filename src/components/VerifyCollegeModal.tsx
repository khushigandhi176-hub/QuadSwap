import { useState } from 'react';
import { User } from 'firebase/auth';
import { doc, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { CheckCircle2, Mail, ShieldCheck, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  extractDomain,
  generateSixDigitCode,
  inferCollegeNameFromDomain,
  isAcademicEmail,
  normalizeEmail,
} from '../lib/collegeUtils';
import { EmailVerification, FIELD_LIMITS, StudentAccount, StudentProfile } from '../types';

interface VerifyCollegeModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  profile: StudentProfile | null;
  account: StudentAccount | null;
  pendingVerification: EmailVerification | null;
  onSignInWithGoogle: (selectAccount?: boolean) => Promise<void>;
}

export function VerifyCollegeModal({
  isOpen,
  onClose,
  user,
  profile,
  account,
  pendingVerification,
  onSignInWithGoogle,
}: VerifyCollegeModalProps) {
  const [collegeEmail, setCollegeEmail] = useState(
    pendingVerification?.targetEmail || account?.collegeEmail || ''
  );
  const [collegeName, setCollegeName] = useState(
    pendingVerification?.collegeName || profile?.collegeName || ''
  );
  const [department, setDepartment] = useState(profile?.department || '');
  const [graduationYear, setGraduationYear] = useState(profile?.graduationYear || '2027');
  const [enteredCode, setEnteredCode] = useState('');
  const [issuedCodePreview, setIssuedCodePreview] = useState<string | null>(
    pendingVerification?.status === 'pending' ? pendingVerification.code : null
  );
  const [step, setStep] = useState<'email' | 'code'>(
    pendingVerification?.status === 'pending' ? 'code' : 'email'
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleEmailChange = (val: string) => {
    setCollegeEmail(val);
    setError(null);
    const clean = normalizeEmail(val);
    if (isAcademicEmail(clean)) {
      const domain = extractDomain(clean);
      if (!collegeName.trim()) {
        setCollegeName(inferCollegeNameFromDomain(domain));
      }
    }
  };

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    setSuccessMsg(null);

    const cleanEmail = normalizeEmail(collegeEmail);
    if (!isAcademicEmail(cleanEmail)) {
      setError(
        'Please enter a valid institutional college email ending in .edu, .ac.in, .ac.uk, .edu.au, .college, or .university (personal Gmail/Outlook addresses are blocked).'
      );
      return;
    }

    const domain = extractDomain(cleanEmail);
    const resolvedCollegeName = (collegeName.trim() || inferCollegeNameFromDomain(domain)).slice(
      0,
      FIELD_LIMITS.collegeNameMax
    );
    if (resolvedCollegeName.length < 2) {
      setError('Please enter your college or university name.');
      return;
    }

    const code = generateSixDigitCode();
    setBusy(true);
    try {
      const ref = doc(db, 'emailVerifications', user.uid);
      if (pendingVerification) {
        await updateDoc(ref, {
          targetEmail: cleanEmail.slice(0, FIELD_LIMITS.emailMax),
          collegeDomain: domain.slice(0, FIELD_LIMITS.collegeDomainMax),
          collegeName: resolvedCollegeName,
          code,
          status: 'pending',
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          uid: user.uid,
          targetEmail: cleanEmail.slice(0, FIELD_LIMITS.emailMax),
          collegeDomain: domain.slice(0, FIELD_LIMITS.collegeDomainMax),
          collegeName: resolvedCollegeName,
          code,
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setIssuedCodePreview(code);
      setCollegeName(resolvedCollegeName);
      setStep('code');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `emailVerifications/${user.uid}`);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);

    const trimmedCode = enteredCode.trim();
    const expectedCode = pendingVerification?.code || issuedCodePreview;
    if (!/^[0-9]{6}$/.test(trimmedCode)) {
      setError('Enter the 6-digit verification code.');
      return;
    }
    if (!expectedCode || trimmedCode !== expectedCode) {
      setError('That verification code does not match. Please double-check and try again.');
      return;
    }

    const targetEmail = pendingVerification?.targetEmail || normalizeEmail(collegeEmail);
    const domain = pendingVerification?.collegeDomain || extractDomain(targetEmail);
    const resolvedCollegeName = (
      collegeName.trim() ||
      pendingVerification?.collegeName ||
      inferCollegeNameFromDomain(domain)
    ).slice(0, FIELD_LIMITS.collegeNameMax);

    setBusy(true);
    try {
      // Step 1: Mark emailVerifications/{uid} as verified so studentProfiles rule can validate it
      const verRef = doc(db, 'emailVerifications', user.uid);
      await setDoc(
        verRef,
        {
          status: 'verified',
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      // Step 2: Update studentProfiles/{uid} and studentAccounts/{uid} atomically
      const batch = writeBatch(db);
      const profileRef = doc(db, 'studentProfiles', user.uid);
      const accountRef = doc(db, 'studentAccounts', user.uid);

      if (profile) {
        batch.update(profileRef, {
          displayName: (profile.displayName || user.displayName || 'Student').slice(
            0,
            FIELD_LIMITS.displayNameMax
          ),
          collegeName: resolvedCollegeName,
          collegeDomain: domain.slice(0, FIELD_LIMITS.collegeDomainMax),
          collegeVerified: true,
          verificationMethod: 'email_code',
          department: department.trim().slice(0, FIELD_LIMITS.departmentMax),
          graduationYear: graduationYear.trim().slice(0, FIELD_LIMITS.graduationYearMax),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(profileRef, {
          uid: user.uid,
          displayName: (user.displayName || 'Student').slice(0, FIELD_LIMITS.displayNameMax),
          collegeName: resolvedCollegeName,
          collegeDomain: domain.slice(0, FIELD_LIMITS.collegeDomainMax),
          collegeVerified: true,
          verificationMethod: 'email_code',
          department: department.trim().slice(0, FIELD_LIMITS.departmentMax),
          graduationYear: graduationYear.trim().slice(0, FIELD_LIMITS.graduationYearMax),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (account) {
        batch.update(accountRef, {
          collegeEmail: targetEmail.slice(0, FIELD_LIMITS.emailMax),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(accountRef, {
          uid: user.uid,
          authEmail: (user.email || targetEmail).slice(0, FIELD_LIMITS.emailMax),
          collegeEmail: targetEmail.slice(0, FIELD_LIMITS.emailMax),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      setSuccessMsg(`Verified student status for ${resolvedCollegeName}.`);
      setTimeout(() => {
        onClose();
      }, 900);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `studentProfiles/${user.uid}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="verify-college-title"
    >
      <div className="bg-white border border-zinc-200 rounded-xl max-w-lg w-full p-6 sm:p-8 shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <p className="text-xs font-medium text-[#1D4ED8] mb-1">Student Verification</p>
            <h2 id="verify-college-title" className="text-2xl font-semibold text-zinc-900">
              Verify your college email
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close verification dialog"
            className="p-2 text-zinc-500 hover:text-zinc-900 rounded-lg border border-zinc-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!user ? (
          <div className="space-y-4">
            <p className="text-sm text-zinc-600 leading-relaxed">
              Sign in with Google first. If your college uses Google Workspace (.edu or .ac), you
              will be verified automatically. Otherwise you can verify your official college email
              address right after signing in.
            </p>
            <button
              type="button"
              onClick={() => onSignInWithGoogle(false)}
              className="w-full py-2.5 px-4 bg-[#1D4ED8] text-white text-sm font-medium rounded-lg hover:bg-[#1E40AF] transition-colors cursor-pointer"
            >
              Continue with Google
            </button>
          </div>
        ) : profile?.collegeVerified ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 p-4 rounded-lg bg-emerald-50 border border-emerald-200">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-emerald-950">
                  Verified Student · {profile.collegeName}
                </p>
                <p className="text-xs text-emerald-800 mt-1 font-mono">
                  {account?.collegeEmail || user.email}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 px-4 bg-zinc-900 text-white text-sm font-medium rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Option 1: Direct College Google Account */}
            <div className="p-4 rounded-lg bg-zinc-50 border border-zinc-200">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-zinc-900 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#1D4ED8]" />
                    Uses Google Workspace at college?
                  </p>
                  <p className="text-xs text-zinc-600 mt-1">
                    Signed in as <span className="font-mono">{user.email}</span>. Switch to your
                    college Google account for instant OAuth verification.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onSignInWithGoogle(true)}
                  className="px-3 py-1.5 text-xs font-medium text-zinc-900 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Switch Account
                </button>
              </div>
            </div>

            <div className="relative flex items-center justify-center">
              <div className="border-t border-zinc-200 w-full" />
              <span className="px-3 text-xs text-zinc-500 bg-white whitespace-nowrap">
                Or verify any .edu / .ac college email
              </span>
              <div className="border-t border-zinc-200 w-full" />
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 leading-relaxed">
                {error}
              </div>
            )}

            {successMsg && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                {successMsg}
              </div>
            )}

            {step === 'email' ? (
              <form onSubmit={handleSendCode} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                    Official College Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={collegeEmail}
                    onChange={(e) => handleEmailChange(e.target.value)}
                    placeholder="e.g. alex@stanford.edu or priya@iitb.ac.in"
                    className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8] focus:border-transparent"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                      College / University Name
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={FIELD_LIMITS.collegeNameMax}
                      value={collegeName}
                      onChange={(e) => setCollegeName(e.target.value)}
                      placeholder="Stanford University"
                      className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                      Department & Grad Year
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        maxLength={FIELD_LIMITS.departmentMax}
                        value={department}
                        onChange={(e) => setDepartment(e.target.value)}
                        placeholder="ECE / Chem"
                        className="w-full px-3 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                      />
                      <input
                        type="text"
                        maxLength={FIELD_LIMITS.graduationYearMax}
                        value={graduationYear}
                        onChange={(e) => setGraduationYear(e.target.value)}
                        placeholder="2027"
                        className="w-20 px-2.5 py-2.5 text-sm font-mono border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 px-4 bg-[#1D4ED8] text-white text-sm font-medium rounded-lg hover:bg-[#1E40AF] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {busy ? 'Issuing Verification Code...' : 'Send 6-Digit Verification Code'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyCode} className="space-y-4">
                <div className="p-4 rounded-lg bg-blue-50 border border-blue-200 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-blue-950">
                    <Mail className="w-4 h-4 text-[#1D4ED8]" />
                    <span>
                      Verification code issued for{' '}
                      <span className="font-mono">
                        {pendingVerification?.targetEmail || collegeEmail}
                      </span>
                    </span>
                  </div>
                  {issuedCodePreview && (
                    <p className="text-xs text-blue-900 leading-relaxed">
                      Preview verification code:{' '}
                      <span className="font-mono font-semibold text-sm tracking-widest px-2 py-0.5 bg-white rounded border border-blue-200">
                        {issuedCodePreview}
                      </span>
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                    Enter 6-Digit Code
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={enteredCode}
                    onChange={(e) => setEnteredCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="123456"
                    className="w-full px-3.5 py-2.5 text-base font-mono tracking-widest border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                  />
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setStep('email');
                      setError(null);
                    }}
                    className="px-4 py-2.5 text-sm font-medium text-zinc-700 bg-zinc-100 rounded-lg hover:bg-zinc-200 transition-colors cursor-pointer"
                  >
                    Change Email
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="flex-1 py-2.5 px-4 bg-[#1D4ED8] text-white text-sm font-medium rounded-lg hover:bg-[#1E40AF] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {busy ? 'Verifying...' : 'Confirm & Unlock Campus Access'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
