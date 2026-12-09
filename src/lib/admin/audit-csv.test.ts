import { describe, expect, it } from "vitest";
import type { AuditRow } from "./admin-repository";
import { auditCsvFileName, auditCsvRow, buildAuditCsv, csvCell } from "./audit-csv";

const row = (overrides: Partial<AuditRow> = {}): AuditRow => ({
  id: 1,
  actorId: "11111111-2222-3333-4444-555555555555",
  action: "user.block",
  targetUserId: "99999999-aaaa-bbbb-cccc-dddddddddddd",
  details: { actor_email: "gehan@example.com", email: "k***@example.com" },
  createdAt: "2026-11-21T20:00:00.000Z",
  ...overrides,
});

describe("csvCell", () => {
  it("leaves plain text alone and wraps text with a comma, quote or line break", () => {
    expect(csvCell("plain")).toBe("plain");
    expect(csvCell("a, b")).toBe('"a, b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("one\ntwo")).toBe('"one\ntwo"');
  });

  it("stops a spreadsheet from running typed text as a formula", () => {
    expect(csvCell("=HYPERLINK(\"http://x\")")).toBe('"\'=HYPERLINK(""http://x"")"');
    expect(csvCell("+94771234567")).toBe("'+94771234567");
    expect(csvCell("-1")).toBe("'-1");
    expect(csvCell("@sum")).toBe("'@sum");
    expect(csvCell("a=b")).toBe("a=b");
  });
});

describe("audit CSV", () => {
  it("writes one line per action with the same words as the screen, in Sri Lanka time", () => {
    expect(auditCsvRow(row())).toEqual([
      "22 Nov 2026, 01:30",
      "gehan@example.com",
      "Blocked a user",
      "k***@example.com",
      "",
      "user.block",
      "99999999-aaaa-bbbb-cccc-dddddddddddd",
    ]);
  });

  it("starts with a byte-order mark and the header, and ends each line with CRLF", () => {
    const csv = buildAuditCsv([row({ id: 2, action: "user.grant_pro", details: { actor_email: "a@b.c", email: "n***@shop.lk", months: 3, reason: "Beta, tester" } })]);
    const lines = csv.split("\r\n");
    expect(csv.startsWith("\uFEFFWhen (Sri Lanka time),Who,Action,About,Details,Action code,User ID")).toBe(true);
    expect(lines[1]).toContain('"3 months · “Beta, tester”"');
    expect(lines[2]).toBe("");
  });

  it("is just the header for an empty log", () => {
    expect(buildAuditCsv([])).toBe("\uFEFFWhen (Sri Lanka time),Who,Action,About,Details,Action code,User ID\r\n");
  });

  it("names the file with the day in Sri Lanka time", () => {
    expect(auditCsvFileName(new Date("2026-12-09T20:00:00Z"))).toBe("audit-log-2026-12-10.csv");
    expect(auditCsvFileName(new Date("2026-12-09T10:00:00Z"))).toBe("audit-log-2026-12-09.csv");
  });
});
