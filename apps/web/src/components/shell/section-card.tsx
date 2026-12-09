import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function SectionCard({
  id,
  icon: IconComp,
  title,
  description,
  action,
  className = "",
  children,
}: {
  id?: string;
  icon?: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const titleId = id ? `${id}-title` : undefined;
  return (
    <section
      id={id}
      aria-labelledby={titleId}
      className={cn("min-w-0 scroll-mt-24 md:scroll-mt-4", className)}
    >
      <Card className="flex h-full min-w-0 flex-col gap-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            {IconComp ? (
              <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-[12px] border border-line bg-surface-2 text-fg">
                <IconComp className="size-4" />
              </span>
            ) : null}
            <div className="min-w-0">
              <h2
                id={titleId}
                className="text-base font-semibold tracking-[-0.015em] text-fg"
              >
                {title}
              </h2>
              {description ? (
                <p className="mt-0.5 text-xs text-muted">{description}</p>
              ) : null}
            </div>
          </div>
          {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
        </div>
        {children}
      </Card>
    </section>
  );
}
