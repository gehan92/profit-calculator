import { describe, expect, it } from "vitest";
import en from "@/messages/en.json";
import si from "@/messages/si.json";
import ta from "@/messages/ta.json";
import { canOpen, dashboardRoutes } from "@/lib/roles";
import { STOCK_HELP_TOPICS, STOCK_TOUR_STEPS, helpPath, helpTopicAfter, helpTopicFromSlug } from "./stock-help";

const LANGUAGES = { en, si, ta } as const;

describe("the stock help topics", () => {
  it("are the 8 of the spec, each with its own id and address", () => {
    expect(STOCK_HELP_TOPICS).toHaveLength(8);
    expect(new Set(STOCK_HELP_TOPICS.map((topic) => topic.id)).size).toBe(8);
    expect(new Set(STOCK_HELP_TOPICS.map((topic) => topic.slug)).size).toBe(8);
    for (const { slug } of STOCK_HELP_TOPICS) expect(slug).toMatch(/^[a-z]+(-[a-z]+)*$/);
  });

  it("are found by their address, and nothing else is", () => {
    expect(helpTopicFromSlug("stock-in")?.id).toBe("stockIn");
    expect(helpTopicFromSlug("nothing")).toBeUndefined();
  });

  it("follow each other, and the last has nothing after it", () => {
    expect(helpTopicAfter("start")?.id).toBe("stockIn");
    expect(helpTopicAfter("readingReports")).toBeUndefined();
  });

  it("have an address under the stock guide", () => {
    expect(helpPath(STOCK_HELP_TOPICS[1])).toBe("/dashboard/stock/help/stock-in");
  });

  it("are open to every role", () => {
    for (const role of ["owner", "staff", "viewer"] as const) expect(canOpen(role, dashboardRoutes.stockHelp)).toBe(true);
  });
});

describe.each(Object.entries(LANGUAGES))("the stock guide texts in %s", (_, messages) => {
  const help = messages.stock.help;

  it("have a title, a short line, steps and a tip for every topic", () => {
    for (const { id } of STOCK_HELP_TOPICS) {
      const topic = help.topics[id];
      expect(topic.title.length, `${id} title`).toBeGreaterThan(2);
      expect(topic.summary.length, `${id} summary`).toBeGreaterThan(2);
      expect(topic.tip.length, `${id} tip`).toBeGreaterThan(2);
      expect(topic.steps.length, `${id} steps`).toBeGreaterThanOrEqual(3);
      for (const step of topic.steps) expect(step.length).toBeGreaterThan(2);
    }
  });

  it("have a title and a body for each step of the tour", () => {
    for (const step of STOCK_TOUR_STEPS) {
      expect(messages.stock.tour[step].title.length).toBeGreaterThan(2);
      expect(messages.stock.tour[step].body.length).toBeGreaterThan(2);
    }
  });
});

describe("the stock guide in every language", () => {
  it("has the same number of steps in each topic", () => {
    for (const { id } of STOCK_HELP_TOPICS) {
      expect(si.stock.help.topics[id].steps.length, `si ${id}`).toBe(en.stock.help.topics[id].steps.length);
      expect(ta.stock.help.topics[id].steps.length, `ta ${id}`).toBe(en.stock.help.topics[id].steps.length);
    }
  });
});
