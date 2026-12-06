"use client";

import { useTranslations } from "next-intl";
import { createDateLabels, type DatesTranslator } from "@/lib/date-labels";

/**
 * Dates written in words, in the person's language, from our own messages and
 * not from the browser's `Intl` (see `createDateLabels`).
 */
export function useDateLabels() {
  return createDateLabels(useTranslations("dates") as DatesTranslator);
}
