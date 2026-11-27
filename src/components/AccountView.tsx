import { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { LogOut, ShieldAlert, ShieldCheck } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { FIELD_LIMITS, StudentAccount, StudentProfile } from '../types';

interface AccountViewProps {
  user: User | null;
  profile: StudentProfile | null;
  account: StudentAccount | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenVerify: () => void;
}

export function AccountView({
  user,
  profile,
  account,
  onSignIn,
  onSignOut,
  onOpenVerify,
}: AccountViewProps) {
  const [displayName, setDisplayName] = useState(profile?.displayName || user?.displayName || '');
  const [department, setDepartment] = useState(profile?.department || '');
  const [graduationYear, setGraduationYear] = useState(profile?.graduationYear || '2027');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || user?.displayName || '');
      setDepartment(profile.department || '');
      setGraduationYear(profile.graduationYear || '2027');
    }
  }, [profile, user?.displayName]);

  if (!user) {
    return (
      <section className="max-w-2xl mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white border border-zinc-200 rounded-xl p-8 text-center">
          <h1 className="text-2xl font-semibold text-zinc-900 mb-2">Student Account</h1>
          <p className="text-sm text-zinc-600 mb-6">
            Sign in with Google and verify your college email (.edu or .ac) to build your trusted
            campus profile.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="px-5 py-2.5 bg-[#1D4ED8] text-white text-sm font-medium rounded-lg hover:bg-[#1E40AF] transition-colors cursor-pointer"
          >
            Sign In with Google
          </button>
        </div>
      </section>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    setSavedNotice(false);
    try {
      await updateDoc(doc(db, 'studentProfiles', user.uid), {
        displayName: (displayName.trim() || 'Student').slice(0, FIELD_LIMITS.displayNameMax),
        department: department.trim().slice(0, FIELD_LIMITS.departmentMax),
        graduationYear: graduationYear.trim().slice(0, FIELD_LIMITS.graduationYearMax),
        updatedAt: serverTimestamp(),
      });
      setSavedNotice(true);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `studentProfiles/${user.uid}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold text-zinc-900">Student Account</h1>
          <p className="text-sm text-zinc-600 mt-1">
            Signed in as <span className="font-mono">{user.email}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="px-4 py-2 text-xs font-medium text-zinc-700 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-50 transition-colors flex items-center gap-1.5 self-start cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>

      {/* Verification Card */}
      <div className="bg-white border border-zinc-200 rounded-xl p-6">
        {profile?.collegeVerified ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold text-zinc-900">
                  Verified College Student · {profile.collegeName}
                </div>
                <div className="text-xs text-zinc-600 mt-1">
                  College Email:{' '}
                  <span className="font-mono text-zinc-900">
                    {account?.collegeEmail || user.email}
                  </span>{' '}
                  <span aria-hidden="true">·</span> Domain:{' '}
                  <span className="font-mono">{profile.collegeDomain}</span>
                </div>
              </div>
            </div>
            <span className="text-xs font-medium text-emerald-800 whitespace-nowrap">
              Campus Posting Unlocked
            </span>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold text-zinc-900">
                  College Email Verification Required
                </div>
                <div className="text-xs text-zinc-600 mt-1">
                  Verify an institutional .edu, .ac.in, .ac.uk, or .edu.au address to post
                  materials or request items from other students.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenVerify}
              className="px-4 py-2.5 bg-[#1D4ED8] text-white text-xs font-medium rounded-lg hover:bg-[#1E40AF] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Verify College Email
            </button>
          </div>
        )}
      </div>

      {/* Profile Editor */}
      {profile && (
        <form
          onSubmit={handleSaveProfile}
          className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4"
        >
          <h2 className="text-lg font-semibold text-zinc-900">Campus Badge Details</h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                Display Name
              </label>
              <input
                type="text"
                required
                maxLength={FIELD_LIMITS.displayNameMax}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">Department</label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.departmentMax}
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="Computer Science / Chem"
                className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                Graduation Year
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.graduationYearMax}
                value={graduationYear}
                onChange={(e) => setGraduationYear(e.target.value)}
                placeholder="2027"
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            {savedNotice ? (
              <span className="text-xs text-emerald-700 font-medium">Profile saved.</span>
            ) : (
              <span />
            )}
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-zinc-900 rounded-lg hover:bg-zinc-800 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
