"use client";

import { useEffect } from "react";

/**
 * Put once on a page that uses `Reveal`. It hides the blocks that are still below the
 * bottom of the screen and shows each one, with a soft slide, as the visitor scrolls to it.
 * Blocks already on screen are left alone, so nothing flashes. It does nothing for people
 * who asked their phone for less motion, or on a browser without IntersectionObserver.
 */
export function RevealObserver() {
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          (entry.target as HTMLElement).dataset.reveal = "shown";
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.1 },
    );

    for (const element of document.querySelectorAll<HTMLElement>("[data-reveal]")) {
      if (element.dataset.reveal === "shown") continue;
      if (element.getBoundingClientRect().top < window.innerHeight) {
        element.dataset.reveal = "shown";
        continue;
      }
      element.dataset.reveal = "pending";
      observer.observe(element);
    }

    return () => observer.disconnect();
  }, []);

  return null;
}
