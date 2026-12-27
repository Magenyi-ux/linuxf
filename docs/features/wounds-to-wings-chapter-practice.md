# Examply: Wounds to Wings — JAMB subject practice

**Status:** integration implemented on a feature branch; not production-enabled until content rights are confirmed and CI/build verification succeeds  
**Platform:** PWA first  
**Exam:** JAMB UTME  
**Subject:** Wounds to Wings (a standalone subject entry, not a Literature-in-English section)  
**Default configuration:** Chapter 1; mixed questions; practice/study mode

## Student flow

1. Choose JAMB UTME, then select **Wounds to Wings** as its own subject.
2. Select one or more of the 11 chapters; Chapter 1 (*Reality Check*) is selected by default.
3. Focus is mixed questions. Character, place, and theme filters are out of scope until separately tagged and reviewed against an authoritative source.
4. Choose practice/study mode or test mode.
5. Once the content is approved, start using the existing `PracticeSession` and `Question` model.
6. Preserve study progress through the existing dashboard Study Return flow, including the selected chapters and session identity.
7. Approved question packs should use the existing offline cache and cache invalidation conventions. Do not introduce a parallel quiz engine or backend.

## Data contract and safety gates

- Stable question IDs: `WTW-0001` through `WTW-0330`.
- Chapter assignment must use explicit `chapter-N` tags, never inferred question order.
- Do not load the set into the public question-bank manifest or bundle it in the public PWA. The server-side API reads the source from the private repository and returns HTTP 503 unless `WTW_CONTENT_PUBLICATION_APPROVED=true` is explicitly set.
- The private source token must be stored as the server-side `WTW_GITHUB_TOKEN` environment variable; never expose it as a `VITE_` variable.
- The user confirmed the supplied answer keys are correct. Preserve them as supplied; do not auto-correct answers or rebalance answer letters. The observed answer-letter skew is a review signal, not permission to alter the key.

## Release blockers

1. **Redistribution rights:** confirm permission for public student access, storage, redistribution, and commercial use before setting `WTW_CONTENT_PUBLICATION_APPROVED=true`. Until then, the endpoint intentionally returns HTTP 503 and does not serve the dataset.
2. **Deployment configuration:** add `WTW_GITHUB_TOKEN` as a server-side Vercel environment variable with read-only access to `Magenyi-ux/unifiedquestions-`. Never use a client-exposed `VITE_` variable for this token.
3. **Integration QA:** chapter filtering, mixed questions, study/test modes, scoring, and Study Return metadata are wired. Verify offline resume after the first successful load and run regression tests for existing JAMB/WAEC/NECO flows.
4. **Build verification:** Vercel currently reports build-rate-limit failures, not successful checks. Run type-check, tests, and production build once the build service is available.

The branch does not publish the dataset or change the existing UnifiedQuestions manifest/cache. It is not a production deployment.
