"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Button } from "@onboarding/ui/components/button";
import { Badge } from "@onboarding/ui/components/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@onboarding/ui/components/card";
import { cn } from "@onboarding/ui/lib/utils";

type HealthResponse = {
  status: "ok" | "degraded";
  checkedAt: string;
  database:
    | {
        status: "connected";
        latencyMs: number;
        tables: number;
        expectedTables: number;
      }
    | { status: "unreachable"; error: string };
  auth: { configured: boolean };
  contract: { schemaVersion: number };
};

type CheckState = "loading" | "ready" | "error";

async function fetchHealth(signal: AbortSignal): Promise<HealthResponse> {
  const response = await fetch("/api/health", {
    cache: "no-store",
    signal,
  });

  return (await response.json()) as HealthResponse;
}

function StatusDot({ tone }: { tone: "ok" | "waiting" | "error" }) {
  return (
    <span
      aria-hidden
      className={cn(
        "mt-1.5 inline-block size-2 shrink-0 rounded-full",
        tone === "ok" && "bg-emerald-500 shadow-[0_0_0_3px] shadow-emerald-500/15",
        tone === "waiting" && "bg-amber-500 shadow-[0_0_0_3px] shadow-amber-500/15",
        tone === "error" && "bg-destructive shadow-[0_0_0_3px] shadow-destructive/15",
      )}
    />
  );
}

function Row({
  label,
  detail,
  tone,
  badge,
  mono = false,
}: {
  label: string;
  detail: string;
  tone: "ok" | "waiting" | "error";
  badge: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start gap-3 border-t border-border/70 py-3.5 first:border-t-0 first:pt-0 last:pb-0">
      <StatusDot tone={tone} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium leading-none">{label}</p>
        <p
          className={cn(
            "mt-1.5 text-[13px] leading-relaxed text-muted-foreground",
            mono && "font-mono text-[12px]",
          )}
        >
          {detail}
        </p>
      </div>
      <Badge variant={tone === "ok" ? "secondary" : "outline"} className="mt-0.5">
        {badge}
      </Badge>
    </div>
  );
}

export function StatusPanel() {
  const reduceMotion = useReducedMotion();
  const [state, setState] = useState<CheckState>("loading");
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // State updates only happen in async callbacks, so a mount-time request never
  // causes a synchronous cascade. The initial state is already "loading".
  useEffect(() => {
    const controller = new AbortController();
    abortRef.current = controller;

    fetchHealth(controller.signal).then(
      (data) => {
        setHealth(data);
        setState("ready");
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        console.error("[status] health check failed", error);
        setState("error");
      },
    );

    return () => controller.abort();
  }, []);

  const recheck = useCallback(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setState("loading");

    fetchHealth(controller.signal).then(
      (data) => {
        setHealth(data);
        setState("ready");
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        console.error("[status] health check failed", error);
        setState("error");
      },
    );
  }, []);

  const database = health?.database;
  const databaseOk = database?.status === "connected" && state === "ready";
  const schemaOk =
    database?.status === "connected" &&
    database.tables === database.expectedTables;

  const databaseDetail =
    state === "loading"
      ? "Running a live query against Prisma…"
      : state === "error"
        ? "Could not reach the health endpoint."
        : database?.status === "connected"
          ? `Connected in ${database.latencyMs}ms · ${database.tables}/${database.expectedTables} core tables present`
          : (database?.error ?? "Database unreachable.");

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
    >
      <Card className="gap-0 border border-border/80 bg-card/80 py-0 shadow-[0_24px_80px_-48px] shadow-foreground/25 backdrop-blur">
        <CardHeader className="flex flex-row items-start justify-between gap-4 border-b border-border/70 px-6 py-5">
          <div>
            <CardTitle className="text-[15px]">Environment status</CardTitle>
            <CardDescription className="mt-1 text-[13px]">
              Live checks, run from this server.
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={recheck}
            disabled={state === "loading"}
          >
            {state === "loading" ? "Checking" : "Re-check"}
          </Button>
        </CardHeader>

        <CardContent className="px-6 py-5" aria-live="polite">
          <Row
            label="PostgreSQL · Prisma"
            detail={databaseDetail}
            tone={
              state === "loading"
                ? "waiting"
                : databaseOk && schemaOk
                  ? "ok"
                  : "error"
            }
            badge={
              state === "loading"
                ? "Checking"
                : databaseOk && schemaOk
                  ? "Connected"
                  : "Degraded"
            }
            mono={databaseOk}
          />
          <Row
            label="Supabase Auth"
            detail={
              state === "loading"
                ? "Checking the Supabase project URL and public key…"
                : health?.auth.configured
                  ? "Project URL and publishable key are present. Sessions are verified server-side."
                  : "Credentials not set. Sign-in shows a setup notice until they are."
            }
            tone={
              state === "ready" && health?.auth.configured ? "ok" : "waiting"
            }
            badge={
              state === "loading"
                ? "Checking"
                : health?.auth.configured
                  ? "Configured"
                  : "Setup needed"
            }
          />
          <Row
            label="Shared contracts"
            detail={`Published flow schema v${health?.contract.schemaVersion ?? 1} · drafts and live versions are separate`}
            tone="ok"
            badge="Loaded"
            mono
          />
        </CardContent>
      </Card>
    </motion.div>
  );
}
