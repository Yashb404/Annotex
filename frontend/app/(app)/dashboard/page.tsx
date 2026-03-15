"use client";

import { useAuth } from "@/components/providers/auth-provider";

const activity = [
  { label: "Active tasks", value: "18", detail: "Available to contributors right now" },
  { label: "Awaiting validation", value: "7", detail: "Submissions ready for validator review" },
  { label: "Payout batch", value: "3", detail: "Approved payouts staged for blockchain processing" },
];

export default function DashboardPage() {
  const { user, isLoading } = useAuth();

  return (
    <section className="space-y-8">
      <div className="card rounded-[2rem] p-6 md:p-8">
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div className="space-y-3">
            <p className="eyebrow text-sm text-muted">Dashboard</p>
            <h1 className="font-mono text-3xl font-semibold tracking-[-0.05em] md:text-5xl">
              {isLoading ? "Loading your workspace..." : `Good to see you, ${user?.firstName ?? "operator"}.`}
            </h1>
            <p className="max-w-2xl text-sm leading-7 text-muted md:text-base">
              This shell is live against the backend auth flow. Next PRs can layer task discovery, submissions, and admin tooling into the same protected structure.
            </p>
          </div>
          <div className="rounded-[1.5rem] border border-black/8 bg-white/60 px-4 py-3 text-sm text-muted">
            <div>Role</div>
            <div className="mt-1 font-mono text-lg font-semibold text-foreground">{user?.role ?? "unavailable"}</div>
          </div>
        </div>
      </div>
      <div className="grid gap-5 xl:grid-cols-3">
        {activity.map((item) => (
          <article key={item.label} className="card rounded-[1.75rem] p-6">
            <p className="eyebrow text-xs text-muted">{item.label}</p>
            <p className="mt-4 font-mono text-4xl font-semibold tracking-[-0.05em]">{item.value}</p>
            <p className="mt-3 text-sm leading-6 text-muted">{item.detail}</p>
          </article>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
        <article className="card rounded-[1.75rem] p-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="eyebrow text-xs text-muted">Ready for PR 5</p>
              <h2 className="mt-2 font-mono text-2xl font-semibold tracking-[-0.04em]">Task workspace placeholder</h2>
            </div>
            <span className="rounded-full bg-brand/12 px-3 py-1 text-xs font-semibold text-brand-deep">
              Protected route live
            </span>
          </div>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-muted">
            The shell is prepared for task list, task detail, assignment status, and submission forms. This page stays intentionally thin so the next feature PR can land without reworking navigation or auth state.
          </p>
        </article>
        <article className="card rounded-[1.75rem] p-6">
          <p className="eyebrow text-xs text-muted">Current profile</p>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Email</dt>
              <dd className="text-right font-medium">{user?.email ?? "-"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Wallet</dt>
              <dd className="max-w-[14rem] truncate text-right font-medium">{user?.walletAddress ?? "Not connected"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Tasks completed</dt>
              <dd className="font-medium">{user?.tasksCompleted ?? 0}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Accuracy</dt>
              <dd className="font-medium">{user?.accuracyRate ?? 0}%</dd>
            </div>
          </dl>
        </article>
      </div>
    </section>
  );
}