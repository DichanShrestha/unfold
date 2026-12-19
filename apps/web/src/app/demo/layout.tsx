import type { Metadata } from "next";
import { DemoShell } from "@/components/demo/demo-shell";
import "./demo.css";

export const metadata: Metadata = {
  title: "Live demo — Mavcue",
  description:
    "Try a published Mavcue guide and the in-app Help launcher inside the Acme Studio demo workspace.",
  robots: { index: false, follow: true },
};

export default function DemoLayout({ children }: { children: React.ReactNode }) {
  return <DemoShell>{children}</DemoShell>;
}
