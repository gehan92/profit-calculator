import { z } from "zod";

/** Each text page keeps its words as a list of sections in `messages/*.json` → <page>.sections. */
const sectionsSchema = z
  .array(z.object({ title: z.string().min(1), body: z.array(z.string().min(1)).min(1) }))
  .min(1);

export type LegalSection = z.infer<typeof sectionsSchema>[number];

/** Reads the sections of a page from the message files, and fails loudly when one is empty. */
export function readLegalSections(raw: unknown): LegalSection[] {
  return sectionsSchema.parse(raw);
}
