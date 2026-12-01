import type { ReactNode } from "react";

export function GlassPanel({
  children,
  className = "",
  as: Tag = "div",
  shine = false,
}: {
  children: ReactNode;
  className?: string;
  as?: "div" | "section" | "aside" | "header";
  shine?: boolean;
}) {
  return (
    <Tag className={`glass ${shine ? "glass-shine" : ""} ${className}`.trim()}>
      {children}
    </Tag>
  );
}

export function PageHeader({
  title,
  subtitle,
}: {
  title: string;
  subtitle: string;
}) {
  return (
    <header className="mb-7 space-y-3">
      <p className="eyebrow">Giwa Launchpad</p>
      <h1 className="font-display text-4xl tracking-tight text-[var(--ink)] md:text-5xl">
        {title}
      </h1>
      <p className="max-w-2xl text-base leading-relaxed text-[var(--ink-muted)] md:text-lg">
        {subtitle}
      </p>
    </header>
  );
}
