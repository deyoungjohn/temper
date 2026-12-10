import { cn } from "@/lib/utils";

export function TemperLogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center rounded-[10px] border border-line bg-[#09090b] shadow-sm",
        className
      )}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" className="size-6" fill="none">
        <rect x="30" y="10" width="4" height="7" rx="1.5" fill="#F5F5F7" opacity="0.55" />
        <path d="M12 16H41L36 25H16L12 16Z" fill="#F5F5F7" />
        <path d="M44 16H52L48 25H39L44 16Z" fill="#1D6BFF" />
        <rect x="27" y="28" width="10" height="19" rx="2.5" fill="#F5F5F7" />
        <rect x="30" y="49" width="4" height="6" rx="1.5" fill="#F5F5F7" opacity="0.55" />
      </svg>
    </span>
  );
}
