import express from "express";
import { createServer } from "http";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const server = createServer(app);

  // Private Wounds to Wings source. The feature stays disabled until the
  // content owner explicitly approves public student access in deployment config.
  app.get("/api/wounds-to-wings", async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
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
        },
      );
      if (!response.ok) {
        console.error("Wounds to Wings source request failed with status", response.status);
        return res.status(502).json({ error: "Could not load the approved Wounds to Wings question source." });
      }

      const file = await response.json() as { content?: string; encoding?: string };
      if (file.encoding !== "base64" || typeof file.content !== "string") {
        return res.status(502).json({ error: "Wounds to Wings source returned an unsupported file format." });
      }
      const dataset = JSON.parse(Buffer.from(file.content, "base64").toString("utf8")) as {
        questions?: Array<Record<string, unknown>>;
      };
      const sourceRecords = dataset.questions;
      if (!Array.isArray(sourceRecords) || sourceRecords.length !== 330) {
        return res.status(502).json({ error: "Wounds to Wings source failed its 330-question integrity check." });
      }

      const questions = sourceRecords.map((record) => ({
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
      const valid = questions.every((q) =>
        typeof q.id === "string" && /^WTW-\\d{4}$/.test(q.id) &&
        typeof q.question === "string" && q.question.trim().length > 0 &&
        [q.option_a, q.option_b, q.option_c, q.option_d].every((option) => typeof option === "string" && option.trim().length > 0) &&
        typeof q.correct_answer === "string" && /^[A-D]$/.test(q.correct_answer) &&
        typeof q.explanation === "string" && q.explanation.trim().length > 0 &&
        Array.isArray(q.tags)
      );
      if (!valid) {
        return res.status(502).json({ error: "Wounds to Wings source failed question validation." });
      }
      return res.status(200).json({ questions });
    } catch (error) {
      console.error("Wounds to Wings source unavailable:", error);
      return res.status(502).json({ error: "Wounds to Wings content could not be loaded." });
    }
  });

  // Serve static files from dist/public in production
  const staticPath =
    process.env.NODE_ENV === "production"
      ? path.resolve(__dirname, "public")
      : path.resolve(__dirname, "..", "dist", "public");

  app.use(express.static(staticPath));

  // Handle client-side routing - serve index.html for all routes
  app.get("*", (_req, res) => {
    res.sendFile(path.join(staticPath, "index.html"));
  });

  const port = process.env.PORT || 3000;

  server.listen(port, () => {
    console.log(`Server running on http://localhost:${port}/`);
  });
}

startServer().catch(console.error);
