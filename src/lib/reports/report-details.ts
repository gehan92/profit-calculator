import { z } from "zod";
import type { Json } from "@/lib/supabase/types";

/**
 * What the owner chooses to print on the reports (Settings → Report details,
 * spec D10 "Privacy"): nothing appears on a report that was not typed here.
 * Stored in `businesses.report_details` (migration 0015).
 */
export interface ReportDetails {
  ownerName: string;
  address: string;
  phone: string;
  registrationNo: string;
  /** Print the entries' notes on the Daily report (off unless the owner ticks it). */
  includeNotes: boolean;
}

export const REPORT_DETAILS_LIMITS = {
  ownerName: 80,
  address: 200,
  phone: 30,
  registrationNo: 40,
} as const;

export const EMPTY_REPORT_DETAILS: ReportDetails = {
  ownerName: "",
  address: "",
  phone: "",
  registrationNo: "",
  includeNotes: false,
};

/** The keys of the JSON in the database. */
export type ReportDetailsJson = {
  owner_name?: string;
  address?: string;
  phone?: string;
  registration_no?: string;
  include_notes?: boolean;
};

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** Reads the stored JSON; anything missing or of the wrong kind becomes empty. */
export function parseReportDetails(value: Json | null | undefined): ReportDetails {
  if (value === null || value === undefined || typeof value !== "object" || Array.isArray(value)) {
    return EMPTY_REPORT_DETAILS;
  }
  return {
    ownerName: text(value.owner_name, REPORT_DETAILS_LIMITS.ownerName),
    address: text(value.address, REPORT_DETAILS_LIMITS.address),
    phone: text(value.phone, REPORT_DETAILS_LIMITS.phone),
    registrationNo: text(value.registration_no, REPORT_DETAILS_LIMITS.registrationNo),
    includeNotes: value.include_notes === true,
  };
}

/** What goes into the database: only the filled-in fields (an empty field is "not printed"). */
export function reportDetailsToJson(details: ReportDetails): ReportDetailsJson {
  return {
    ...(details.ownerName && { owner_name: details.ownerName }),
    ...(details.address && { address: details.address }),
    ...(details.phone && { phone: details.phone }),
    ...(details.registrationNo && { registration_no: details.registrationNo }),
    ...(details.includeNotes && { include_notes: true }),
  };
}

/** What the Settings form sends: free text (trimmed; one line each except the address) and the tax-year month. */
export const reportDetailsSchema = z.object({
  ownerName: z.string().trim().max(REPORT_DETAILS_LIMITS.ownerName, "tooLong"),
  address: z.string().trim().max(REPORT_DETAILS_LIMITS.address, "tooLong"),
  phone: z.string().trim().max(REPORT_DETAILS_LIMITS.phone, "tooLong"),
  registrationNo: z.string().trim().max(REPORT_DETAILS_LIMITS.registrationNo, "tooLong"),
  includeNotes: z.boolean(),
  /** 1 = January … 12 = December: the first month of the tax year. */
  yearStartMonth: z.number().int().min(1).max(12),
});

export type ReportDetailsInput = z.infer<typeof reportDetailsSchema>;

/** True when anything at all is filled in (the report then has a "details" block). */
export function hasReportDetails(details: ReportDetails): boolean {
  return Boolean(details.ownerName || details.address || details.phone || details.registrationNo);
}
