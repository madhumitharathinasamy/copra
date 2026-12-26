import type { Metadata, Viewport } from "next";
import { SensitiveStateProvider } from "@/lib/security/sensitive-state";
import { VaultProvider } from "@/lib/security/vault-context";
import { MobileAppPrompt } from "@/components/mobile/MobileAppPrompt";
import "./globals.css";

export const metadata: Metadata = {
  title: "Copra | CocoShell Pro",
  description: "Copra operations and approval-gated workspace powered by Supabase",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "CocoShell Pro",
  },
};

export const viewport: Viewport = {
  themeColor: "#065f46",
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
        className="min-h-screen bg-[#F5F7F6] text-stone-900 antialiased"
      >
        <SensitiveStateProvider>
          <VaultProvider>
            {children}
            <MobileAppPrompt />
          </VaultProvider>
        </SensitiveStateProvider>
      </body>
    </html>
  );
}
