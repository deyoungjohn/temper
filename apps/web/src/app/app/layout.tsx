import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { MobileNav, Sidebar } from "@/components/shell/sidebar";
import { SIDEBAR_COOKIE } from "@/components/shell/sidebar-cookie";

export default async function AppShellLayout({
  children,
}: {
  children: ReactNode;
}) {
  const cookieStore = await cookies();
  const initialCollapsed = cookieStore.get(SIDEBAR_COOKIE)?.value === "1";

  return (
    <div className="min-h-dvh overflow-x-clip bg-bg md:flex">
      <Sidebar initialCollapsed={initialCollapsed} />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileNav />
        <main className="mx-auto w-full min-w-0 max-w-[1280px] flex-1 px-4 py-5 sm:px-6 md:px-7 md:py-6">
          {children}
        </main>
      </div>
    </div>
  );
}
