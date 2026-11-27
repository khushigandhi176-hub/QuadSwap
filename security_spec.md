# Security Specification — QuadSwap

## 1. Data Invariants
1. **Verified Student Gate**: No user may publish a `Listing` or create an `ExchangeRequest` unless `studentProfiles/{uid}.collegeVerified == true` and their `studentAccounts/{uid}.collegeEmail` matches a valid academic domain (`*.edu`, `*.ac.*`, `*.edu.*`, `*.college`, `*.university`).
2. **PII Isolation**: Personal and college email addresses live exclusively in `studentAccounts/{uid}` and `emailVerifications/{uid}`, readable and writable only by `request.auth.uid == uid`.
3. **Same-College Scope Enforcement**: If a `Listing` has `campusScope == 'same_college'`, an `ExchangeRequest` may only be created if the requester's `collegeDomain` equals the listing's `ownerCollegeDomain`.
4. **No Self-Request**: A listing owner cannot create an `ExchangeRequest` on their own listing (`requesterId != ownerId`).
5. **Immutable Identity & Timestamps**: `ownerId`, `requesterId`, `createdAt` cannot be modified after creation; `createdAt == request.time` on create and `updatedAt == request.time` on update.
6. **Terminal State Locking**: Once a `Listing` reaches `completed` or `archived`, or an `ExchangeRequest` reaches `declined`, `returned`, `completed`, or `cancelled`, no client updates are permitted.
7. **Master Gate on Subcollections**: `exchangeRequests/{requestId}/messages/{messageId}` requires the parent `exchangeRequests/{requestId}` to exist, be active (`pending` or `accepted`), and include `request.auth.uid` as either `ownerId` or `requesterId`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing on Listing**: Creating a listing with `ownerId` set to another student's UID.
2. **Unverified Posting**: Creating a listing when `studentProfiles/{uid}.collegeVerified == false`.
3. **Gmail Bypass in Email Verification**: Creating an `emailVerifications/{uid}` doc with `targetEmail: "student@gmail.com"`.
4. **Shadow/Ghost Field Injection**: Creating or updating a listing with an extra undeclared key `isFeatured: true`.
5. **ID Poisoning**: Creating a listing with a 300-character or slash-containing document ID (`../admin`).
6. **PII Snooping**: Reading another student's `studentAccounts/{otherUid}` or `emailVerifications/{otherUid}`.
7. **Blanket Request Scraping**: Listing `exchangeRequests` without a participant filter (`requesterId` or `ownerId`).
8. **Cross-College Bypass**: Creating an `exchangeRequest` with a spoofed `requesterCollegeDomain` on a `same_college` listing.
9. **Requester Self-Approval**: Updating an `exchangeRequest` status from `pending` to `accepted` while authenticated as `requesterId` instead of `ownerId`.
10. **Terminal State Resurrection**: Updating an `exchangeRequest` from `completed` back to `pending`.
11. **Value Poisoning**: Updating a listing's `price` to `-500` or `title` to a 500-character string.
12. **Timestamp Forgery**: Creating a listing with a backdated `createdAt` instead of `request.time`.
