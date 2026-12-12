import { cn } from "@/lib/utils";

/**
 * xStocks (Backed Finance) — Faceted interlocking X mark.
 */
export function XStocksLogo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn("size-4 shrink-0", className)}
    >
      <path
        d="M4.2 4.5H8.8L12.1 9.5L15.4 4.5H19.8L14.3 12L20 19.5H15.4L12 14.4L8.5 19.5H4L9.7 12L4.2 4.5Z"
        fill="#2962FF"
      />
      <path
        d="M15.4 4.5H19.8L14.3 12L12.1 9.5L15.4 4.5Z"
        fill="#38BDF8"
      />
    </svg>
  );
}

/**
 * Backpack Securities — Official simplified backpack silhouette in Backpack Red (#E33E3F).
 */
export function BackpackLogo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn("size-4 shrink-0", className)}
    >
      {/* Top carry handle loop */}
      <path
        d="M9.5 5.5C9.5 4.1 10.6 3 12 3C13.4 3 14.5 4.1 14.5 5.5V6.5H9.5V5.5Z"
        stroke="#E33E3F"
        strokeWidth="2"
      />
      {/* Main rounded pack body with central circular clasp cutout */}
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M6.5 8.5C6.5 6.84315 7.84315 5.5 9.5 5.5H14.5C16.1569 5.5 17.5 6.84315 17.5 8.5V15.5C17.5 16.0523 17.0523 16.5 16.5 16.5H7.5C6.94772 16.5 6.5 16.0523 6.5 15.5V8.5ZM12 9.25C10.7574 9.25 9.75 10.2574 9.75 11.5C9.75 12.7426 10.7574 13.75 12 13.75C13.2426 13.75 14.25 12.7426 14.25 11.5C14.25 10.2574 13.2426 9.25 12 9.25Z"
        fill="#E33E3F"
      />
      {/* Bottom pocket base */}
      <rect x="6.5" y="17.75" width="11" height="3.25" rx="1.6" fill="#E33E3F" />
    </svg>
  );
}

/**
 * PreStocks — Pre-IPO equity monogram mark in emerald & gold.
 */
export function PreStocksLogo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn("size-4 shrink-0", className)}
    >
      <rect x="3" y="3" width="18" height="18" rx="5" fill="#10B981" fillOpacity="0.16" />
      <path
        d="M7.5 17.5V6.5H12.8C14.9 6.5 16.5 7.9 16.5 10C16.5 12.1 14.9 13.5 12.8 13.5H10.2V17.5H7.5ZM10.2 11.2H12.5C13.3 11.2 13.9 10.7 13.9 10C13.9 9.3 13.3 8.8 12.5 8.8H10.2V11.2Z"
        fill="#10B981"
      />
      <circle cx="16.2" cy="16.2" r="2.1" fill="#F59E0B" />
    </svg>
  );
}
