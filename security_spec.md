# KitechPOS Security Specification (Phase 0)

## 1. Data Invariants
1. **Tenant Isolation**: Every business record (`products`, `customers`, `sales`, `saleItems`, `debts`, `payments`, `expenses`, `notifications`, `staffInvites`, `members`) lives under `/businesses/{businessId}/...` and requires active verified membership in `/businesses/{businessId}/members/{request.auth.uid}` (or verified Super Admin status).
2. **Email Verification Mandate**: All reads and writes to business data require `request.auth != null && request.auth.token.email_verified == true`.
3. **Role-Based Access Control (RBAC)**:
   - `super_admin` and `owner`: Full business configuration, staff management, deletes, expenses, reports, POS, debts.
   - `manager`: Products, customers, POS, debts, payments, expenses, reports; cannot delete business or modify owner role.
   - `attendant`: POS sales, recording debt payments, viewing/adding customers, viewing inventory & sales; denied access to expenses, deleting products/customers/debts, and modifying business settings or staff permissions.
4. **Privilege Escalation Guard**: A user creating their own `/businesses/{businessId}/members/{uid}` document can ONLY assign `role == 'owner'` when creating a brand new business where `get(/databases/$(database)/documents/businesses/$(businessId)).data.ownerId == request.auth.uid`, OR accept a verified `staffInvites` role matching their verified email. Users cannot elevate their own `role`.
5. **Debt & Payment Integrity**: Partial debt payments never delete a `Debt` document; `Payment` records are immutable (`allow update, delete: if false` except Super Admin or sample cleanup).
6. **Temporal Integrity**: `createdAt` and `updatedAt` are strictly validated against `request.time`.

## 2. The Dirty Dozen Adversarial Payloads
1. **Unverified Email Spoof**: `{ email: "eedrisoyeniyi@gmail.com", email_verified: false }` trying to read/write `/businesses/biz1/sales/s1` -> `PERMISSION_DENIED`.
2. **Cross-Tenant Read**: Member of `biz1` querying `/businesses/biz2/customers` -> `PERMISSION_DENIED`.
3. **Self-Role Escalation**: Attendant updating `/businesses/biz1/members/{myUid}` with `{ role: "owner" }` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: Creating product with extra ghost field `{ isVerified: true, discountOverride: 999 }` -> `PERMISSION_DENIED`.
5. **ID Poisoning**: Document ID with 200+ invalid chars `/businesses/biz1/products/../../../etc` -> `PERMISSION_DENIED`.
6. **Negative Price / Stock Poisoning**: Creating product with `{ sellingPrice: -500 }` -> `PERMISSION_DENIED`.
7. **Timestamp Forgery**: Creating sale with client-forged `{ createdAt: "2020-01-01T00:00:00Z" }` instead of `request.time` -> `PERMISSION_DENIED`.
8. **Attendant Expense Tampering**: Sales attendant creating `/businesses/biz1/expenses/exp1` -> `PERMISSION_DENIED`.
9. **Attendant Product Deletion**: Sales attendant deleting `/businesses/biz1/products/prod1` -> `PERMISSION_DENIED`.
10. **PII Blanket Listing**: Non-owner authenticated user attempting `list` on `/users` -> `PERMISSION_DENIED`.
11. **Payment Audit Log Alteration**: Manager updating an immutable `/businesses/biz1/payments/pay1` amount -> `PERMISSION_DENIED`.
12. **Terminal State Bypass**: Re-opening a `'Refunded'` sale back to `'Paid'` without owner/admin -> `PERMISSION_DENIED`.
