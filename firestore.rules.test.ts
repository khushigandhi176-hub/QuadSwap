/**
 * Phase 0 Payload-First Security TDD specification runner.
 * Validates the Dirty Dozen adversarial payloads against the Firestore rules contract.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  operation: 'create' | 'update' | 'get' | 'list';
  payload: Record<string, unknown>;
  expectedOutcome: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Identity Spoofing on Listing',
    collection: 'listings',
    operation: 'create',
    payload: { ownerId: 'other_student_uid', title: 'Arduino Kit' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified Student Posting',
    collection: 'listings',
    operation: 'create',
    payload: { ownerVerified: false, title: 'Lab Coat Size M' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Non-Academic Domain in Email Verification',
    collection: 'emailVerifications',
    operation: 'create',
    payload: { targetEmail: 'hacker@gmail.com', code: '123456' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow Ghost Field Injection',
    collection: 'listings',
    operation: 'create',
    payload: { title: 'Physics Book', isFeatured: true },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'ID Poisoning via Oversized Document ID',
    collection: 'listings',
    operation: 'create',
    payload: { id: 'x'.repeat(200) },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'PII Snooping on Student Account',
    collection: 'studentAccounts',
    operation: 'get',
    payload: { targetUid: 'victim_uid' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Blanket Request Scraping',
    collection: 'exchangeRequests',
    operation: 'list',
    payload: { filter: 'none' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Cross-College Scope Bypass',
    collection: 'exchangeRequests',
    operation: 'create',
    payload: { requesterCollegeDomain: 'other.edu', campusScope: 'same_college' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Requester Self-Approval',
    collection: 'exchangeRequests',
    operation: 'update',
    payload: { status: 'accepted', actorRole: 'requester' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Terminal State Resurrection',
    collection: 'exchangeRequests',
    operation: 'update',
    payload: { fromStatus: 'completed', status: 'pending' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Negative Price Value Poisoning',
    collection: 'listings',
    operation: 'update',
    payload: { price: -100 },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Client Timestamp Forgery',
    collection: 'listings',
    operation: 'create',
    payload: { createdAt: '1999-01-01T00:00:00Z' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
];
