# Examply: Wounds to Wings — JAMB subject practice

**Status:** staged on a feature branch; not production-enabled  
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
- Do not load the unverified set into the public question-bank manifest or bundle it in the public PWA.
- Do not auto-correct answers or rebalance answer letters.

## Release blockers

1. **Answer verification:** all 330 answers and explanations require review against the authoritative book or a trusted key. The audit found option B marked correct 240/330 times (72.7%); this must be checked, not automatically changed.
2. **Redistribution rights:** record permission for modification, storage, redistribution, and commercial use.
3. **Integration QA:** wire the approved content source into the adapter, add a persistent session identity and selected-chapter metadata to Study Return, verify offline caching after explicit approval, and test chapter-only/multi-chapter selection, scoring, resume, and existing JAMB/WAEC/NECO regressions.
4. **Build verification:** run the repository's type-check, tests, and production build after the integration is complete.

The subject-selection and configuration UI are staged, but starting a session remains blocked until the content is approved. This branch is not a production deployment.
