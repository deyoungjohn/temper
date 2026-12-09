import type { ReactNode } from "react";

export default function AppTemplate({ children }: { children: ReactNode }) {
  return (
    <div className="animate-page-in [animation-fill-mode:backwards]">
      {children}
    </div>
  );
}
