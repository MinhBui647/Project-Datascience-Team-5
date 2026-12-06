import type { ReactNode } from "react";

/**
 * One step of the Link Analysis story: a question, the short answer the data gives,
 * then the evidence (charts) underneath.
 */
export function StoryChapter({
  id,
  step,
  question,
  answer,
  children,
}: {
  id: string;
  step: number;
  question: string;
  answer: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-24 space-y-4">
      <div className="flex gap-3">
        <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-info-border bg-info-bg font-mono text-xs font-semibold text-info-ink">
          {step}
        </span>
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-ink leading-snug">{question}</h2>
          <div className="text-sm text-ink-secondary leading-relaxed max-w-[68ch]">{answer}</div>
        </div>
      </div>
      {children}
    </section>
  );
}
