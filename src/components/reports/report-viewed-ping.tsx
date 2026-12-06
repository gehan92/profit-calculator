"use client";

import { useEffect, useRef } from "react";
import { track } from "@/lib/analytics";

/** Counts that a report was opened: which report and the role, never an amount (spec F4.6). */
export function ReportViewedPing({ kind, role }: { kind: string; role: string }) {
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    track("report_viewed", { kind, role });
  }, [kind, role]);
  return null;
}
