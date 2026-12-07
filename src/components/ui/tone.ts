/**
 * The colour "tones" used by icon boxes, big numbers and badges, so every screen
 * speaks the same colour language:
 *   brand   teal   - neutral money facts, navigation, "everything else"
 *   profit  green  - money in, profit, good news
 *   loss    red    - money out, loss, problems
 *   warning amber  - attention (low stock, expiring, due soon)
 *   info    blue   - information, stock counts
 *   violet  purple - extra category colour, so lists do not look all alike
 *   neutral grey   - quiet facts
 *
 * Colour only helps: every state also has a word or an icon (Part E1).
 */
export type Tone = "brand" | "profit" | "loss" | "warning" | "info" | "violet" | "neutral";

/** Soft fill with the strong colour on top: icon boxes and small badges. */
export const TONE_BOX: Record<Tone, string> = {
  brand: "bg-primary-soft text-primary",
  profit: "bg-profit-soft text-profit",
  loss: "bg-loss-soft text-loss",
  warning: "bg-warning-soft text-warning-foreground",
  info: "bg-info-soft text-info",
  violet: "bg-violet-soft text-violet",
  neutral: "bg-muted text-muted-foreground",
};

/** The strong colour alone: a big number or a value on the right of a row. */
export const TONE_TEXT: Record<Tone, string> = {
  brand: "text-primary",
  profit: "text-profit",
  loss: "text-loss",
  warning: "text-warning-foreground",
  info: "text-info",
  violet: "text-violet",
  neutral: "text-foreground",
};
