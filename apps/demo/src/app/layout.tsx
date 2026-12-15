import type { Metadata } from "next";
import { DM_Sans, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import { AppShell } from "@/components/app-shell";
import { PickerBridge } from "@/components/picker-bridge";
import { ProjectProvider } from "@/components/project-provider";
import { RuntimeBridge } from "@/components/runtime-bridge";

const demoSans = DM_Sans({
  variable: "--font-demo-sans",
  subsets: ["latin"],
});

const demoMono = IBM_Plex_Mono({
  variable: "--font-demo-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  title: "Acme Studio",
  description: "A small SaaS workspace used to test onboarding experiences.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${demoSans.variable} ${demoMono.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <ProjectProvider>
          <AppShell>{children}</AppShell>
          <PickerBridge />
          <RuntimeBridge />
        </ProjectProvider>
      </body>
    </html>
  );
}
