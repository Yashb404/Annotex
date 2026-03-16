import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col justify-center px-6 py-10 md:px-10">
      <section className="card relative overflow-hidden rounded-4xl p-8 md:p-12">
        <div className="pointer-events-none absolute -left-20 top-10 h-64 w-64 rounded-full bg-black/6 blur-3xl" />
        <div className="pointer-events-none absolute -right-20 bottom-0 h-56 w-56 rounded-full bg-white/70 blur-3xl" />

        <div className="relative space-y-8">
          <p className="eyebrow text-xs text-muted">Annotex prototype</p>
          <div className="max-w-4xl space-y-4">
            <h1 className="font-mono text-4xl font-semibold tracking-[-0.05em] md:text-6xl">
              Black-and-white MVP shell for auth, dashboard, and task operations.
            </h1>
            <p className="max-w-2xl text-sm leading-7 text-muted md:text-base">
              This build is optimized for immediate demos. You can walk through login/register screens and open a protected
              dashboard shell with realistic layout blocks.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <article className="rounded-[1.25rem] border border-black/10 bg-white/80 p-4">
              <p className="eyebrow text-[11px] text-muted">Flow</p>
              <p className="mt-2 text-2xl font-semibold">Auth -&gt; Shell</p>
            </article>
            <article className="rounded-[1.25rem] border border-black/10 bg-white/80 p-4">
              <p className="eyebrow text-[11px] text-muted">Theme</p>
              <p className="mt-2 text-2xl font-semibold">Monochrome UI</p>
            </article>
            <article className="rounded-[1.25rem] border border-black/10 bg-white/80 p-4">
              <p className="eyebrow text-[11px] text-muted">Mode</p>
              <p className="mt-2 text-2xl font-semibold">Demo-ready</p>
            </article>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link className="btn-primary" href="/login">
              Open Login
            </Link>
            <Link className="btn-secondary" href="/register">
              Open Register
            </Link>
            <Link className="btn-secondary" href="/dashboard">
              Open Dashboard
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
