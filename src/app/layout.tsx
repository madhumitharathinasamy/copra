import type { Metadata } from "next";
import { SensitiveStateProvider } from "@/lib/security/sensitive-state";
import { VaultProvider } from "@/lib/security/vault-context";
import "./globals.css";

export const metadata: Metadata = {
  title: "Copra | CocoShell Pro",
  description: "Copra operations and approval-gated workspace powered by Supabase",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        suppressHydrationWarning
        className="min-h-screen bg-stone-50 text-stone-900 antialiased"
      >
        <SensitiveStateProvider>
          <VaultProvider>{children}</VaultProvider>
        </SensitiveStateProvider>
      </body>
    </html>
  );
}
