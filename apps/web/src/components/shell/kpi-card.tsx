import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";

export function KpiCard({
  icon: IconComp,
  label,
  value,
  sublabel,
  chip,
}: {
  icon?: LucideIcon;
  label: string;
  value: string | number;
  sublabel?: string;
  chip?: ReactNode;
}) {
  return (
    <Card className="flex flex-col justify-between gap-3 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted">{label}</span>
        {IconComp ? (
          <span className="grid size-7 place-items-center rounded-[8px] border border-line bg-surface-2 text-muted">
            <IconComp className="size-3.5" />
          </span>
        ) : null}
      </div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xl font-semibold tracking-[-0.02em] text-fg tabular-nums sm:text-2xl">
          {value}
        </span>
        {chip}
      </div>
      {sublabel ? <div className="text-[11px] text-muted">{sublabel}</div> : null}
    </Card>
  );
}
