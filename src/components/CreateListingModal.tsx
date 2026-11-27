import { useState } from 'react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { defaultImageKeyForCategory } from '../lib/collegeUtils';
import {
  CampusScope,
  FIELD_LIMITS,
  IMAGE_PRESETS,
  ImageKey,
  ITEM_CONDITIONS,
  ItemCondition,
  Listing,
  MATERIAL_CATEGORIES,
  MaterialCategory,
  PriceUnit,
  StudentProfile,
  TRANSACTION_MODES,
  TransactionMode,
} from '../types';

interface CreateListingModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: StudentProfile;
  editingListing?: Listing | null;
}

export function CreateListingModal({
  isOpen,
  onClose,
  profile,
  editingListing,
}: CreateListingModalProps) {
  const [title, setTitle] = useState(editingListing?.title || '');
  const [category, setCategory] = useState<MaterialCategory>(
    editingListing?.category || 'Electronics & Kits'
  );
  const [transactionMode, setTransactionMode] = useState<TransactionMode>(
    editingListing?.transactionMode || 'sell'
  );
  const [campusScope, setCampusScope] = useState<CampusScope>(
    editingListing?.campusScope || 'all_colleges'
  );
  const [price, setPrice] = useState<string>(
    editingListing ? String(editingListing.price) : '18'
  );
  const [priceUnit, setPriceUnit] = useState<PriceUnit>(
    editingListing?.priceUnit || 'total'
  );
  const [depositAmount, setDepositAmount] = useState<string>(
    editingListing ? String(editingListing.depositAmount) : '0'
  );
  const [durationDays, setDurationDays] = useState<string>(
    editingListing ? String(editingListing.durationDays) : '14'
  );
  const [condition, setCondition] = useState<ItemCondition>(
    editingListing?.condition || 'Like New'
  );
  const [semesterUsed, setSemesterUsed] = useState(
    editingListing?.semesterUsed || 'Fall 2026'
  );
  const [courseCode, setCourseCode] = useState(editingListing?.courseCode || '');
  const [description, setDescription] = useState(editingListing?.description || '');
  const [imageKey, setImageKey] = useState<ImageKey>(
    editingListing?.imageKey || defaultImageKeyForCategory('Electronics & Kits')
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleCategoryChange = (nextCategory: MaterialCategory) => {
    setCategory(nextCategory);
    if (!editingListing) {
      setImageKey(defaultImageKeyForCategory(nextCategory));
    }
  };

  const handleModeChange = (mode: TransactionMode) => {
    setTransactionMode(mode);
    if (mode === 'sell') {
      setPriceUnit('total');
      setDurationDays('0');
      setDepositAmount('0');
    } else if (mode === 'borrow') {
      setPrice('0');
      setPriceUnit('free');
      setDurationDays('14');
    } else if (mode === 'rent') {
      setPriceUnit('per_week');
      if (Number(price) === 0) setPrice('5');
      setDurationDays('30');
    } else if (mode === 'lend') {
      setPrice('0');
      setPriceUnit('free');
      setDepositAmount('15');
      setDurationDays('30');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanTitle = title.trim();
    const cleanDesc = description.trim();
    if (cleanTitle.length < FIELD_LIMITS.titleMin || cleanTitle.length > FIELD_LIMITS.titleMax) {
      setError(`Title must be between ${FIELD_LIMITS.titleMin} and ${FIELD_LIMITS.titleMax} characters.`);
      return;
    }
    if (
      cleanDesc.length < FIELD_LIMITS.descriptionMin ||
      cleanDesc.length > FIELD_LIMITS.descriptionMax
    ) {
      setError(
        `Description must be between ${FIELD_LIMITS.descriptionMin} and ${FIELD_LIMITS.descriptionMax} characters.`
      );
      return;
    }

    const numericPrice = Math.max(0, Math.min(10000, Number(price) || 0));
    const numericDeposit = Math.max(0, Math.min(10000, Number(depositAmount) || 0));
    const numericDuration = Math.max(0, Math.min(365, Math.round(Number(durationDays) || 0)));

    setBusy(true);
    try {
      if (editingListing) {
        const ref = doc(db, 'listings', editingListing.id);
        await updateDoc(ref, {
          title: cleanTitle,
          description: cleanDesc,
          category,
          transactionMode,
          campusScope,
          price: transactionMode === 'borrow' || transactionMode === 'lend' ? 0 : numericPrice,
          priceUnit:
            transactionMode === 'borrow' || transactionMode === 'lend' ? 'free' : priceUnit,
          depositAmount: numericDeposit,
          durationDays: numericDuration,
          condition,
          semesterUsed: semesterUsed.trim().slice(0, FIELD_LIMITS.semesterUsedMax),
          courseCode: courseCode.trim().slice(0, FIELD_LIMITS.courseCodeMax),
          imageKey,
          updatedAt: serverTimestamp(),
        });
      } else {
        const id = `lst_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const ref = doc(db, 'listings', id);
        await setDoc(ref, {
          id,
          ownerId: profile.uid,
          ownerName: profile.displayName.slice(0, FIELD_LIMITS.displayNameMax),
          ownerCollege: profile.collegeName.slice(0, FIELD_LIMITS.collegeNameMax),
          ownerCollegeDomain: profile.collegeDomain.slice(0, FIELD_LIMITS.collegeDomainMax),
          ownerVerified: true,
          title: cleanTitle,
          description: cleanDesc,
          category,
          transactionMode,
          campusScope,
          price: transactionMode === 'borrow' || transactionMode === 'lend' ? 0 : numericPrice,
          priceUnit:
            transactionMode === 'borrow' || transactionMode === 'lend' ? 'free' : priceUnit,
          depositAmount: numericDeposit,
          durationDays: numericDuration,
          condition,
          semesterUsed: semesterUsed.trim().slice(0, FIELD_LIMITS.semesterUsedMax),
          courseCode: courseCode.trim().slice(0, FIELD_LIMITS.courseCodeMax),
          imageKey,
          status: 'available',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      onClose();
    } catch (err) {
      handleFirestoreError(
        err,
        editingListing ? OperationType.UPDATE : OperationType.CREATE,
        'listings'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-listing-title"
    >
      <div className="bg-white border border-zinc-200 rounded-xl max-w-2xl w-full p-6 sm:p-8 shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <p className="text-xs font-medium text-[#1D4ED8] mb-1">
              {profile.collegeName} · Verified Student
            </p>
            <h2 id="create-listing-title" className="text-2xl font-semibold text-zinc-900">
              {editingListing ? 'Edit Material Listing' : 'Post Semester Material'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close listing form"
            className="p-2 text-zinc-500 hover:text-zinc-900 rounded-lg border border-zinc-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Transaction Mode Selector */}
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-2">
              How do you want to share this item?
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {TRANSACTION_MODES.map((mode) => {
                const active = transactionMode === mode.value;
                return (
                  <button
                    key={mode.value}
                    type="button"
                    onClick={() => handleModeChange(mode.value)}
                    className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-[#1D4ED8] bg-blue-50/70 text-zinc-900'
                        : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                    }`}
                  >
                    <div className="text-sm font-semibold">{mode.label}</div>
                    <div className="text-[11px] text-zinc-500 mt-0.5 leading-snug">
                      {mode.shortDesc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                Material Title
              </label>
              <input
                type="text"
                required
                maxLength={FIELD_LIMITS.titleMax}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Arduino Uno R3 Starter Kit + Sensors"
                className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">Category</label>
              <select
                value={category}
                onChange={(e) => handleCategoryChange(e.target.value as MaterialCategory)}
                className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              >
                {MATERIAL_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Pricing / Terms */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {(transactionMode === 'sell' || transactionMode === 'rent') && (
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  {transactionMode === 'sell' ? 'Sale Price (USD)' : 'Rental Fee (USD)'}
                </label>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  step="0.5"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                />
              </div>
            )}

            {transactionMode === 'rent' && (
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Billing Period
                </label>
                <select
                  value={priceUnit}
                  onChange={(e) => setPriceUnit(e.target.value as PriceUnit)}
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                >
                  <option value="per_week">Per Week</option>
                  <option value="per_semester">Per Semester</option>
                </select>
              </div>
            )}

            {transactionMode !== 'sell' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                    Refundable Deposit ($)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={10000}
                    value={depositAmount}
                    onChange={(e) => setDepositAmount(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm font-mono border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                    Max Duration (Days)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={durationDays}
                    onChange={(e) => setDurationDays(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm font-mono border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">Condition</label>
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value as ItemCondition)}
                className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              >
                {ITEM_CONDITIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                Who can request?
              </label>
              <select
                value={campusScope}
                onChange={(e) => setCampusScope(e.target.value as CampusScope)}
                className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              >
                <option value="all_colleges">My College & Other Colleges</option>
                <option value="same_college">{profile.collegeName} Only</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                Course Code (optional)
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.courseCodeMax}
                value={courseCode}
                onChange={(e) => setCourseCode(e.target.value)}
                placeholder="EE-201 / CHEM-102"
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                Semester Used
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.semesterUsedMax}
                value={semesterUsed}
                onChange={(e) => setSemesterUsed(e.target.value)}
                placeholder="Fall 2026"
                className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1.5">
              Photo Preset
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {(Object.keys(IMAGE_PRESETS) as ImageKey[]).map((key) => {
                const preset = IMAGE_PRESETS[key];
                const selected = imageKey === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setImageKey(key)}
                    className={`rounded-lg overflow-hidden border text-left transition-all cursor-pointer ${
                      selected
                        ? 'border-[#1D4ED8] ring-2 ring-[#1D4ED8]/30'
                        : 'border-zinc-200 hover:border-zinc-300'
                    }`}
                  >
                    <img
                      src={preset.src}
                      alt={preset.label}
                      referrerPolicy="no-referrer"
                      className="w-full h-14 object-cover"
                    />
                    <div className="px-2 py-1 text-[11px] font-medium text-zinc-700 truncate">
                      {preset.label}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1.5">
              Description & Included Parts
            </label>
            <textarea
              required
              rows={3}
              maxLength={FIELD_LIMITS.descriptionMax}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="List what is included, wear & tear, size (for lab coats), edition (for textbooks), and campus pickup availability."
              className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-sm font-medium text-zinc-700 bg-zinc-100 rounded-lg hover:bg-zinc-200 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {busy
                ? 'Saving...'
                : editingListing
                  ? 'Save Changes'
                  : 'Publish Material'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
