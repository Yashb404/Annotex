"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import { useAuth } from "@/components/providers/auth-provider";

const navigation = [
  { href: "/dashboard", label: "Dashboard", caption: "Overview" },
];

export function AppShell({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isLoading, logout } = useAuth();

  const handleLogout = () => {
    logout();
    router.push("/login");
    router.refresh();
  };

  return (
    <div className="min-h-screen px-4 py-4 md:px-6 md:py-6">
      <div className="shell-grid mx-auto max-w-7xl gap-5">
        <aside className="card rounded-[2rem] p-6 md:p-7">
          <div className="flex h-full flex-col justify-between gap-8">
            <div className="space-y-8">
              <div>
                <p className="eyebrow text-xs text-muted">Annotex</p>
                <h1 className="mt-3 font-mono text-3xl font-semibold tracking-[-0.05em]">Ops shell</h1>
                <p className="mt-3 text-sm leading-6 text-muted">
                  Authenticated workspace scaffold for contributors, validators, and admins.
                </p>
              </div>
              <nav className="space-y-3">
                {navigation.map((item) => {
                  const active = pathname === item.href;

                  return (
                    <Link
                      key={item.href}
                      className={`block rounded-[1.25rem] px-4 py-3 transition ${
                        active ? "bg-brand text-white shadow-lg shadow-brand/20" : "bg-white/55 text-foreground hover:bg-white/80"
                      }`}
                      href={item.href}
                    >
                      <div className="font-semibold">{item.label}</div>
                      <div className={`text-sm ${active ? "text-white/80" : "text-muted"}`}>{item.caption}</div>
                    </Link>
                  );
                })}
              </nav>
            </div>
            <div className="rounded-[1.5rem] border border-black/8 bg-white/50 p-4">
              <p className="eyebrow text-xs text-muted">Session</p>
              <div className="mt-3 space-y-1">
                <p className="font-semibold">{isLoading ? "Loading user..." : `${user?.firstName ?? "Unknown"} ${user?.lastName ?? ""}`.trim()}</p>
                <p className="truncate text-sm text-muted">{user?.email ?? "No profile loaded"}</p>
              </div>
              <button className="btn-secondary mt-4 w-full" onClick={handleLogout} type="button">
                Sign out
              </button>
            </div>
          </div>
        </aside>
        <div className="space-y-5">
          <header className="card rounded-[2rem] px-6 py-5 md:px-8">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="eyebrow text-xs text-muted">Protected workspace</p>
                <p className="mt-2 text-sm leading-6 text-muted">
                  Route middleware is active. Authenticated users are redirected into the shell; unauthenticated users are sent to login.
                </p>
              </div>
              <div className="rounded-full border border-black/8 bg-white/55 px-4 py-2 text-sm">
                {user?.role ?? "loading role"}
              </div>
            </div>
          </header>
          <div>{children}</div>
        </div>
      </div>
    </div>
  );
}