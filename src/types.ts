import { Timestamp } from 'firebase/firestore';

export type TransactionMode = 'sell' | 'borrow' | 'rent' | 'lend';
export type CampusScope = 'same_college' | 'all_colleges';
export type PriceUnit = 'total' | 'per_week' | 'per_semester' | 'free';
export type ItemCondition = 'Like New' | 'Good' | 'Used - Functional';
export type ListingStatus = 'available' | 'reserved' | 'completed' | 'archived';
export type RequestStatus = 'pending' | 'accepted' | 'declined' | 'returned' | 'completed' | 'cancelled';
export type VerificationMethod = 'pending' | 'google_edu' | 'email_code';
export type ImageKey = 'arduino' | 'lab_coat' | 'books' | 'drafting' | 'hero';

export type MaterialCategory =
  | 'Electronics & Kits'
  | 'Lab Coats & Safety'
  | 'Books & Notes'
  | 'Drafting & Tools'
  | 'Other Gear';

export const MATERIAL_CATEGORIES: MaterialCategory[] = [
  'Electronics & Kits',
  'Lab Coats & Safety',
  'Books & Notes',
  'Drafting & Tools',
  'Other Gear',
];

export const TRANSACTION_MODES: { value: TransactionMode; label: string; shortDesc: string }[] = [
  { value: 'sell', label: 'Sell', shortDesc: 'Transfer ownership permanently' },
  { value: 'borrow', label: 'Borrow', shortDesc: 'Free short-term student share' },
  { value: 'rent', label: 'Rent', shortDesc: 'Weekly or semester fee' },
  { value: 'lend', label: 'Lend', shortDesc: 'Lend with optional deposit' },
];

export const ITEM_CONDITIONS: ItemCondition[] = ['Like New', 'Good', 'Used - Functional'];

export const IMAGE_PRESETS: Record<ImageKey, { label: string; src: string }> = {
  arduino: {
    label: 'Arduino & Electronics Kit',
    src: '/src/assets/images/item_arduino_kit_1795755194864.jpg',
  },
  lab_coat: {
    label: 'Lab Coat & Safety Goggles',
    src: '/src/assets/images/item_lab_coat_1795755194850.jpg',
  },
  books: {
    label: 'Hardcover STEM Textbooks',
    src: '/src/assets/images/item_textbooks_1795755195592.jpg',
  },
  drafting: {
    label: 'Multimeter, Caliper & Drafting Set',
    src: '/src/assets/images/item_drafting_set_1795755195884.jpg',
  },
  hero: {
    label: 'Mixed Semester Project Desk',
    src: '/src/assets/images/hero_campus_gear_1795755194940.jpg',
  },
};

export const HERO_IMAGE_SRC = '/src/assets/images/hero_campus_gear_1795755194940.jpg';

export const FIELD_LIMITS = {
  displayNameMax: 80,
  collegeNameMax: 120,
  collegeDomainMax: 100,
  departmentMax: 80,
  graduationYearMax: 10,
  emailMax: 160,
  titleMin: 3,
  titleMax: 120,
  descriptionMin: 10,
  descriptionMax: 1000,
  semesterUsedMax: 40,
  courseCodeMax: 40,
  proposedTermsMax: 300,
  messageMax: 600,
  meetupSpotMax: 120,
  chatTextMax: 500,
} as const;

export const ACADEMIC_EMAIL_REGEX =
  /^[^@\s]+@[^@\s]+\.(edu|ac\.[a-z]{2,3}|edu\.[a-z]{2,3}|college|university)$/;

export const ACADEMIC_DOMAIN_REGEX =
  /^[a-zA-Z0-9.-]+\.(edu|ac\.[a-z]{2,3}|edu\.[a-z]{2,3}|college|university)$/;

export interface StudentProfile {
  uid: string;
  displayName: string;
  collegeName: string;
  collegeDomain: string;
  collegeVerified: boolean;
  verificationMethod: VerificationMethod;
  department: string;
  graduationYear: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface StudentAccount {
  uid: string;
  authEmail: string;
  collegeEmail: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface EmailVerification {
  uid: string;
  targetEmail: string;
  collegeDomain: string;
  collegeName: string;
  code: string;
  status: 'pending' | 'verified';
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Listing {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerCollege: string;
  ownerCollegeDomain: string;
  ownerVerified: boolean;
  title: string;
  description: string;
  category: MaterialCategory;
  transactionMode: TransactionMode;
  campusScope: CampusScope;
  price: number;
  priceUnit: PriceUnit;
  depositAmount: number;
  durationDays: number;
  condition: ItemCondition;
  semesterUsed: string;
  courseCode: string;
  imageKey: ImageKey;
  status: ListingStatus;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ExchangeRequest {
  id: string;
  listingId: string;
  listingTitle: string;
  transactionMode: TransactionMode;
  ownerId: string;
  ownerName: string;
  ownerCollege: string;
  requesterId: string;
  requesterName: string;
  requesterCollege: string;
  requesterCollegeDomain: string;
  requesterVerified: boolean;
  proposedTerms: string;
  message: string;
  meetupSpot: string;
  status: RequestStatus;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface RequestMessage {
  id: string;
  requestId: string;
  ownerId: string;
  requesterId: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAt: Timestamp;
}
