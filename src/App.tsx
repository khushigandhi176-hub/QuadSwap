import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { Search, ShieldCheck } from 'lucide-react';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './lib/firebase';
import {
  extractDomain,
  formatListingPrice,
  formatTransactionLabel,
  inferCollegeNameFromDomain,
  isAcademicEmail,
  normalizeEmail,
} from './lib/collegeUtils';
import {
  EmailVerification,
  ExchangeRequest,
  FIELD_LIMITS,
  Listing,
  MATERIAL_CATEGORIES,
  MaterialCategory,
  StudentAccount,
  StudentProfile,
  TransactionMode,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ActiveTab, Header } from './components/Header';
import { MaterialImage } from './components/MaterialImage';
import { VerifyCollegeModal } from './components/VerifyCollegeModal';
import { CreateListingModal } from './components/CreateListingModal';
import { ListingDetailModal } from './components/ListingDetailModal';
import { RequestsView } from './components/RequestsView';
import { MyListingsView } from './components/MyListingsView';
import { AccountView } from './components/AccountView';

function QuadSwapApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [account, setAccount] = useState<StudentAccount | null>(null);
  const [pendingVerification, setPendingVerification] = useState<EmailVerification | null>(null);

  const [publicListings, setPublicListings] = useState<Listing[]>([]);
  const [listingsLoading, setListingsLoading] = useState(true);
  const [myListings, setMyListings] = useState<Listing[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<ExchangeRequest[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<ExchangeRequest[]>([]);

  const [activeTab, setActiveTab] = useState<ActiveTab>('browse');
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [editingListing, setEditingListing] = useState<Listing | null>(null);
  const [selectedListing, setSelectedListing] = useState<Listing | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Catalog Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'All' | MaterialCategory>('All');
  const [selectedMode, setSelectedMode] = useState<'all' | TransactionMode>('all');
  const [scopeFilter, setScopeFilter] = useState<'all_colleges' | 'my_college'>('all_colleges');

  if (fatalError) {
    throw fatalError;
  }

  // 1. Auth Listener & Auto-Provision Profile/Account
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        setProfile(null);
        setAccount(null);
        setPendingVerification(null);
        setMyListings([]);
        setIncomingRequests([]);
        setOutgoingRequests([]);
        return;
      }

      try {
        const profileRef = doc(db, 'studentProfiles', nextUser.uid);
        const accountRef = doc(db, 'studentAccounts', nextUser.uid);
        const [profileSnap, accountSnap] = await Promise.all([
          getDoc(profileRef),
          getDoc(accountRef),
        ]);

        const email = normalizeEmail(nextUser.email || '');
        const academic = isAcademicEmail(email);
        const domain = extractDomain(email);

        if (!profileSnap.exists() || !accountSnap.exists()) {
          const batch = writeBatch(db);
          if (!profileSnap.exists()) {
            batch.set(profileRef, {
              uid: nextUser.uid,
              displayName: (nextUser.displayName || 'Student').slice(
                0,
                FIELD_LIMITS.displayNameMax
              ),
              collegeName: academic ? inferCollegeNameFromDomain(domain) : '',
              collegeDomain: academic ? domain : '',
              collegeVerified: academic,
              verificationMethod: academic ? 'google_edu' : 'pending',
              department: '',
              graduationYear: '2027',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          if (!accountSnap.exists()) {
            batch.set(accountRef, {
              uid: nextUser.uid,
              authEmail: email.slice(0, FIELD_LIMITS.emailMax),
              collegeEmail: academic ? email.slice(0, FIELD_LIMITS.emailMax) : '',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        } else if (academic && !profileSnap.data().collegeVerified) {
          // User switched to an academic Google account
          const batch = writeBatch(db);
          batch.set(
            profileRef,
            {
              collegeName: inferCollegeNameFromDomain(domain),
              collegeDomain: domain,
              collegeVerified: true,
              verificationMethod: 'google_edu',
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
          batch.set(
            accountRef,
            {
              collegeEmail: email.slice(0, FIELD_LIMITS.emailMax),
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
          await batch.commit();
        }
      } catch (err) {
        console.error('Auth profile bootstrap failed:', err);
      }
    });
    return () => unsub();
  }, []);

  // 2. Public Available Listings Stream
  useEffect(() => {
    const q = query(collection(db, 'listings'), where('status', '==', 'available'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs
          .map((d) => d.data() as Listing)
          .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
        setPublicListings(rows);
        setListingsLoading(false);
      },
      (err) => {
        setListingsLoading(false);
        try {
          handleFirestoreError(err, OperationType.LIST, 'listings');
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      }
    );
    return () => unsub();
  }, []);

  // 3. Authenticated User Subscriptions (Profile, Account, EmailVerification, MyListings, Requests)
  useEffect(() => {
    if (!authReady || !user) return;

    const unsubProfile = onSnapshot(
      doc(db, 'studentProfiles', user.uid),
      (snap) => {
        if (snap.exists()) {
          setProfile(snap.data() as StudentProfile);
        }
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.GET, `studentProfiles/${user.uid}`);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      }
    );

    const unsubAccount = onSnapshot(
      doc(db, 'studentAccounts', user.uid),
      (snap) => {
        if (snap.exists()) {
          setAccount(snap.data() as StudentAccount);
        }
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.GET, `studentAccounts/${user.uid}`);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      }
    );

    const unsubVerification = onSnapshot(
      doc(db, 'emailVerifications', user.uid),
      (snap) => {
        if (snap.exists()) {
          setPendingVerification(snap.data() as EmailVerification);
        }
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.GET, `emailVerifications/${user.uid}`);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      }
    );

    const unsubMyListings = onSnapshot(
      query(collection(db, 'listings'), where('ownerId', '==', user.uid)),
      (snap) => {
        const rows = snap.docs
          .map((d) => d.data() as Listing)
          .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
        setMyListings(rows);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'listings');
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      }
    );

    const unsubIncoming = onSnapshot(
      query(collection(db, 'exchangeRequests'), where('ownerId', '==', user.uid)),
      (snap) => {
        const rows = snap.docs
          .map((d) => d.data() as ExchangeRequest)
          .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
        setIncomingRequests(rows);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'exchangeRequests');
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      }
    );

    const unsubOutgoing = onSnapshot(
      query(collection(db, 'exchangeRequests'), where('requesterId', '==', user.uid)),
      (snap) => {
        const rows = snap.docs
          .map((d) => d.data() as ExchangeRequest)
          .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
        setOutgoingRequests(rows);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'exchangeRequests');
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      }
    );

    return () => {
      unsubProfile();
      unsubAccount();
      unsubVerification();
      unsubMyListings();
      unsubIncoming();
      unsubOutgoing();
    };
  }, [authReady, user]);

  const handleGoogleSignIn = async (selectAccount = false) => {
    setAuthNotice(null);
    try {
      if (selectAccount) {
        googleProvider.setCustomParameters({ prompt: 'select_account' });
      } else {
        googleProvider.setCustomParameters({});
      }
      const result = await signInWithPopup(auth, googleProvider);
      const email = normalizeEmail(result.user.email || '');
      if (!isAcademicEmail(email)) {
        // Prompt them to verify their college email address right after login
        setVerifyOpen(true);
      }
    } catch (err) {
      setAuthNotice(
        err instanceof Error ? err.message : 'Unable to complete Google sign-in.'
      );
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setActiveTab('browse');
  };

  const handlePrimaryHeaderAction = () => {
    if (!user) {
      void handleGoogleSignIn(false);
      return;
    }
    if (!profile?.collegeVerified) {
      setVerifyOpen(true);
      return;
    }
    setEditingListing(null);
    setCreateOpen(true);
  };

  const filteredListings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return publicListings.filter((item) => {
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
      if (selectedMode !== 'all' && item.transactionMode !== selectedMode) return false;
      if (scopeFilter === 'my_college' && profile?.collegeDomain) {
        if (item.ownerCollegeDomain !== profile.collegeDomain) return false;
      }
      if (q) {
        const hay = `${item.title} ${item.description} ${item.courseCode} ${item.ownerCollege} ${item.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [publicListings, searchQuery, selectedCategory, selectedMode, scopeFilter, profile?.collegeDomain]);

  const pendingIncomingCount = useMemo(
    () => incomingRequests.filter((r) => r.status === 'pending').length,
    [incomingRequests]
  );

  const uniqueCollegeCount = useMemo(() => {
    const domains = new Set(publicListings.map((l) => l.ownerCollegeDomain));
    return domains.size;
  }, [publicListings]);

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F7F5] text-[#18181B]">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        user={user}
        pendingRequestCount={pendingIncomingCount}
        onPrimaryAction={handlePrimaryHeaderAction}
      />

      {authNotice && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 text-center text-xs text-amber-900">
          {authNotice}
        </div>
      )}

      {/* Unverified student reminder strip once signed in */}
      {user && profile && !profile.collegeVerified && activeTab === 'browse' && (
        <div className="bg-white border-b border-zinc-200">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <span className="text-zinc-700">
              Signed in as <span className="font-mono text-zinc-900">{user.email}</span>. Verify
              your institutional college email (.edu or .ac) to post materials or send requests.
            </span>
            <button
              type="button"
              onClick={() => setVerifyOpen(true)}
              className="text-[#1D4ED8] font-semibold hover:underline self-start sm:self-auto whitespace-nowrap cursor-pointer"
            >
              Verify College Email
            </button>
          </div>
        </div>
      )}

      <main className="flex-1">
        {activeTab === 'browse' && (
          <>
            {/* Storefront Hero (2-column split + 4-column summary strip) */}
            <section className="border-b border-zinc-200 bg-white">
              <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 lg:py-14">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
                  <div className="lg:col-span-7 flex flex-col justify-center">
                    <p className="text-xs font-medium text-[#1D4ED8] mb-3">
                      Verified College Student Exchange
                    </p>
                    <h1
                      className="text-4xl sm:text-5xl font-bold tracking-tight text-zinc-900 leading-[1.08]"
                      style={{ textWrap: 'balance' }}
                    >
                      Pass on last semester&rsquo;s gear to verified students.
                    </h1>
                    <p className="mt-4 text-base text-zinc-600 leading-relaxed max-w-xl">
                      Sell, borrow, rent, or lend Arduino kits, chemistry lab coats, drafting tools,
                      and course textbooks across your own campus or neighboring colleges.
                    </p>

                    <div className="mt-7 flex flex-wrap items-center gap-3">
                      <a
                        href="#catalog"
                        className="px-5 py-2.5 bg-[#1D4ED8] text-white text-sm font-medium rounded-lg hover:bg-[#1E40AF] transition-colors whitespace-nowrap"
                      >
                        Browse Materials
                      </a>
                      {!user ? (
                        <button
                          type="button"
                          onClick={() => handleGoogleSignIn(false)}
                          className="px-5 py-2.5 bg-zinc-100 text-zinc-900 text-sm font-medium rounded-lg hover:bg-zinc-200 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Sign In &amp; Verify .edu
                        </button>
                      ) : !profile?.collegeVerified ? (
                        <button
                          type="button"
                          onClick={() => setVerifyOpen(true)}
                          className="px-5 py-2.5 bg-zinc-100 text-zinc-900 text-sm font-medium rounded-lg hover:bg-zinc-200 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Verify College Email
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingListing(null);
                            setCreateOpen(true);
                          }}
                          className="px-5 py-2.5 bg-zinc-100 text-zinc-900 text-sm font-medium rounded-lg hover:bg-zinc-200 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          List Semester Material
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="lg:col-span-5">
                    <div className="h-64 sm:h-72 lg:h-full min-h-[260px] w-full rounded-xl overflow-hidden border border-zinc-200 bg-zinc-100">
                      <MaterialImage
                        imageKey="hero-banner"
                        alt="Arduino Uno kit, lab coat, safety goggles, and engineering textbooks on a campus desk"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  </div>
                </div>

                {/* 4-column summary strip */}
                <div className="mt-10 pt-8 border-t border-zinc-200 grid grid-cols-2 lg:grid-cols-4 gap-6">
                  <div>
                    <div className="text-xs text-zinc-500">Available Listings</div>
                    <div className="mt-1 text-2xl font-mono font-semibold text-zinc-900">
                      {publicListings.length}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-zinc-500">Active Campuses</div>
                    <div className="mt-1 text-2xl font-mono font-semibold text-zinc-900">
                      {uniqueCollegeCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-zinc-500">Exchange Modes</div>
                    <div className="mt-1 text-sm font-medium text-zinc-900">
                      Sell · Borrow · Rent · Lend
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-zinc-500">Identity Standard</div>
                    <div className="mt-1 text-sm font-medium text-zinc-900">
                      Academic .edu / .ac Email Check
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Interactive Marketplace Catalog */}
            <section id="catalog" className="max-w-6xl mx-auto px-4 sm:px-6 py-10 lg:py-12">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
                {/* Search */}
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search Arduino, lab coat, textbook, course code..."
                    className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                  />
                </div>

                {/* Mode & Campus Scope Segmented Filters */}
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1 p-1 bg-zinc-200/70 rounded-lg overflow-x-auto">
                    {(['all', 'sell', 'borrow', 'rent', 'lend'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setSelectedMode(mode)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          selectedMode === mode
                            ? 'bg-white text-zinc-900 shadow-sm'
                            : 'text-zinc-600 hover:text-zinc-900'
                        }`}
                      >
                        {mode === 'all' ? 'All Modes' : mode.charAt(0).toUpperCase() + mode.slice(1)}
                      </button>
                    ))}
                  </div>

                  {profile?.collegeVerified && (
                    <div className="flex items-center gap-1 p-1 bg-zinc-200/70 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setScopeFilter('all_colleges')}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          scopeFilter === 'all_colleges'
                            ? 'bg-white text-zinc-900 shadow-sm'
                            : 'text-zinc-600 hover:text-zinc-900'
                        }`}
                      >
                        All Colleges
                      </button>
                      <button
                        type="button"
                        onClick={() => setScopeFilter('my_college')}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          scopeFilter === 'my_college'
                            ? 'bg-white text-zinc-900 shadow-sm'
                            : 'text-zinc-600 hover:text-zinc-900'
                        }`}
                      >
                        My College
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Category Filter Strip */}
              <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-8">
                {(['All', ...MATERIAL_CATEGORIES] as const).map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-zinc-900 text-white border-zinc-900'
                          : 'bg-white text-zinc-700 border-zinc-200 hover:border-zinc-300'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>

              {/* Product Grid */}
              {listingsLoading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {[1, 2, 3].map((n) => (
                    <div
                      key={n}
                      className="bg-white border border-zinc-200 rounded-xl overflow-hidden animate-pulse"
                    >
                      <div className="aspect-[4/3] bg-zinc-200" />
                      <div className="p-5 space-y-3">
                        <div className="h-3 w-1/2 bg-zinc-200 rounded" />
                        <div className="h-5 w-4/5 bg-zinc-200 rounded" />
                        <div className="h-4 w-1/3 bg-zinc-200 rounded" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filteredListings.length === 0 ? (
                <div className="bg-white border border-zinc-200 rounded-xl p-10 text-center">
                  <h2 className="text-lg font-semibold text-zinc-900">
                    {publicListings.length === 0
                      ? 'No campus materials listed yet'
                      : 'No materials match your filters'}
                  </h2>
                  <p className="text-sm text-zinc-600 mt-1.5 max-w-md mx-auto">
                    {publicListings.length === 0
                      ? 'Sign in and verify your college email to list your semester gear or add starter campus items from My Listings.'
                      : 'Try clearing your search query or switching back to All Modes and All Colleges.'}
                  </p>
                  <div className="mt-5 flex items-center justify-center gap-3">
                    {publicListings.length === 0 ? (
                      <button
                        type="button"
                        onClick={() =>
                          user
                            ? profile?.collegeVerified
                              ? setActiveTab('my-listings')
                              : setVerifyOpen(true)
                            : void handleGoogleSignIn(false)
                        }
                        className="px-4 py-2 bg-[#1D4ED8] text-white text-sm font-medium rounded-lg hover:bg-[#1E40AF] transition-colors cursor-pointer"
                      >
                        {!user
                          ? 'Sign In to Post First Item'
                          : profile?.collegeVerified
                            ? 'Go to My Listings'
                            : 'Verify College Email'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setSelectedCategory('All');
                          setSelectedMode('all');
                          setScopeFilter('all_colleges');
                        }}
                        className="px-4 py-2 bg-zinc-900 text-white text-sm font-medium rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer"
                      >
                        Reset Filters
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredListings.map((item) => (
                    <article
                      key={item.id}
                      onClick={() => setSelectedListing(item)}
                      className="group bg-white border border-zinc-200 rounded-xl overflow-hidden flex flex-col cursor-pointer transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md"
                    >
                      <div className="aspect-[4/3] w-full bg-zinc-100 overflow-hidden">
                        <MaterialImage
                          imageKey={item.imageKey}
                          category={item.category}
                          alt={item.title}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                        />
                      </div>

                      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                        <div>
                          <div className="flex items-center gap-1.5 text-xs text-zinc-500 truncate">
                            <span>{item.category}</span>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{item.ownerCollege}</span>
                          </div>

                          <h3 className="mt-1.5 text-base font-semibold text-zinc-900 leading-snug line-clamp-2">
                            {item.title}
                          </h3>

                          <div className="mt-2 flex items-center gap-1.5 text-xs text-zinc-600">
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                            <span>Verified Student</span>
                            <span aria-hidden="true">·</span>
                            <span>{formatTransactionLabel(item.transactionMode)}</span>
                          </div>
                        </div>

                        <div className="pt-3 border-t border-zinc-100 flex items-center justify-between">
                          <span className="text-sm font-mono font-semibold text-zinc-900">
                            {formatListingPrice(item)}
                          </span>
                          <span className="text-xs font-medium text-[#1D4ED8] group-hover:underline">
                            View Terms
                          </span>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {activeTab === 'my-listings' && (
          <MyListingsView
            user={user}
            profile={profile}
            myListings={myListings}
            onSignIn={() => handleGoogleSignIn(false)}
            onOpenVerify={() => setVerifyOpen(true)}
            onOpenCreate={() => {
              setEditingListing(null);
              setCreateOpen(true);
            }}
            onEditListing={(listing) => {
              setEditingListing(listing);
              setCreateOpen(true);
            }}
          />
        )}

        {activeTab === 'requests' && (
          <RequestsView
            user={user}
            profile={profile}
            incomingRequests={incomingRequests}
            outgoingRequests={outgoingRequests}
            onSignIn={() => handleGoogleSignIn(false)}
            onOpenVerify={() => setVerifyOpen(true)}
          />
        )}

        {activeTab === 'account' && (
          <AccountView
            user={user}
            profile={profile}
            account={account}
            onSignIn={() => handleGoogleSignIn(false)}
            onSignOut={handleSignOut}
            onOpenVerify={() => setVerifyOpen(true)}
          />
        )}
      </main>

      <footer className="border-t border-zinc-200 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <div>QuadSwap · Verified College Material Exchange</div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setActiveTab('browse')}
              className="hover:text-zinc-900 cursor-pointer"
            >
              Browse
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('my-listings')}
              className="hover:text-zinc-900 cursor-pointer"
            >
              My Listings
            </button>
            <button
              type="button"
              onClick={() => setVerifyOpen(true)}
              className="hover:text-zinc-900 cursor-pointer"
            >
              Student Verification
            </button>
          </div>
        </div>
      </footer>

      {verifyOpen && (
        <VerifyCollegeModal
          isOpen={verifyOpen}
          onClose={() => setVerifyOpen(false)}
          user={user}
          profile={profile}
          account={account}
          pendingVerification={pendingVerification}
          onSignInWithGoogle={handleGoogleSignIn}
        />
      )}

      {createOpen && profile && profile.collegeVerified && (
        <CreateListingModal
          isOpen={createOpen}
          onClose={() => {
            setCreateOpen(false);
            setEditingListing(null);
          }}
          profile={profile}
          editingListing={editingListing}
        />
      )}

      {selectedListing && (
        <ListingDetailModal
          listing={selectedListing}
          onClose={() => setSelectedListing(null)}
          user={user}
          profile={profile}
          onOpenVerify={() => {
            setSelectedListing(null);
            setVerifyOpen(true);
          }}
          onSignIn={() => {
            setSelectedListing(null);
            void handleGoogleSignIn(false);
          }}
          onRequestCreated={() => setActiveTab('requests')}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <QuadSwapApp />
    </ErrorBoundary>
  );
}
