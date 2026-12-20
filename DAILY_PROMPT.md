# Question-bank maintenance

The legacy question-data pipeline has been retired. Do not regenerate or reintroduce the old files:
- `services/questions/`
- `services/studyRandData.ts`
- `services/fallbackData.ts`
- `services/localQuestions.ts`

Examply practice questions must come from the licensed UnifiedQuestions v2 manifest and validated subject/year packs through `services/icnQuestionApi.ts`. If the v2 manifest or pack is unavailable, the app should show an unavailable state rather than falling back to legacy data.

When updating question content, update and validate the UnifiedQuestions v2 source and its manifest; do not add a second local question loader.
