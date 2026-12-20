import { timingSafeEqual } from "node:crypto";

type ApiRequest = { method?: string; headers: Record<string, string | string[] | undefined> };
type ApiResponse = {
  status(code: number): ApiResponse;
  json(value: unknown): ApiResponse;
  setHeader(name: string, value: string): void;
};

const KV_KEY = "examply_question_bank_cache_epoch";

async function kvCommand<T>(url: string, token: string, command: (string | number)[]): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(command),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`KV request failed with status ${response.status}`);
  const payload = await response.json() as { result?: T; error?: string };
  if (payload.error) throw new Error(payload.error);
  return payload.result as T;
}

async function requireAdmin(accessToken: string): Promise<boolean> {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey || !accessToken) return false;

  const userResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { apikey: serviceKey, Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(8000),
  });
  if (!userResponse.ok) return false;
  const user = await userResponse.json() as { id?: string };
  if (!user.id) return false;

  const profileUrl = new URL(`${supabaseUrl}/rest/v1/profiles`);
  profileUrl.searchParams.set("select", "role");
  profileUrl.searchParams.set("id", `eq.${user.id}`);
  const profileResponse = await fetch(profileUrl, {
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
    signal: AbortSignal.timeout(8000),
  });
  if (!profileResponse.ok) return false;
  const profiles = await profileResponse.json() as Array<{ role?: string }>;
  return profiles.some((profile) => profile.role?.toUpperCase() === "ADMIN");
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("Vary", "Authorization");

  if (req.method !== "GET" && req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const kvUrl = process.env.KV_REST_API_URL;
  const kvToken = process.env.KV_REST_API_TOKEN;
  if (!kvUrl || !kvToken) {
    return res.status(503).json({ error: "Question cache control is not configured" });
  }

  try {
    if (req.method === "GET") {
      const raw = await kvCommand<string | number | null>(kvUrl, kvToken, ["GET", KV_KEY]);
      const epoch = Number(raw ?? 1);
      return res.status(200).json({ epoch: Number.isSafeInteger(epoch) && epoch > 0 ? epoch : 1 });
    }

    const header = req.headers.authorization;
    if (!header || Array.isArray(header) || !header.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Admin authentication required" });
    }
    const accessToken = header.slice("Bearer ".length).trim();
    if (!await requireAdmin(accessToken)) {
      return res.status(403).json({ error: "Only administrators can reset question caches" });
    }

    const epoch = await kvCommand<number>(kvUrl, kvToken, ["INCR", KV_KEY]);
    return res.status(200).json({ ok: true, epoch });
  } catch (error) {
    console.error("Question cache control failed:", error);
    return res.status(500).json({ error: "Could not update question cache control" });
  }
}
