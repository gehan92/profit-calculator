import { PlusIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Reveal } from "./reveal";

const QUESTIONS = ["q1", "q2", "q3", "q4", "q5"] as const;

/**
 * Five short questions. Each one opens and closes with the browser's own <details>, so it
 * works without JavaScript, with the keyboard and with a screen reader.
 */
export async function FaqSection() {
  const t = await getTranslations("home.faq");

  return (
    <section aria-labelledby="faq-title" className="border-t bg-card">
      <div className="mx-auto grid max-w-page gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)] lg:gap-16 lg:px-8 lg:py-24">
        <Reveal className="space-y-3 lg:sticky lg:top-28 lg:self-start">
          <h2 id="faq-title" className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">
            {t("title")}
          </h2>
          <p className="max-w-md text-lg text-pretty text-muted-foreground">{t("subtitle")}</p>
        </Reveal>

        <div className="space-y-3">
          {QUESTIONS.map((id, index) => (
            <Reveal key={id} delay={index * 80}>
              <details
                name="home-faq"
                open={index === 0}
                className="group rounded-2xl border bg-background transition-shadow open:bg-card open:shadow-raised"
              >
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-2xl px-5 py-3 text-left text-base font-semibold focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none sm:px-6 sm:text-lg [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0 text-balance">{t(`${id}.question`)}</span>
                  <span
                    aria-hidden="true"
                    className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary transition-transform duration-300 group-open:rotate-45"
                  >
                    <PlusIcon className="size-4" />
                  </span>
                </summary>
                <p className="px-5 pb-5 text-pretty text-muted-foreground sm:px-6">{t(`${id}.answer`)}</p>
              </details>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
