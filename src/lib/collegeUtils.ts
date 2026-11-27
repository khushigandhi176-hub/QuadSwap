import {
  ACADEMIC_DOMAIN_REGEX,
  ACADEMIC_EMAIL_REGEX,
  Listing,
  MaterialCategory,
  ImageKey,
  TransactionMode,
} from '../types';

const KNOWN_COLLEGE_NAMES: Record<string, string> = {
  'mit.edu': 'Massachusetts Institute of Technology',
  'stanford.edu': 'Stanford University',
  'berkeley.edu': 'UC Berkeley',
  'harvard.edu': 'Harvard University',
  'caltech.edu': 'Caltech',
  'cmu.edu': 'Carnegie Mellon University',
  'gatech.edu': 'Georgia Tech',
  'umich.edu': 'University of Michigan',
  'utexas.edu': 'UT Austin',
  'cornell.edu': 'Cornell University',
  'iitb.ac.in': 'IIT Bombay',
  'iitd.ac.in': 'IIT Delhi',
  'iitm.ac.in': 'IIT Madras',
  'iitk.ac.in': 'IIT Kanpur',
  'bits-pilani.ac.in': 'BITS Pilani',
  'ox.ac.uk': 'University of Oxford',
  'cam.ac.uk': 'University of Cambridge',
  'imperial.ac.uk': 'Imperial College London',
};

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isAcademicEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return ACADEMIC_EMAIL_REGEX.test(normalizeEmail(email));
}

export function extractDomain(email: string): string {
  const normalized = normalizeEmail(email);
  const parts = normalized.split('@');
  return parts.length === 2 ? parts[1] : '';
}

export function isAcademicDomain(domain: string): boolean {
  return ACADEMIC_DOMAIN_REGEX.test(domain.trim().toLowerCase());
}

export function inferCollegeNameFromDomain(domain: string): string {
  const clean = domain.trim().toLowerCase();
  if (KNOWN_COLLEGE_NAMES[clean]) {
    return KNOWN_COLLEGE_NAMES[clean];
  }
  const segments = clean.split('.');
  const root = segments[0] || clean;
  const cleaned = root.replace(/[-_]/g, ' ').trim();
  if (!cleaned) return 'Verified College';
  if (cleaned.length <= 4) {
    return `${cleaned.toUpperCase()} Campus`;
  }
  return (
    cleaned
      .split(' ')
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ') + ' College'
  );
}

export function defaultImageKeyForCategory(category: MaterialCategory): ImageKey {
  switch (category) {
    case 'Electronics & Kits':
      return 'arduino';
    case 'Lab Coats & Safety':
      return 'lab_coat';
    case 'Books & Notes':
      return 'books';
    case 'Drafting & Tools':
      return 'drafting';
    default:
      return 'hero';
  }
}

export function formatTransactionLabel(mode: TransactionMode): string {
  switch (mode) {
    case 'sell':
      return 'For Sale';
    case 'borrow':
      return 'Borrow Free';
    case 'rent':
      return 'For Rent';
    case 'lend':
      return 'Open to Lend';
  }
}

export function formatListingPrice(listing: Pick<Listing, 'transactionMode' | 'price' | 'priceUnit' | 'depositAmount' | 'durationDays'>): string {
  if (listing.transactionMode === 'borrow' || listing.priceUnit === 'free' || listing.price === 0) {
    if (listing.depositAmount > 0) {
      return `Free · $${listing.depositAmount} deposit`;
    }
    return listing.durationDays > 0 ? `Free · ${listing.durationDays}d` : 'Free Borrow';
  }
  if (listing.transactionMode === 'rent') {
    const unitLabel = listing.priceUnit === 'per_semester' ? '/ sem' : '/ wk';
    return `$${listing.price} ${unitLabel}`;
  }
  if (listing.transactionMode === 'lend') {
    return listing.depositAmount > 0
      ? `$${listing.depositAmount} refundable deposit`
      : listing.durationDays > 0
        ? `Lend · ${listing.durationDays}d`
        : 'Free Lend';
  }
  return `$${listing.price}`;
}

export function generateSixDigitCode(): string {
  const num = Math.floor(100000 + Math.random() * 900000);
  return String(num);
}
