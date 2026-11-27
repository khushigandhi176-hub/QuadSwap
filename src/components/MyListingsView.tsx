import { useState } from 'react';
import { User } from 'firebase/auth';
import { deleteDoc, doc, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatListingPrice, formatTransactionLabel } from '../lib/collegeUtils';
import { FIELD_LIMITS, Listing, ListingStatus, StudentProfile } from '../types';
import { MaterialImage } from './MaterialImage';

interface MyListingsViewProps {
  user: User | null;
  profile: StudentProfile | null;
  myListings: Listing[];
  onSignIn: () => void;
  onOpenVerify: () => void;
  onOpenCreate: () => void;
  onEditListing: (listing: Listing) => void;
}

export function MyListingsView({
  user,
  profile,
  myListings,
  onSignIn,
  onOpenVerify,
  onOpenCreate,
  onEditListing,
}: MyListingsViewProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  if (!user) {
    return (
      <section className="max-w-4xl mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white border border-zinc-200 rounded-xl p-8 text-center">
          <h1 className="text-2xl font-semibold text-zinc-900 mb-2">
            Sign in to manage your listings
          </h1>
          <p className="text-sm text-zinc-600 max-w-md mx-auto mb-6">
            List your Arduino kits, lab coats, drafting tools, and semester textbooks to sell,
            rent, or lend to verified students.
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

  const handleStatusChange = async (listing: Listing, nextStatus: ListingStatus) => {
    setBusyId(listing.id);
    try {
      await updateDoc(doc(db, 'listings', listing.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `listings/${listing.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (listing: Listing) => {
    setBusyId(listing.id);
    try {
      await deleteDoc(doc(db, 'listings', listing.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `listings/${listing.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleSeedStarterMaterials = async () => {
    if (!profile || !profile.collegeVerified) return;
    setSeeding(true);
    try {
      const batch = writeBatch(db);
      const baseTime = Date.now();
      const starters = [
        {
          id: `lst_${baseTime}_arduino`,
          title: 'Arduino Uno R3 Kit + Breadboard & Jumper Wires',
          description:
            'Complete starter microcontroller kit used for Embedded Systems Lab. Includes Uno R3 board, 830-tie breadboard, resistor pack, servo motor, and organizer tray.',
          category: 'Electronics & Kits',
          transactionMode: 'lend',
          campusScope: 'all_colleges',
          price: 0,
          priceUnit: 'free',
          depositAmount: 15,
          durationDays: 45,
          condition: 'Like New',
          semesterUsed: 'Fall 2026',
          courseCode: 'ECE-204',
          imageKey: 'arduino',
        },
        {
          id: `lst_${baseTime}_labcoat`,
          title: '100% Cotton Chemistry Lab Coat (Size M) + Goggles',
          description:
            'Freshly laundered knee-length white laboratory coat with ANSI Z87.1 clear splash goggles. Zero stains or tears; ready for Organic Chem lab.',
          category: 'Lab Coats & Safety',
          transactionMode: 'borrow',
          campusScope: 'same_college',
          price: 0,
          priceUnit: 'free',
          depositAmount: 0,
          durationDays: 14,
          condition: 'Like New',
          semesterUsed: 'Fall 2026',
          courseCode: 'CHEM-105',
          imageKey: 'lab_coat',
        },
        {
          id: `lst_${baseTime}_books`,
          title: 'Linear Algebra, Organic Chem & Quantum Mechanics Bundle',
          description:
            'Hardcover semester textbooks in clean condition with minimal pencil margin notes. Available to buy individually or as a full three-book set.',
          category: 'Books & Notes',
          transactionMode: 'sell',
          campusScope: 'all_colleges',
          price: 38,
          priceUnit: 'total',
          depositAmount: 0,
          durationDays: 0,
          condition: 'Good',
          semesterUsed: 'Spring 2026',
          courseCode: 'MATH-240',
          imageKey: 'books',
        },
        {
          id: `lst_${baseTime}_drafting`,
          title: 'Fluke Digital Multimeter, Vernier Caliper & Compass Set',
          description:
            'Precision workshop measurement and mechanical drafting set. Ideal for first-year Engineering Design and Mechatronics labs.',
          category: 'Drafting & Tools',
          transactionMode: 'rent',
          campusScope: 'all_colleges',
          price: 6,
          priceUnit: 'per_week',
          depositAmount: 20,
          durationDays: 60,
          condition: 'Like New',
          semesterUsed: 'Fall 2026',
          courseCode: 'ME-110',
          imageKey: 'drafting',
        },
      ] as const;

      for (const item of starters) {
        const ref = doc(db, 'listings', item.id);
        batch.set(ref, {
          ...item,
          ownerId: profile.uid,
          ownerName: profile.displayName.slice(0, FIELD_LIMITS.displayNameMax),
          ownerCollege: profile.collegeName.slice(0, FIELD_LIMITS.collegeNameMax),
          ownerCollegeDomain: profile.collegeDomain.slice(0, FIELD_LIMITS.collegeDomainMax),
          ownerVerified: true,
          status: 'available',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'listings');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-semibold text-zinc-900">My Materials</h1>
          <p className="text-sm text-zinc-600 mt-1">
            Update availability, edit pricing, or archive gear once handed off.
          </p>
        </div>

        {profile?.collegeVerified ? (
          <div className="flex flex-wrap items-center gap-3">
            {myListings.length === 0 && (
              <button
                type="button"
                disabled={seeding}
                onClick={handleSeedStarterMaterials}
                className="px-4 py-2.5 text-xs font-medium text-zinc-900 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-50 transition-colors cursor-pointer"
              >
                {seeding ? 'Adding Starter Items...' : 'Add 4 Starter Campus Items'}
              </button>
            )}
            <button
              type="button"
              onClick={onOpenCreate}
              className="px-4 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Post Material</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenVerify}
            className="px-4 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] transition-colors cursor-pointer"
          >
            Verify College Email to Post
          </button>
        )}
      </div>

      {myListings.length === 0 ? (
        <div className="bg-white border border-zinc-200 rounded-xl p-10 text-center">
          <p className="text-base font-medium text-zinc-900">No semester materials listed yet</p>
          <p className="text-sm text-zinc-600 mt-1 max-w-md mx-auto">
            Got an Arduino kit, lab coat, caliper, or textbooks sitting in your dorm? Post them for
            fellow students to buy, borrow, rent, or lend.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {myListings.map((item) => {
            const isTerminal = item.status === 'completed' || item.status === 'archived';
            return (
              <article
                key={item.id}
                className="bg-white border border-zinc-200 rounded-xl overflow-hidden flex flex-col"
              >
                <div className="aspect-[4/3] w-full bg-zinc-100 overflow-hidden">
                  <MaterialImage
                    imageKey={item.imageKey}
                    category={item.category}
                    alt={item.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-zinc-500">
                      <span>{formatTransactionLabel(item.transactionMode)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize font-medium text-zinc-800">{item.status}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {item.campusScope === 'same_college' ? 'Same college' : 'All colleges'}
                      </span>
                    </div>
                    <h2 className="mt-1.5 text-lg font-semibold text-zinc-900">{item.title}</h2>
                    <div className="mt-1 text-sm font-mono font-semibold text-zinc-900">
                      {formatListingPrice(item)}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-zinc-200 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {!isTerminal && (
                        <>
                          <button
                            type="button"
                            onClick={() => onEditListing(item)}
                            className="px-3 py-1.5 text-xs font-medium text-zinc-700 bg-zinc-100 rounded-lg hover:bg-zinc-200 transition-colors flex items-center gap-1 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Edit</span>
                          </button>

                          {item.status === 'available' ? (
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() => handleStatusChange(item, 'reserved')}
                              className="px-3 py-1.5 text-xs font-medium text-zinc-700 border border-zinc-200 rounded-lg hover:bg-zinc-50 transition-colors cursor-pointer"
                            >
                              Mark Reserved
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() => handleStatusChange(item, 'available')}
                              className="px-3 py-1.5 text-xs font-medium text-[#1D4ED8] border border-blue-200 rounded-lg hover:bg-blue-50 transition-colors cursor-pointer"
                            >
                              Reopen Listing
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => handleStatusChange(item, 'completed')}
                            className="px-3 py-1.5 text-xs font-medium text-emerald-800 border border-emerald-200 rounded-lg hover:bg-emerald-50 transition-colors cursor-pointer"
                          >
                            Complete
                          </button>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleDelete(item)}
                      aria-label={`Delete ${item.title}`}
                      className="p-2 text-zinc-500 hover:text-red-700 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
