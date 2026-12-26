import type { Express, Request, Response, NextFunction } from "express";
import { timingSafeEqual } from "node:crypto";

type UsageWindow = { startedAt: number; requests: number };
const usageByKey = new Map<string, UsageWindow>();
const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 60;

const jsonError = (res: Response, status: number, code: string, message: string) =>
  res.status(status).json({ error: { code, message } });

function constantTimeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

function authenticate(req: Request, res: Response, next: NextFunction) {
  const configuredKey = process.env.SPHERELEARN_EDUSTARTUP_API_KEY;
  if (!configuredKey) {
    return jsonError(res, 503, "api_not_configured", "API credentials have not been configured.");
  }

  const authorization = req.header("authorization") ?? "";
  const supplied = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!supplied || !constantTimeEqual(supplied, configuredKey)) {
    return jsonError(res, 401, "unauthorized", "A valid bearer API key is required.");
  }

  const now = Date.now();
  const current = usageByKey.get("edustartup");
  if (!current || now - current.startedAt >= WINDOW_MS) {
    usageByKey.set("edustartup", { startedAt: now, requests: 1 });
  } else if (current.requests >= MAX_REQUESTS_PER_WINDOW) {
    res.setHeader("Retry-After", String(Math.ceil((WINDOW_MS - (now - current.startedAt)) / 1000)));
    return jsonError(res, 429, "rate_limit_exceeded", "Request limit exceeded. Retry shortly.");
  } else {
    current.requests += 1;
  }

  res.setHeader("X-RateLimit-Limit", String(MAX_REQUESTS_PER_WINDOW));
  res.setHeader(
    "X-RateLimit-Remaining",
    String(Math.max(0, MAX_REQUESTS_PER_WINDOW - (usageByKey.get("edustartup")?.requests ?? 0))),
  );
  next();
}

function requireLicensingApproval(_req: Request, res: Response, next: NextFunction) {
  if (process.env.SPHERELEARN_QUESTION_API_LICENSE_VERIFIED !== "true") {
    return jsonError(
      res,
      423,
      "licensing_not_verified",
      "Question content is disabled until commercial redistribution rights are verified.",
    );
  }
  next();
}

function datasetNotConfigured(_req: Request, res: Response) {
  // Intentionally fail closed: no question dataset is loaded into this public app repository.
  return jsonError(
    res,
    503,
    "dataset_provider_not_configured",
    "The private UnifiedQuestions provider has not been connected for preview testing.",
  );
}

export function registerQuestionApi(app: Express) {
  app.get("/api/v1/health", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({
      service: "SphereLearn Question API",
      status: "preview-scaffold",
      questionContentEnabled: process.env.SPHERELEARN_QUESTION_API_LICENSE_VERIFIED === "true",
    });
  });

  app.get(
    "/api/v1/subjects",
    authenticate,
    requireLicensingApproval,
    datasetNotConfigured,
  );

  app.get(
    "/api/v1/questions",
    authenticate,
    requireLicensingApproval,
    (req, res) => {
      const rawLimit = Number(req.query.limit ?? 20);
      if (!Number.isInteger(rawLimit) || rawLimit < 1 || rawLimit > 50) {
        return jsonError(res, 400, "invalid_limit", "limit must be an integer from 1 to 50.");
      }
      const rawOffset = Number(req.query.offset ?? 0);
      if (!Number.isInteger(rawOffset) || rawOffset < 0 || rawOffset > 100_000) {
        return jsonError(res, 400, "invalid_offset", "offset must be an integer from 0 to 100000.");
      }
      return datasetNotConfigured(req, res);
    },
  );

  app.get("/api/v1/questions/:id", authenticate, requireLicensingApproval, datasetNotConfigured);

  app.get("/api/v1/usage", authenticate, (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const current = usageByKey.get("edustartup");
    res.json({
      client: "edustartup",
      windowSeconds: WINDOW_MS / 1000,
      limit: MAX_REQUESTS_PER_WINDOW,
      requestsInCurrentWindow: current ? current.requests : 0,
      note: "Preview-only in-memory counters reset when the server restarts; not billing-grade usage records.",
    });
  });
}
