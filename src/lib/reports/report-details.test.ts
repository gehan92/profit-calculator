import { describe, expect, it } from "vitest";
import {
  EMPTY_REPORT_DETAILS,
  hasReportDetails,
  parseReportDetails,
  reportDetailsSchema,
  reportDetailsToJson,
} from "./report-details";

describe("reading the stored details", () => {
  it("reads every field the owner typed", () => {
    expect(
      parseReportDetails({
        owner_name: "  Kamala Perera ",
        address: "12 Main Street, Galle",
        phone: "077 123 4567",
        registration_no: "PV 12345",
        include_notes: true,
      }),
    ).toEqual({
      ownerName: "Kamala Perera",
      address: "12 Main Street, Galle",
      phone: "077 123 4567",
      registrationNo: "PV 12345",
      includeNotes: true,
    });
  });

  it("prints nothing the owner did not type", () => {
    expect(parseReportDetails({})).toEqual(EMPTY_REPORT_DETAILS);
    expect(parseReportDetails(null)).toEqual(EMPTY_REPORT_DETAILS);
    expect(parseReportDetails(undefined)).toEqual(EMPTY_REPORT_DETAILS);
    expect(hasReportDetails(EMPTY_REPORT_DETAILS)).toBe(false);
  });

  it("ignores values of the wrong kind and keeps notes off unless exactly true", () => {
    expect(parseReportDetails({ owner_name: 5, include_notes: "yes" })).toEqual(EMPTY_REPORT_DETAILS);
    expect(parseReportDetails(["a"])).toEqual(EMPTY_REPORT_DETAILS);
    expect(parseReportDetails("text")).toEqual(EMPTY_REPORT_DETAILS);
  });

  it("cuts a value that is too long instead of breaking the page", () => {
    expect(parseReportDetails({ owner_name: "x".repeat(500) }).ownerName).toHaveLength(80);
  });

  it("says whether there is anything to print in the details block", () => {
    expect(hasReportDetails({ ...EMPTY_REPORT_DETAILS, includeNotes: true })).toBe(false);
    expect(hasReportDetails({ ...EMPTY_REPORT_DETAILS, phone: "077" })).toBe(true);
  });
});

describe("storing the details", () => {
  it("keeps only the fields that are filled in", () => {
    expect(reportDetailsToJson({ ...EMPTY_REPORT_DETAILS, ownerName: "Kamala" })).toEqual({ owner_name: "Kamala" });
    expect(reportDetailsToJson(EMPTY_REPORT_DETAILS)).toEqual({});
    expect(reportDetailsToJson({ ...EMPTY_REPORT_DETAILS, includeNotes: true })).toEqual({ include_notes: true });
  });

  it("is read back as it was written", () => {
    const details = { ownerName: "Kamala", address: "Galle", phone: "077", registrationNo: "PV 1", includeNotes: true };
    expect(parseReportDetails(reportDetailsToJson(details))).toEqual(details);
  });
});

describe("the form", () => {
  const valid = { ownerName: " Kamala ", address: "", phone: "", registrationNo: "", includeNotes: false, yearStartMonth: 4 };

  it("trims the text", () => {
    expect(reportDetailsSchema.parse(valid).ownerName).toBe("Kamala");
  });

  it("refuses a month that is not 1 to 12", () => {
    expect(reportDetailsSchema.safeParse({ ...valid, yearStartMonth: 0 }).success).toBe(false);
    expect(reportDetailsSchema.safeParse({ ...valid, yearStartMonth: 13 }).success).toBe(false);
    expect(reportDetailsSchema.safeParse({ ...valid, yearStartMonth: 4.5 }).success).toBe(false);
    expect(reportDetailsSchema.safeParse({ ...valid, yearStartMonth: 1 }).success).toBe(true);
  });

  it("refuses text that is too long", () => {
    expect(reportDetailsSchema.safeParse({ ...valid, phone: "1".repeat(31) }).success).toBe(false);
  });
});
