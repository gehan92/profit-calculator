import { describe, expect, it } from "vitest";
import {
  isLoss,
  reportAmount,
  reportChange,
  reportFileName,
  reportDay,
  reportMoney,
  reportPercent,
  reportQuantity,
  periodFileLabel,
  reportTime,
  shortReportId,
  timeZoneOf,
} from "./report-format";

describe("amounts in a table", () => {
  it("has thousands separators and leaves out .00", () => {
    expect(reportAmount(7_200_000)).toBe("72,000");
    expect(reportAmount(64_000_000)).toBe("640,000");
    expect(reportAmount(0)).toBe("0");
  });

  it("keeps the cents when there are any", () => {
    expect(reportAmount(150_050)).toBe("1,500.50");
    expect(reportAmount(5)).toBe("0.05");
  });

  it("puts a loss in brackets, never a minus sign", () => {
    expect(reportAmount(-320_000)).toBe("(3,200)");
    expect(reportAmount(-150_050)).toBe("(1,500.50)");
    expect(isLoss(-1)).toBe(true);
    expect(isLoss(0)).toBe(false);
  });
});

describe("amounts with the currency sign", () => {
  it("uses the shop's own sign in the reader's language", () => {
    expect(reportMoney(7_200_000, "LKR", "en")).toMatch(/^Rs\s72,000$/);
    expect(reportMoney(7_200_000, "LKR", "si")).toMatch(/^රු\.\s72,000$/);
    expect(reportMoney(2_500, "USD", "en")).toMatch(/^\$\s25$/);
  });

  it("brackets a loss as a whole", () => {
    expect(reportMoney(-320_000, "LKR", "en")).toMatch(/^\(Rs\s3,200\)$/);
  });
});

describe("quantities", () => {
  it("groups thousands and keeps up to 3 decimals without a trailing zero", () => {
    expect(reportQuantity(1000)).toBe("1,000");
    expect(reportQuantity(1.5)).toBe("1.5");
    expect(reportQuantity(0.25)).toBe("0.25");
    expect(reportQuantity(3)).toBe("3");
  });
});

describe("percents", () => {
  it("shows one decimal and drops a useless .0", () => {
    expect(reportPercent(77.9)).toBe("77.9%");
    expect(reportPercent(8)).toBe("8%");
    expect(reportPercent(3.125)).toBe("3.1%");
  });

  it("writes a change with its direction and a real minus sign", () => {
    expect(reportChange(12.04)).toBe("+12%");
    expect(reportChange(-5.4)).toBe("−5%");
    expect(reportChange(0)).toBe("0%");
    expect(reportChange(0.2)).toBe("0%");
    expect(reportChange(12.34, 1)).toBe("+12.3%");
  });
});

describe("report ID", () => {
  it("is short enough to quote on the phone", () => {
    expect(shortReportId("7f3a91c2-0b1d-4e8f-9a4b-123456789abc")).toBe("R-7F3A91C2");
  });
});

describe("file names", () => {
  it("follows the spec: shop, report, period", () => {
    expect(reportFileName({ shop: "Kamala Stores", title: "Profit & Loss", period: "2026-11", extension: "pdf" })).toBe(
      "KamalaStores_ProfitLoss_2026-11.pdf",
    );
    expect(
      reportFileName({ shop: "Kamala Stores", title: "Bank report", period: "2026-06_to_2026-11", extension: "xlsx" }),
    ).toBe("KamalaStores_BankReport_2026-06_to_2026-11.xlsx");
  });

  it("keeps only safe characters and never leaves a part empty", () => {
    expect(reportFileName({ shop: "කමලා ෂොප්", title: "මාසික වාර්තාව", period: "2026-11", extension: "pdf" })).toBe(
      "Shop_Report_2026-11.pdf",
    );
    expect(reportFileName({ shop: "../Evil/Shop?.pdf", title: "Daily", period: "2026-11-14", extension: "pdf" })).toBe(
      "EvilShopPdf_Daily_2026-11-14.pdf",
    );
  });
});

describe("clock times", () => {
  it("uses the time zone of a shop whose currency has one", () => {
    expect(timeZoneOf("LKR")).toBe("Asia/Colombo");
    expect(timeZoneOf("USD")).toBeNull();
    expect(timeZoneOf("EUR")).toBeNull();
  });

  it("shows Sri Lanka time (UTC+5:30) in the 24-hour clock, digits 0-9", () => {
    expect(reportTime("2026-11-14T05:02:00Z", "Asia/Colombo")).toBe("10:32");
    expect(reportTime("2026-11-14T18:45:00Z", "Asia/Colombo")).toBe("00:15");
  });

  it("finds the day a moment falls on in the shop's own time", () => {
    // 20:00 UTC on the 14th is already 01:30 on the 15th in Sri Lanka.
    expect(reportDay("2026-11-14T20:00:00Z", "Asia/Colombo")).toBe("2026-11-15");
    expect(reportDay("2026-11-14T20:00:00Z", null)).toBe("2026-11-14");
  });
});

describe("the period in a file name", () => {
  it("is the day, the month or the two ends", () => {
    expect(periodFileLabel({ start: "2026-11-14", end: "2026-11-14" })).toBe("2026-11-14");
    expect(periodFileLabel({ start: "2026-11-01", end: "2026-11-30" })).toBe("2026-11");
    expect(periodFileLabel({ start: "2026-04-01", end: "2026-06-30" })).toBe("2026-04_to_2026-06");
    expect(periodFileLabel({ start: "2026-04-01", end: "2027-03-31" })).toBe("2026-04_to_2027-03");
    expect(periodFileLabel({ start: "2026-04-05", end: "2026-06-18" })).toBe("2026-04-05_to_2026-06-18");
  });
});
