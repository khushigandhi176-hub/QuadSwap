import { useState } from 'react';
import { User } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { ShieldCheck, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatListingPrice, formatTransactionLabel } from '../lib/collegeUtils';
import { FIELD_LIMITS, Listing, StudentProfile } from '../types';
import { MaterialImage } from './MaterialImage';

interface ListingDetailModalProps {
  listing: Listing | null;
  onClose: () => void;
  user: User | null;
  profile: StudentProfile | null;
  onOpenVerify: () => void;
  onSignIn: () => void;
  onRequestCreated: () => void;
}

export function ListingDetailModal({
  listing,
  onClose,
  user,
  profile,
  onOpenVerify,
  onSignIn,
  onRequestCreated,
}: ListingDetailModalProps) {
  const [proposedTerms, setProposedTerms] = useState('');
  const [meetupSpot, setMeetupSpot] = useState('Engineering Quad / Student Union');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  if (!listing) return null;

  const isOwnListing = Boolean(user && listing.ownerId === user.uid);
  const sameCollegeMismatch =
    listing.campusScope === 'same_college' &&
    profile?.collegeVerified &&
    profile.collegeDomain !== listing.ownerCollegeDomain;

  const defaultTerms = formatListingPrice(listing);

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile || !profile.collegeVerified) return;
    setError(null);

    const cleanMessage = message.trim();
    if (cleanMessage.length < 2) {
      setError('Please include a short note about when you need this item.');
      return;
    }

    const requestId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    setBusy(true);
    try {
      await setDoc(doc(db, 'exchangeRequests', requestId), {
        id: requestId,
        listingId: listing.id,
        listingTitle: listing.title.slice(0, FIELD_LIMITS.titleMax),
        transactionMode: listing.transactionMode,
        ownerId: listing.ownerId,
        ownerName: listing.ownerName.slice(0, FIELD_LIMITS.displayNameMax),
        ownerCollege: listing.ownerCollege.slice(0, FIELD_LIMITS.collegeNameMax),
        requesterId: profile.uid,
        requesterName: profile.displayName.slice(0, FIELD_LIMITS.displayNameMax),
        requesterCollege: profile.collegeName.slice(0, FIELD_LIMITS.collegeNameMax),
        requesterCollegeDomain: profile.collegeDomain.slice(0, FIELD_LIMITS.collegeDomainMax),
        requesterVerified: true,
        proposedTerms: (proposedTerms.trim() || defaultTerms).slice(
          0,
          FIELD_LIMITS.proposedTermsMax
        ),
        message: cleanMessage.slice(0, FIELD_LIMITS.messageMax),
        meetupSpot: meetupSpot.trim().slice(0, FIELD_LIMITS.meetupSpotMax),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSubmitted(true);
      setTimeout(() => {
        onRequestCreated();
        onClose();
      }, 900);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `exchangeRequests/${requestId}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="listing-detail-title"
    >
      <div className="bg-white border border-zinc-200 rounded-xl max-w-4xl w-full overflow-hidden shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="grid grid-cols-1 lg:grid-cols-2 items-stretch">
          {/* Left: Product Image & Specs */}
          <div className="bg-zinc-50 border-b lg:border-b-0 lg:border-r border-zinc-200 p-6 flex flex-col justify-between gap-6">
            <div>
              <div className="aspect-[4/3] w-full overflow-hidden rounded-lg border border-zinc-200 bg-white">
                <MaterialImage
                  imageKey={listing.imageKey}
                  category={listing.category}
                  alt={listing.title}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="mt-5 grid grid-cols-2 gap-4 text-xs">
                <div>
                  <div className="text-zinc-500">Condition</div>
                  <div className="font-medium text-zinc-900 mt-0.5">{listing.condition}</div>
                </div>
                <div>
                  <div className="text-zinc-500">Semester Used</div>
                  <div className="font-medium text-zinc-900 mt-0.5">
                    {listing.semesterUsed || 'Recent term'}
                  </div>
                </div>
                <div>
                  <div className="text-zinc-500">Course Reference</div>
                  <div className="font-mono font-medium text-zinc-900 mt-0.5">
                    {listing.courseCode || 'General'}
                  </div>
                </div>
                <div>
                  <div className="text-zinc-500">Campus Scope</div>
                  <div className="font-medium text-zinc-900 mt-0.5">
                    {listing.campusScope === 'same_college'
                      ? `${listing.ownerCollege} only`
                      : 'Open to all colleges'}
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-zinc-200 flex items-center justify-between text-xs text-zinc-600">
              <div className="flex items-center gap-1.5 font-medium text-zinc-900">
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                <span>{listing.ownerName}</span>
                <span aria-hidden="true">·</span>
                <span>{listing.ownerCollege}</span>
              </div>
              <span className="font-mono text-zinc-500">{listing.ownerCollegeDomain}</span>
            </div>
          </div>

          {/* Right: Contiguous Purchase / Request Module */}
          <div className="p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-4">
                <div className="text-xs text-zinc-500 flex items-center gap-2">
                  <span>{listing.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatTransactionLabel(listing.transactionMode)}</span>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close material details"
                  className="p-1.5 text-zinc-500 hover:text-zinc-900 rounded-lg border border-zinc-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <h2
                id="listing-detail-title"
                className="mt-2 text-2xl font-semibold text-zinc-900 leading-snug"
              >
                {listing.title}
              </h2>

              <div className="mt-3 text-xl font-mono font-semibold text-zinc-900">
                {formatListingPrice(listing)}
              </div>

              <p className="mt-4 text-sm text-zinc-600 leading-relaxed">{listing.description}</p>
            </div>

            <div className="mt-6 pt-6 border-t border-zinc-200">
              {submitted ? (
                <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
                  Request sent to {listing.ownerName}. Opening your Requests tab...
                </div>
              ) : isOwnListing ? (
                <div className="p-4 rounded-lg bg-zinc-50 border border-zinc-200 text-sm text-zinc-700">
                  This is your listing. Manage availability or edit details in My Listings.
                </div>
              ) : !user ? (
                <div className="space-y-3">
                  <p className="text-xs text-zinc-600">
                    Sign in and verify your college email to request this item from{' '}
                    {listing.ownerName}.
                  </p>
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="w-full py-2.5 px-4 bg-[#1D4ED8] text-white text-sm font-medium rounded-lg hover:bg-[#1E40AF] transition-colors cursor-pointer"
                  >
                    Sign In to Request
                  </button>
                </div>
              ) : !profile?.collegeVerified ? (
                <div className="space-y-3">
                  <p className="text-xs text-zinc-600">
                    Only verified students can buy, borrow, rent, or lend materials. Verify your
                    college email once to unlock campus requests.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenVerify}
                    className="w-full py-2.5 px-4 bg-[#1D4ED8] text-white text-sm font-medium rounded-lg hover:bg-[#1E40AF] transition-colors cursor-pointer"
                  >
                    Verify College Email
                  </button>
                </div>
              ) : sameCollegeMismatch ? (
                <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
                  The owner restricted this item to students at{' '}
                  <span className="font-semibold">{listing.ownerCollege}</span> (
                  <span className="font-mono">{listing.ownerCollegeDomain}</span>). Browse items
                  marked &ldquo;Open to all colleges&rdquo; for inter-college sharing.
                </div>
              ) : (
                <form onSubmit={handleSubmitRequest} className="space-y-3.5">
                  {error && (
                    <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                      {error}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Proposed Terms / Dates
                      </label>
                      <input
                        type="text"
                        maxLength={FIELD_LIMITS.proposedTermsMax}
                        value={proposedTerms}
                        onChange={(e) => setProposedTerms(e.target.value)}
                        placeholder={defaultTerms}
                        className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Preferred Meetup Spot
                      </label>
                      <input
                        type="text"
                        maxLength={FIELD_LIMITS.meetupSpotMax}
                        value={meetupSpot}
                        onChange={(e) => setMeetupSpot(e.target.value)}
                        placeholder="Main Library / Lab Lobby"
                        className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Note to {listing.ownerName}
                    </label>
                    <textarea
                      required
                      rows={2}
                      maxLength={FIELD_LIMITS.messageMax}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Hi! I need this for my upcoming semester lab. When can we meet?"
                      className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 px-4 bg-[#1D4ED8] text-white text-sm font-medium rounded-lg hover:bg-[#1E40AF] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {busy
                      ? 'Sending Request...'
                      : `Send ${formatTransactionLabel(listing.transactionMode)} Request`}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
