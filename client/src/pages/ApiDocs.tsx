import { Link } from "wouter";
import { ArrowLeft, BookOpen, Code2, LockKeyhole, ShieldCheck } from "lucide-react";

const Endpoint = ({
  method,
  path,
  title,
  description,
  auth = true,
}: {
  method: string;
  path: string;
  title: string;
  description: string;
  auth?: boolean;
}) => (
  <section className="rounded-xl border border-border bg-card p-5">
    <div className="flex flex-wrap items-center gap-3">
      <span className="rounded-md bg-primary/10 px-2.5 py-1 font-mono text-xs font-bold text-primary">{method}</span>
      <code className="break-all text-sm font-semibold">{path}</code>
      <span className="ml-auto rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">
        {auth ? "Bearer key required" : "Public"}
      </span>
    </div>
    <h3 className="mt-3 text-base font-semibold">{title}</h3>
    <p className="mt-1 text-sm leading-6 text-muted-foreground">{description}</p>
  </section>
);

function CodeSample({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto rounded-xl border border-border bg-muted/50 p-4 text-xs leading-6">
      <code>{children}</code>
    </pre>
  );
}

export default function ApiDocs() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-5xl px-5 py-10 sm:px-8">
        <Link href="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground transition hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Back to SphereLearn
        </Link>

        <header className="mt-10 border-b border-border pb-8">
          <div className="flex items-center gap-3 text-primary">
            <BookOpen className="h-6 w-6" />
            <span className="text-sm font-semibold uppercase tracking-[0.18em]">Developer documentation</span>
          </div>
          <h1 className="mt-4 text-4xl font-bold tracking-tight sm:text-5xl">SphereLearn Question API</h1>
          <p className="mt-4 max-w-3xl text-base leading-7 text-muted-foreground">
            Preview documentation for approved integrations such as EduStartup. This API scaffold is not yet serving question records.
          </p>
          <div className="mt-5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm leading-6">
            <strong>Preview only — content disabled.</strong> Commercial redistribution rights for the UnifiedQuestions dataset are still awaiting verification, and the private server-side dataset provider is not connected. Do not rely on these endpoints for production workloads.
          </div>
        </header>

        <section className="py-8">
          <h2 className="text-2xl font-semibold">Base URL</h2>
          <p className="mt-2 text-sm text-muted-foreground">Use the host assigned to your approved preview deployment.</p>
          <CodeSample>{'https://YOUR-PREVIEW-HOST/api/v1'}</CodeSample>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            The preview deployment URL may change. Confirm its current state before testing; a queued deployment is not a live endpoint.
          </p>
        </section>

        <section className="space-y-4 py-4">
          <h2 className="text-2xl font-semibold">Endpoints</h2>
          <Endpoint method="GET" path="/health" title="Service health" description="Public status check. Returns the service name, preview scaffold status, and whether the licensing flag is set. This does not prove that questions can be retrieved." auth={false} />
          <Endpoint method="GET" path="/subjects" title="List available subjects" description="Requires a bearer API key. Currently returns an error until licensing approval and a private dataset provider are configured." />
          <Endpoint method="GET" path="/questions?limit=20&offset=0" title="List questions" description="Requires a bearer API key. limit is an integer from 1 to 50 (default 20); offset is an integer from 0 to 100000 (default 0). Question content is currently unavailable." />
          <Endpoint method="GET" path="/questions/:id" title="Get one question" description="Requires a bearer API key. Question content is currently unavailable." />
          <Endpoint method="GET" path="/usage" title="Preview usage counters" description="Requires a bearer API key. Returns temporary in-memory request counts for the current window. These counters reset and are not suitable for billing or contractual reporting." />
        </section>

        <section className="py-8">
          <div className="flex items-center gap-3">
            <LockKeyhole className="h-5 w-5 text-primary" />
            <h2 className="text-2xl font-semibold">Authentication</h2>
          </div>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            Protected endpoints require the server-issued API key in the Authorization header. Keep the key in your backend secret store; never put it in browser code, a mobile app bundle, a public repository, or a URL.
          </p>
          <CodeSample>{'curl -H "Authorization: Bearer $SPHERELEARN_API_KEY" \\\n  "https://YOUR-PREVIEW-HOST/api/v1/questions?limit=20&offset=0"'}</CodeSample>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            The environment variable <code>SPHERELEARN_EDUSTARTUP_API_KEY</code> must be configured on the preview server. If it is absent, protected endpoints return <code>503 api_not_configured</code>; a missing or invalid key returns <code>401 unauthorized</code>.
          </p>
        </section>

        <section className="py-8">
          <div className="flex items-center gap-3">
            <Code2 className="h-5 w-5 text-primary" />
            <h2 className="text-2xl font-semibold">Responses and errors</h2>
          </div>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">Errors use a JSON envelope:</p>
          <CodeSample>{'{\n  "error": {\n    "code": "dataset_provider_not_configured",\n    "message": "The private UnifiedQuestions provider has not been connected for preview testing."\n  }\n}'}</CodeSample>
          <div className="mt-4 overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="bg-muted/60"><tr><th className="p-3 font-semibold">HTTP status</th><th className="p-3 font-semibold">Meaning</th></tr></thead>
              <tbody className="divide-y divide-border">
                <tr><td className="p-3 font-mono">200</td><td className="p-3">Health or preview usage request succeeded.</td></tr>
                <tr><td className="p-3 font-mono">400</td><td className="p-3">Invalid pagination values.</td></tr>
                <tr><td className="p-3 font-mono">401</td><td className="p-3">Bearer key is missing or invalid.</td></tr>
                <tr><td className="p-3 font-mono">423</td><td className="p-3">Licensing approval has not been verified.</td></tr>
                <tr><td className="p-3 font-mono">429</td><td className="p-3">Preview request limit reached; check the Retry-After header.</td></tr>
                <tr><td className="p-3 font-mono">503</td><td className="p-3">Credentials or private dataset provider are not configured.</td></tr>
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            The current scaffold limits protected requests to 60 per minute per configured client in memory. Rate-limit headers include <code>X-RateLimit-Limit</code> and <code>X-RateLimit-Remaining</code>. These in-memory controls are preliminary and do not provide durable usage accounting.
          </p>
        </section>

        <section className="my-8 rounded-xl border border-border p-5">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-5 w-5 text-primary" />
            <h2 className="text-xl font-semibold">Before production use</h2>
          </div>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-6 text-muted-foreground">
            <li>Verify written commercial redistribution and API sublicensing rights, including answers, explanations, and media.</li>
            <li>Connect and review the dataset through private server-side storage only.</li>
            <li>Implement durable per-client quotas, usage records, key rotation, monitoring, and integration tests.</li>
            <li>Obtain explicit approval before production deployment or any paid service is enabled.</li>
          </ul>
        </section>

        <footer className="border-t border-border py-6 text-sm text-muted-foreground">
          SphereLearn · API documentation · Preview scaffold, subject to change
        </footer>
      </div>
    </main>
  );
}
