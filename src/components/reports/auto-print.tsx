"use client";

import { useEffect } from "react";

/**
 * Opens the browser's print window once the page and its fonts are drawn.
 * Only the print page for "Print" uses it (`?print=1`); the PDF maker does not.
 */
export function AutoPrint() {
  useEffect(() => {
    let cancelled = false;
    void document.fonts.ready.then(() => {
      // One frame later, so the page is painted before the window opens.
      requestAnimationFrame(() => {
        if (!cancelled) window.print();
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return null;
}
