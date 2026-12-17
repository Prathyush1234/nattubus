# Nattubus Firestore Security Specification

## 1. Data Invariants
1. `app_config/schedules` and `app_config/release` contain zero PII and are publicly readable (`get`), while `create` and `update` are strictly restricted to verified Admins (`prathyushkmohan@gmail.com` with `email_verified == true` or `admins/{uid}`).
2. `reports/{reportId}` contains zero PII, enforces strict key allowlisting (`hasOnly`), bounded string lengths, valid `routeId` and `status` enums, and `createdAt == request.time`. `update` and `delete` by non-admins are forbidden.
3. `live_rides/{busId}` contains zero PII, requires `busId == incoming().busId`, Kerala-bounded coordinates (`lat` 8..13, `lng` 74..78), and `updatedAt == request.time`.
4. `admins/{uid}` is readable only by the owning user or an existing admin, and cannot be self-created or modified by non-admins.

## 2. Dirty Dozen Payloads (Expected: PERMISSION_DENIED)
1. Non-admin writing `app_config/schedules`.
2. Non-admin writing `app_config/release` with malicious `apkDownloadUrl`.
3. Spoofed admin email with `email_verified: false`.
4. Shadow field injection (`isAdmin: true`) on `reports/{reportId}`.
5. Shadow field injection (`verified: true`) on `live_rides/{busId}`.
6. Oversized `busName` (>80 chars) on `reports/{reportId}`.
7. Invalid `reportId` containing slashes/junk (>128 chars).
8. Invalid `status` enum (`"hijacked"`) on `reports/{reportId}`.
9. Forged past/future `createdAt` timestamp (`!= request.time`) on `reports/{reportId}`.
10. Out-of-bounds GPS coordinates (`lat: 999`) on `live_rides/{busId}`.
11. Deleting another user's `reports/{reportId}` as a non-admin.
12. Self-assigning `admins/{uid}` document as a standard signed-in user.
