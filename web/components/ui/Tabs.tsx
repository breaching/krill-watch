"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

type TabsContextValue = {
  value: string;
  onChange: (next: string) => void;
};

const TabsContext = React.createContext<TabsContextValue | null>(null);

function useTabsContext(): TabsContextValue {
  const ctx = React.useContext(TabsContext);
  if (!ctx) {
    throw new Error("Tabs.* components must be used inside <Tabs>");
  }
  return ctx;
}

type TabsProps = {
  value: string;
  onChange: (next: string) => void;
  className?: string;
  children: React.ReactNode;
};

function TabsRoot({ value, onChange, className, children }: TabsProps) {
  const ctx = React.useMemo<TabsContextValue>(
    () => ({ value, onChange }),
    [value, onChange],
  );
  return (
    <TabsContext.Provider value={ctx}>
      <div className={cn("w-full", className)}>{children}</div>
    </TabsContext.Provider>
  );
}

type TabsListProps = {
  className?: string;
  "aria-label"?: string;
  children: React.ReactNode;
};

function TabsList({ className, children, ...rest }: TabsListProps) {
  return (
    <div
      role="tablist"
      className={cn(
        "flex border-b border-[color:var(--color-border)]",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

type TabsTriggerProps = {
  value: string;
  className?: string;
  children: React.ReactNode;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "value">;

function TabsTrigger({
  value,
  className,
  children,
  onClick,
  onKeyDown,
  ...rest
}: TabsTriggerProps) {
  const ctx = useTabsContext();
  const active = ctx.value === value;
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      tabIndex={active ? 0 : -1}
      onClick={(e) => {
        ctx.onChange(value);
        onClick?.(e);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          ctx.onChange(value);
        } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          const list = e.currentTarget.parentElement;
          if (!list) return;
          const triggers = Array.from(
            list.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
          );
          const idx = triggers.indexOf(e.currentTarget);
          if (idx === -1) return;
          const dir = e.key === "ArrowRight" ? 1 : -1;
          const next = triggers[(idx + dir + triggers.length) % triggers.length];
          next?.focus();
        }
        onKeyDown?.(e);
      }}
      className={cn(
        "relative px-2.5 py-2 text-sm font-medium transition-colors rounded-sm whitespace-nowrap",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--color-bg)]",
        active
          ? "text-[color:var(--color-text)]"
          : "text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]",
        className,
      )}
      {...rest}
    >
      {children}
      {active ? (
        <span
          aria-hidden
          className="absolute left-0 right-0 -bottom-px h-0.5 bg-[color:var(--color-accent)]"
        />
      ) : null}
    </button>
  );
}

type TabsContentProps = {
  value: string;
  className?: string;
  children: React.ReactNode;
};

function TabsContent({ value, className, children }: TabsContentProps) {
  const ctx = useTabsContext();
  if (ctx.value !== value) return null;
  return (
    <div role="tabpanel" className={cn("py-4", className)}>
      {children}
    </div>
  );
}

export const Tabs = Object.assign(TabsRoot, {
  List: TabsList,
  Trigger: TabsTrigger,
  Content: TabsContent,
});

export default Tabs;
