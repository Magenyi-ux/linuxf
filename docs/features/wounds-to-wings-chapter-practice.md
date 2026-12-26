# Examply: Wounds to Wings Chapter Practice

**Status:** implementation staging / not production enabled  
**Target:** PWA first; Android is a later phase  
**Default configuration:** chapter selection; Chapter 1; mixed questions; study mode

## Student flow

1. Open the Literature-in-English book-practice entry for *Wounds to Wings*.
2. Select one chapter or multiple chapters (1–11). Chapter 1 is selected by default.
3. Choose a focus. The initial release supports **Mixed questions** only. Character, place, and theme filters must remain unavailable until those categories have been explicitly tagged and reviewed against an authoritative source.
4. Select Study mode (default) or Test mode.
5. Start a session using the existing `PracticeSession` component and `Question` type. Study mode reveals explanations after answering; test mode follows the existing test behaviour.
6. Resume from the existing dashboard Study Return card with the same book, selected chapters, mode, question position, and answers restored.

## Data contract

- Stable question IDs: `WTW-0001` through `WTW-0330`.
- Chapter assignment comes from explicit `chapter-N` tags in the normalized practice dataset; do not infer chapter from question order.
- Preserve question wording, options, answer key, and explanations as provided. Never auto-correct the answer key or rebalance answer letters.
- Use the existing Examply `Question` interface and `PracticeSession`; do not create a second quiz engine or a new backend table.
- Do not expose the dataset through the public question-bank manifest or ship it in the public PWA bundle while release blockers remain open.

## Release blockers

1. **Answer verification:** all 330 answers and explanations need manual verification against the authoritative book or a trusted answer key. The current audit reports that option B is marked correct 240/330 times (72.7%), which requires review, not automatic changes.
2. **Redistribution rights:** identify the rights holder and record explicit permission for modification, storage, redistribution, and commercial use.
3. **Content coverage:** character, place, and theme categories must be sourced and reviewed before those filters are advertised. Current chapter tags alone do not establish those categories.
4. **QA:** run type-check/build and test chapter-only and multi-chapter selection, stable IDs, answer scoring, offline use after an approved pack has been cached, session resume, and regression checks for existing JAMB/WAEC/NECO flows.

## Current implementation scope

The accompanying service adapter filters explicitly tagged chapter records and maps them to the existing `Question` model. It does not embed or publish the book dataset. UI activation and production data registration remain gated on the blockers above.
