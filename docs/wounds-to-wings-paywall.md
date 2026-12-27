# Wounds to Wings lifetime paywall implementation

Status: implementation specification; no production deployment.

## Product rules
- Product key: `wounds-to-wings`
- Price: NGN 1,000, one-time payment.
- Entitlement: permanent lifetime access after an authorized admin verifies payment, or grants access manually.
- Free preview: description only. All 11 chapters and all 330 questions are locked until entitled.
- Admins can grant access to a specific authenticated user.
- Preserve all unrelated Examply features.

## Reuse the ICN payment flow
Use the existing ICN manual bank-transfer flow as the product/payment UX reference: show the existing configured transfer instructions, collect sender name and transfer reference, record a pending submission, and have an authorized administrator review the payment before granting access. Do not add a new payment provider or imply that the current ICN flow automatically verifies a bank transfer.

The existing ICN implementation stores a transfer submission and marks it pending; its current code path also performs approval in application code. Before using it for Wounds to Wings, make sure the record and approval are enforced through trusted shared backend authorization and persist across devices. A receipt, reference submission, WhatsApp launch, client-side status, or client role flag is not proof of payment.

## Required trusted flow
1. Authenticated user opens Wounds to Wings and sees the description plus the fixed ₦1,000 one-time offer.
2. User follows the existing ICN bank-transfer instructions and submits sender name/reference. The server stores a pending record linked to the authenticated user; amount and product are fixed by trusted server configuration.
3. An authorized admin independently checks the received funds and approves or rejects the pending payment using a server-authorized operation.
4. Approval atomically and idempotently records the verification decision and grants the `wounds-to-wings` lifetime entitlement. Rejecting or resubmitting never grants access.
5. Client reads entitlement state from the trusted backend. Redirects and client-side flags never unlock content.
6. The same entitlement must be available on Android and PWA for the same signed-in account.

## Admin access and audit
- Reuse ICN's existing admin workflow, but enforce authorization server-side; client-side admin UI checks alone are insufficient.
- Admin actions record actor, target user, reason/reference, timestamp, and approve/reject/grant/revoke decision.
- Manual grants are distinguishable from paid entitlements.
- Revoking a manual grant must not silently revoke an independently verified paid lifetime entitlement.
- Students can only read their own submission and entitlement state.

## Offline and bundle security
The current questions are bundled in the PWA/Android package. UI locking alone is not a security boundary: public clients can extract bundled question data. Before claiming secure paid access, move protected content behind an authorized delivery mechanism or design encrypted offline content with entitlement-gated key release. Offline access after purchase must be explicitly designed and tested.

## Tests required before preview
- Unpaid users see description only and cannot start a chapter/session or retrieve questions through app flows.
- Verified paid users retain lifetime access across restart, reinstall/sign-in, and switching between PWA and Android.
- Admin grant unlocks only the selected user and is audited.
- Non-admin approve/reject/grant/revoke attempts fail server-side.
- Pending/rejected/duplicate submissions do not grant access.
- Duplicate approval requests are idempotent; a record cannot be approved for a different user or product.
- Network loss cannot turn a pending submission into an entitlement.
- Existing JAMB/WAEC/NECO, AI, offline study, and other features remain unchanged.
- Android and PWA preview builds and regression tests pass.

## Release gate
Development branch and preview builds only. Do not merge, deploy production, or change production payment configuration without explicit approval.
