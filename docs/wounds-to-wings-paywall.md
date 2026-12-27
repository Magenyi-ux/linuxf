# Wounds to Wings lifetime paywall implementation

Status: implementation specification; no production deployment.

## Product rules
- Product key: `wounds-to-wings`
- Price: NGN 1,000 (100000 kobo), one-time payment.
- Entitlement: lifetime / no expiry after confirmed payment.
- Free preview: description only. All 11 chapters and all 330 bundled questions stay inaccessible until entitled.
- Admins can grant a manual entitlement to a specific authenticated user.
- Preserve all unrelated Examply features.

## Payment integration discovery
Before wiring checkout, locate and reuse the existing SphereLearn payment initialization and server-side verification/webhook path. Do not invent a client-side trust shortcut or add a second provider. If the existing integration cannot be located or does not support server-side verification, stop and report the blocker instead of deploying a mock.

## Required trusted flow
1. Authenticated client requests a checkout session for product `wounds-to-wings`.
2. Server loads price from trusted configuration (NGN 1000); never trusts a client-supplied amount or user ID.
3. Existing payment provider initializes checkout with a unique reference and authenticated user/product metadata.
4. Provider callback/webhook is verified server-side (signature plus provider-side transaction verification as supported by the existing integration). Verify reference, amount, currency, successful status, and product/user association.
5. Idempotently record payment and lifetime entitlement; duplicate callbacks must not duplicate grants.
6. Client asks server for entitlement state. A redirect or client success flag alone never unlocks content.

## Admin access
- Reuse the existing trusted admin identity/authorization mechanism; never trust a client role flag.
- Admin grant/revoke endpoints enforce admin authorization server-side and write an audit record (actor, target user, reason, timestamp, action).
- Manual grants are distinguishable from paid lifetime entitlements.
- A routine manual-grant revoke must not revoke paid lifetime access. Exceptional paid-entitlement corrections require an explicit audited operation.
- Students can only read their own entitlement/payment status.

## Offline and bundle security
The current questions are bundled in the PWA/Android package. UI locking alone is not a security boundary: public clients can extract bundled question data. Before claiming secure paid access, move protected question content behind an authorized delivery mechanism or use an appropriate encrypted content design with keys released only after verified entitlement. Offline access after purchase must be designed and tested explicitly; do not claim it is secure merely because a screen is hidden.

## Tests required before preview
- Unpaid users see description only and cannot start a chapter/session or retrieve questions.
- Paid verified users retain lifetime access across restart/sign-in.
- Admin grant unlocks only the selected user and is auditable.
- Non-admin grant/revoke attempts fail server-side.
- Invalid signature, wrong amount/currency/reference/user, pending/failed payment, and replayed webhook do not grant access.
- Duplicate valid webhook is idempotent.
- Network loss does not turn an unverified payment into an entitlement.
- Existing JAMB/WAEC/NECO, AI, offline study, and other features remain unchanged.
- Android and PWA preview builds and regression tests pass.

## Release gate
Development branch and preview builds only. Do not merge, deploy production, or change production payment configuration without explicit approval.
