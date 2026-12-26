# SphereLearn Question API — EduStartup preview

## Status

Preview scaffold only. No question records are loaded or returned. The 64,400-record UnifiedQuestions dataset remains private and is not copied into this repository. Commercial redistribution rights have not yet been verified.

## Routes

- `GET /api/v1/health` — public service status only; contains no dataset metadata.
- `GET /api/v1/subjects` — bearer-key protected; fail-closed until rights are verified and a private provider is connected.
- `GET /api/v1/questions?subject=...&examYear=...&limit=20&offset=0` — bearer-key protected; accepts limits from 1–50 and offsets from 0–100000; question content is not served by this scaffold.
- `GET /api/v1/questions/:id` — bearer-key protected; question content is not served by this scaffold.
- `GET /api/v1/usage` — bearer-key protected; preview-only in-memory request counters, not billing-grade analytics.

## Preview environment variables

- `SPHERELEARN_EDUSTARTUP_API_KEY`: a high-entropy secret set only in the preview server environment. Never place it in frontend code or commit it.
- `SPHERELEARN_QUESTION_API_LICENSE_VERIFIED`: must remain unset or `false` until the dataset's commercial redistribution rights are documented and approved.

Even if the licensing flag is set to `true`, content endpoints remain unavailable until a private, server-side UnifiedQuestions provider is reviewed and connected. Do not put the CSV, question packs, or service-role credentials in this repository or in client assets.

## Before enabling content

1. Verify the seller's licence and third-party rights for commercial API redistribution, including answer keys, explanations, and images.
2. Record the approved scope, customer (EduStartup), duration, permitted uses, rate/volume caps, and termination/deletion terms.
3. Connect the dataset from private server-side storage without adding it to Git or a public static path.
4. Add durable per-client usage records and enforce per-client quotas before any paid or production rollout.
5. Test authentication, invalid keys, throttling, query validation, access isolation, disabled-by-default licensing, and that build artifacts contain no dataset or secrets.
6. Deploy only to preview/testing after explicit review. Production and paid services are out of scope without separate approval.

## Important limitations

The current counters are in-memory and reset on restart. They must not be used for invoices or contractual usage reports. API-key rotation, multiple clients, persistent usage, request IDs, monitoring, and allowlisted CORS for any browser client remain future work.
