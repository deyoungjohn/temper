"use client";

import { useState, type ReactNode } from "react";
import { Activity, Code2 } from "lucide-react";
import { TerminalDemoFlow } from "@/components/marketing/terminal-demo-flow";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/motion/tabs";

export function DemoWorkspace({
  backtesterSlot,
}: {
  backtesterSlot: ReactNode;
}) {
  const [activeTab, setActiveTab] = useState("terminal");

  return (
    <Tabs
      sound
      variant="pill"
      value={activeTab}
      onValueChange={setActiveTab}
      className="space-y-6"
    >
      {/* Centered horizontal tab switch for Terminal & Backtester Demo */}
      <div className="flex justify-center">
        <TabsList>
          <TabsTrigger value="terminal" className="gap-1.5 px-4 py-1.5 text-xs">
            <Activity className="size-3.5" aria-hidden="true" />
            <span>Terminal Demo</span>
          </TabsTrigger>
          <TabsTrigger value="backtester" className="gap-1.5 px-4 py-1.5 text-xs">
            <Code2 className="size-3.5" aria-hidden="true" />
            <span>Backtester Demo</span>
          </TabsTrigger>
        </TabsList>
      </div>

      <TabsContent value="terminal">
        <TerminalDemoFlow />
      </TabsContent>

      <TabsContent value="backtester">{backtesterSlot}</TabsContent>
    </Tabs>
  );
}
