import { cn } from "@/lib/utils";

export function TemperLogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-accent text-accent-ink shadow-sm",
        className
      )}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" className="size-6" fill="none" aria-hidden="true" focusable="false">
        <rect x="30" y="10" width="4" height="7" rx="1.5" fill="currentColor" opacity="0.72" />
        <path d="M12 16H41L36 25H16L12 16Z" fill="currentColor" />
        <path d="M44 16H52L48 25H39L44 16Z" fill="currentColor" />
        <rect x="27" y="28" width="10" height="19" rx="2.5" fill="currentColor" />
        <rect x="30" y="49" width="4" height="6" rx="1.5" fill="currentColor" opacity="0.72" />
      </svg>
    </span>
  );
}
