import { cn } from "@/lib/utils";

export function TemperLogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-accent text-accent-ink",
        className
      )}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.2">
        <path d="M5 7h14" strokeLinecap="round" />
        <path d="M12 7v11" strokeLinecap="round" />
        <path d="M8 14l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}
