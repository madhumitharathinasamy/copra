export default function HomePage() {
  const isConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 py-16">
      <div className="rounded-2xl border border-stone-200 bg-white p-8 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700">
          CocoShell Pro · Phase 1
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-stone-900">
          Copra Workspace
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-stone-600">
          Base Next.js App Router structure initialized with public Supabase
          anon-key configuration and strict profile approval RLS policies in{" "}
          <code className="rounded bg-stone-100 px-1.5 py-0.5 text-xs font-mono text-stone-800">
            db/schema.sql
          </code>
          .
        </p>

        <div className="mt-6 rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm">
          <div className="flex items-center justify-between">
            <span className="font-medium text-stone-700">
              Supabase Public Env
            </span>
            <span
              className={
                isConfigured
                  ? "rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800"
                  : "rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800"
              }
            >
              {isConfigured ? "Configured" : "Pending .env.local"}
            </span>
          </div>
          <p className="mt-2 text-xs text-stone-500">
            New signups default to <code>status = &apos;pending&apos;</code>{" "}
            and <code>role = NULL</code> until approved by an admin.
          </p>
        </div>
      </div>
    </main>
  );
}
