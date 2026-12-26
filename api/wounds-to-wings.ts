type ApiRequest = { method?: string };
type ApiResponse = {
  status(code: number): ApiResponse;
  json(value: unknown): ApiResponse;
  setHeader(name: string, value: string): void;
};

type SourceRecord = Record<string, unknown>;

export const config = { maxDuration: 20 };

/**
 * Private GitHub is the source of truth. No dataset is bundled in the PWA.
 * This endpoint remains disabled until publication rights are explicitly approved
 * by setting WTW_CONTENT_PUBLICATION_APPROVED=true in the deployment environment.
 */
export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }
  if (process.env.WTW_CONTENT_PUBLICATION_APPROVED !== "true") {
    return res.status(503).json({ error: "Wounds to Wings is awaiting content-publication approval." });
  }

  const token = process.env.WTW_GITHUB_TOKEN;
  if (!token) {
    return res.status(503).json({ error: "Wounds to Wings content source is not configured." });
  }

  try {
    const response = await fetch(
      "https://api.github.com/repos/Magenyi-ux/unifiedquestions-/contents/data/literature_in_english/wounds_to_wings_330_practice.json?ref=main",
      {
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${token}`,
          "X-GitHub-Api-Version": "2022-11-28",
        },
        signal: AbortSignal.timeout(12000),
      },
    );
    if (!response.ok) {
      console.error("Wounds to Wings private source returned status", response.status);
      return res.status(502).json({ error: "Could not load the approved Wounds to Wings question source." });
    }

    const file = await response.json() as { content?: string; encoding?: string };
    if (file.encoding !== "base64" || typeof file.content !== "string") {
      return res.status(502).json({ error: "Wounds to Wings source returned an unsupported file format." });
    }
    const dataset = JSON.parse(Buffer.from(file.content, "base64").toString("utf8")) as {
      questions?: SourceRecord[];
    };
    const records = dataset.questions;
    if (!Array.isArray(records) || records.length !== 330) {
      return res.status(502).json({ error: "Wounds to Wings source failed its 330-question integrity check." });
    }

    const questions = records.map((record) => ({
      id: record.id,
      question: record.question,
      option_a: record.option_a,
      option_b: record.option_b,
      option_c: record.option_c,
      option_d: record.option_d,
      correct_answer: record.correct_answer,
      explanation: record.explanation,
      tags: record.tags,
    }));
    const valid = questions.every((question) =>
      typeof question.id === "string" && /^WTW-\d{4}$/.test(question.id) &&
      typeof question.question === "string" && question.question.trim().length > 0 &&
      [question.option_a, question.option_b, question.option_c, question.option_d]
        .every((option) => typeof option === "string" && option.trim().length > 0) &&
      typeof question.correct_answer === "string" && /^[A-D]$/.test(question.correct_answer) &&
      typeof question.explanation === "string" && question.explanation.trim().length > 0 &&
      Array.isArray(question.tags) && question.tags.every((tag) => typeof tag === "string")
    );
    if (!valid) {
      return res.status(502).json({ error: "Wounds to Wings source failed question validation." });
    }
    const ids = new Set(questions.map((question) => question.id));
    const chapterCounts = new Map<number, number>();
    for (const question of questions) {
      const chapterTags = (question.tags as string[])
        .map((tag) => /^chapter-(\\d{1,2})$/i.exec(tag.trim()))
        .filter((match): match is RegExpExecArray => Boolean(match))
        .map((match) => Number(match[1]))
        .filter((chapter) => Number.isInteger(chapter) && chapter >= 1 && chapter <= 11);
      if (chapterTags.length !== 1) {
        return res.status(502).json({ error: "Wounds to Wings source has an invalid chapter assignment." });
      }
      chapterCounts.set(chapterTags[0], (chapterCounts.get(chapterTags[0]) || 0) + 1);
    }
    const balancedChapterCoverage = Array.from({ length: 11 }, (_, index) => chapterCounts.get(index + 1) === 30).every(Boolean);
    if (ids.size !== 330 || !balancedChapterCoverage) {
      return res.status(502).json({ error: "Wounds to Wings source failed ID or chapter-coverage integrity checks." });
    }
    return res.status(200).json({ questions });
  } catch (error) {
    console.error("Wounds to Wings source unavailable:", error);
    return res.status(502).json({ error: "Wounds to Wings content could not be loaded." });
  }
}
