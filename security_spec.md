# MediStock AI — Firestore Security Specification

## 1. Data Invariants
1. Every document in `medicines`, `sales`, `orders`, and `stock_movements` MUST belong to a verified authenticated user (`request.auth.uid == resource.data.ownerId`) with `request.auth.token.email_verified == true`.
2. Pharmacy owner PII (`users/{userId}`) is strictly readable and writable only by `userId == request.auth.uid`.
3. `ownerId` and `createdAt` are immutable after creation; `createdAt` on create and `updatedAt` on update MUST equal `request.time`.
4. Medicine quantities (`quantity`, `minStockLevel`) MUST be non-negative integers; `unitPrice` MUST be a non-negative number.
5. `sales` records are append-only: `quantitySold > 0`, `medicineId` MUST exist and belong to `request.auth.uid`, and `sales` cannot be updated or deleted.
6. `orders` enforce a strict state machine: initial creation MUST have `status == 'pending_approval'`; transitions are allowed only from `pending_approval` -> `ordered` | `rejected`, and `ordered` -> `delivered`. Terminal states (`delivered`, `rejected`) cannot be mutated.
7. `stock_movements` are append-only audit entries referencing an existing `medicineId` owned by the caller.
8. Every `allow list` query evaluates `resource.data.ownerId == request.auth.uid` without delegating query security to the client.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated read/write** on `/medicines/med1` -> `PERMISSION_DENIED`.
2. **Unverified email write** (`email_verified: false`) creating `/medicines/med1` -> `PERMISSION_DENIED`.
3. **Cross-tenant owner spoofing** (`ownerId: "victim-uid"`) creating `/medicines/med1` -> `PERMISSION_DENIED`.
4. **Shadow/ghost field injection** (`isVerified: true`) on `/medicines/med1` create -> `PERMISSION_DENIED`.
5. **ID poisoning** (`/medicines/bad$id!...` or 200-char ID) -> `PERMISSION_DENIED`.
6. **Negative stock quantity** (`quantity: -5`) on `/medicines/med1` -> `PERMISSION_DENIED`.
7. **Immutable ownerId reassignment** during `/medicines/med1` update -> `PERMISSION_DENIED`.
8. **Forged timestamp** (`createdAt` != `request.time`) on create -> `PERMISSION_DENIED`.
9. **Unauthorized order auto-approval bypass** creating `/orders/ord1` with `status: "ordered"` directly -> `PERMISSION_DENIED`.
10. **Terminal state mutation** updating an order from `delivered` or `rejected` back to `pending_approval` -> `PERMISSION_DENIED`.
11. **PII cross-user read** reading `/users/other-uid` -> `PERMISSION_DENIED`.
12. **Blanket list query** listing `/medicines` without `ownerId == request.auth.uid` -> `PERMISSION_DENIED`.
