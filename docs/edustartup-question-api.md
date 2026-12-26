# SphereLearn Question API — EduStartup preview

## Status and availability

This is preview/testing documentation for the API scaffold. It is not a production service and is not yet capable of returning question records. A Vercel deployment must reach the `READY` state before its health endpoint can be tested. Preview URLs may change between deployments.

The UnifiedQuestions dataset is not copied into this repository. Commercial redistribution and API sublicensing rights have not yet been verified, and no private server-side dataset provider is connected. Question endpoints intentionally fail closed.

## Base URL

Use the host assigned to the approved preview deployment:

```text
https://YOUR-PREVIEW-HOST/api/v1
```

## Endpoints

| Method | Path | Authentication | Current behaviour |
| --- | --- | --- | --- |
| GET | `/health` | None | Returns service name, `preview-scaffold` status, and whether the licensing flag is set. It does not verify dataset connectivity. |
| GET | `/subjects` | Bearer key | Returns an error until licensing approval and a private dataset provider are configured. |
| GET | `/questions?limit=20&offset=0` | Bearer key | Validates pagination, then returns an error because no provider is connected. |
| GET | `/questions/:id` | Bearer key | Returns an error because no provider is connected. |
| GET | `/usage` | Bearer key | Returns preview-only in-memory counters; not suitable for billing or contractual reporting. |

### Pagination

- `limit`: integer from 1 to 50; default `20`.
- `offset`: integer from 0 to 100000; default `0`.

## Authentication

Protected endpoints require a server-issued API key in the `Authorization` header:

```bash
curl -H "Authorization: Bearer $SPHERELEARN_API_KEY" "https://YOUR-PREVIEW-HOST/api/v1/questions?limit=20&offset=0"
```

Configure `SPHERELEARN_EDUSTARTUP_API_KEY` only in the preview server environment. Never place it in frontend code, mobile bundles, a public repository, or a URL. If the key is not configured, the API returns `503 api_not_configured`; a missing or invalid key returns `401 unauthorized`.

## Error format

```json
{
  "error": {
    "code": "dataset_provider_not_configured",
    "message": "The private UnifiedQuestions provider has not been connected for preview testing."
  }
}
```

| HTTP status | Code / meaning |
| --- | --- |
| 200 | Health or preview usage request succeeded. |
| 400 | `invalid_limit` or `invalid_offset`. |
| 401 | `unauthorized`. |
| 404 | `not_found`. |
| 405 | `method_not_allowed`; only GET is supported. |
| 423 | `licensing_not_verified`; licensing flag is not `true`. |
| 429 | `rate_limit_exceeded`; retry after the `Retry-After` duration. |
| 503 | `api_not_configured` or `dataset_provider_not_configured`. |

The current scaffold uses a 60-requests-per-minute in-memory limit for protected requests and exposes `X-RateLimit-Limit` and `X-RateLimit-Remaining` headers. This is preliminary throttling only. Counters reset when a server instance restarts and are not durable or billing-grade.

## Preview environment variables

- `SPHERELEARN_EDUSTARTUP_API_KEY`: high-entropy secret configured only on the preview server.
- `SPHERELEARN_QUESTION_API_LICENSE_VERIFIED`: must remain unset or `false` until commercial redistribution rights are documented and approved.

Even if the licensing flag is `true`, content endpoints remain unavailable until a private server-side provider is reviewed and connected. Do not put the CSV, question packs, or service-role credentials in this repository or in client assets.

## Before production use

1. Verify the seller's licence and third-party rights for commercial API redistribution, including answer keys, explanations, and images.
2. Record the approved scope, customer, duration, permitted uses, rate/volume caps, and termination/deletion terms.
3. Connect the dataset from private server-side storage without adding it to Git or a public static path.
4. Add durable per-client usage records and enforce per-client quotas before any paid or production rollout.
5. Test authentication, invalid keys, throttling, query validation, access isolation, disabled-by-default licensing, and that build artifacts contain no dataset or secrets.
6. Add key rotation, monitoring, request IDs, and allowlisted CORS only if a browser-based integration is needed.
7. Deploy to preview/testing first. Production deployment and paid services require separate explicit approval.

## Implementation files

- `api/v1.ts`: Vercel serverless API handler.
- `server/questionApi.ts`: Express route implementation for local/server runtime.
- `vercel.json`: routes API paths to the serverless handler.
- `client/src/pages/ApiDocs.tsx`: website documentation page at `/api-docs`.
- `client/src/App.tsx`: registers the documentation route.

The current counters are in-memory and reset on restart. Do not use them for invoices or contractual usage reports.
