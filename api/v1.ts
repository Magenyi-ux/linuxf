import { timingSafeEqual } from "node:crypto";

type ApiRequest = {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  query: Record<string, string | string[] | undefined>;
};
type ApiResponse = {
  status(code: number): ApiResponse;
  json(body: unknown): void;
  setHeader(name: string, value: string): void;
};

type UsageWindow = { startedAt: number; requests: number };
const usageByClient = new Map<string, UsageWindow>();
const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 60;

function sendError(res: ApiResponse, status: number, code: string, message: string) {
  res.setHeader("Cache-Control", "no-store");
  res.status(status).json({ error: { code, message } });
}

function safeEqual(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

function authorize(req: ApiRequest, res: ApiResponse): boolean {
  const configuredKey = process.env.SPHERELEARN_EDUSTARTUP_API_KEY;
  if (!configuredKey) {
    sendError(res, 503, "api_not_configured", "API credentials have not been configured.");
    return false;
  }
  const rawAuthorization = req.headers.authorization;
  const authorization = Array.isArray(rawAuthorization) ? rawAuthorization[0] ?? "" : rawAuthorization ?? "";
  const supplied = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!supplied || !safeEqual(supplied, configuredKey)) {
    sendError(res, 401, "unauthorized", "A valid bearer API key is required.");
    return false;
  }

  const now = Date.now();
  const current = usageByClient.get("edustartup");
  if (!current || now - current.startedAt >= WINDOW_MS) {
    usageByClient.set("edustartup", { startedAt: now, requests: 1 });
  } else if (current.requests >= MAX_REQUESTS_PER_WINDOW) {
    res.setHeader("Retry-After", String(Math.ceil((WINDOW_MS - (now - current.startedAt)) / 1000)));
    sendError(res, 429, "rate_limit_exceeded", "Request limit exceeded. Retry shortly.");
    return false;
  } else {
    current.requests += 1;
  }
  res.setHeader("X-RateLimit-Limit", String(MAX_REQUESTS_PER_WINDOW));
  res.setHeader(
    "X-RateLimit-Remaining",
    String(Math.max(0, MAX_REQUESTS_PER_WINDOW - (usageByClient.get("edustartup")?.requests ?? 0))),
  );
  return true;
}

function requireLicensingApproval(res: ApiResponse): boolean {
  if (process.env.SPHERELEARN_QUESTION_API_LICENSE_VERIFIED !== "true") {
    sendError(
      res,
      423,
      "licensing_not_verified",
      "Question content is disabled until commercial redistribution rights are verified.",
    );
    return false;
  }
  return true;
}

export default function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return sendError(res, 405, "method_not_allowed", "Only GET requests are supported.");
  }

  const rawPath = req.query.path;
  const route = (Array.isArray(rawPath) ? rawPath.join("/") : rawPath ?? "")
    .replace(/^\/+|\/+$/g, "");

  if (route === "health") {
    return res.status(200).json({
      service: "SphereLearn Question API",
      status: "preview-scaffold",
      questionContentEnabled: process.env.SPHERELEARN_QUESTION_API_LICENSE_VERIFIED === "true",
    });
  }

  if (!["subjects", "questions"].includes(route) && !/^questions\/[^/]+$/.test(route) && route !== "usage") {
    return sendError(res, 404, "not_found", "Unknown API route.");
  }

  if (!authorize(req, res)) return;

  if (route === "usage") {
    const current = usageByClient.get("edustartup");
    return res.status(200).json({
      client: "edustartup",
      windowSeconds: WINDOW_MS / 1000,
      limit: MAX_REQUESTS_PER_WINDOW,
      requestsInCurrentWindow: current ? current.requests : 0,
      note: "Preview-only in-memory counters reset when the server instance restarts; not billing-grade usage records.",
    });
  }

  if (!requireLicensingApproval(res)) return;

  if (route === "questions") {
    const rawLimit = req.query.limit ?? "20";
    const rawOffset = req.query.offset ?? "0";
    const limit = Number(Array.isArray(rawLimit) ? rawLimit[0] : rawLimit);
    const offset = Number(Array.isArray(rawOffset) ? rawOffset[0] : rawOffset);
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
      return sendError(res, 400, "invalid_limit", "limit must be an integer from 1 to 50.");
    }
    if (!Number.isInteger(offset) || offset < 0 || offset > 100_000) {
      return sendError(res, 400, "invalid_offset", "offset must be an integer from 0 to 100000.");
    }
  }

  // Fail closed: no UnifiedQuestions provider or dataset is present in this public app repo.
  return sendError(
    res,
    503,
    "dataset_provider_not_configured",
    "The private UnifiedQuestions provider has not been connected for preview testing.",
  );
}
