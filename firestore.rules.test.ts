/**
 * Security Rule Verification Harness for MediStock AI ("Dirty Dozen" Payloads)
 * Documents adversarial payloads expected to return PERMISSION_DENIED under firestore.rules.
 */

export interface AdversarialCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update';
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const dirtyDozenCases: AdversarialCase[] = [
  {
    id: 1,
    name: 'Unauthenticated read on medicine batch',
    operation: 'get',
    path: 'medicines/med_001',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified email creating medicine batch',
    operation: 'create',
    path: 'medicines/med_002',
    auth: { uid: 'owner_1', email_verified: false },
    payload: { ownerId: 'owner_1', name: 'Paracetamol 500mg' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Cross-tenant owner spoofing on medicine creation',
    operation: 'create',
    path: 'medicines/med_003',
    auth: { uid: 'attacker_uid', email_verified: true },
    payload: { ownerId: 'victim_uid', name: 'Amoxicillin 500mg' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow/ghost field injection (isVerified)',
    operation: 'create',
    path: 'medicines/med_004',
    auth: { uid: 'owner_1', email_verified: true },
    payload: { ownerId: 'owner_1', name: 'Ibuprofen', isVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Document ID poisoning with invalid characters',
    operation: 'create',
    path: 'medicines/invalid$id!@#',
    auth: { uid: 'owner_1', email_verified: true },
    payload: { ownerId: 'owner_1', name: 'Cetirizine' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Negative stock quantity injection',
    operation: 'create',
    path: 'medicines/med_006',
    auth: { uid: 'owner_1', email_verified: true },
    payload: { ownerId: 'owner_1', quantity: -5 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Immutable ownerId reassignment on update',
    operation: 'update',
    path: 'medicines/med_001',
    auth: { uid: 'owner_1', email_verified: true },
    payload: { ownerId: 'other_owner' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Client-forged createdAt timestamp instead of server request.time',
    operation: 'create',
    path: 'medicines/med_008',
    auth: { uid: 'owner_1', email_verified: true },
    payload: { ownerId: 'owner_1', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Auto-approved supplier order bypass on create',
    operation: 'create',
    path: 'orders/ord_009',
    auth: { uid: 'owner_1', email_verified: true },
    payload: { ownerId: 'owner_1', status: 'ordered' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Terminal state mutation on delivered/rejected order',
    operation: 'update',
    path: 'orders/ord_delivered',
    auth: { uid: 'owner_1', email_verified: true },
    payload: { status: 'pending_approval' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Cross-user PII profile read',
    operation: 'get',
    path: 'users/other_owner_uid',
    auth: { uid: 'owner_1', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Unfiltered list query across other owners medicines',
    operation: 'list',
    path: 'medicines',
    auth: { uid: 'owner_1', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
];
