import { AppShell } from "@/components/shell/app-shell";
import { AuthProvider } from "@/components/providers/auth-provider";

export default function ProtectedLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <AuthProvider>
      <AppShell>{children}</AppShell>
    </AuthProvider>
  );
}