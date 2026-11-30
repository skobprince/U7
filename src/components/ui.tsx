import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { AlertIcon, CheckIcon, InfoIcon } from "./icons";

export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

const buttonBase =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60";

export const buttonStyles = {
  primary: cn(buttonBase, "bg-brand-700 text-white hover:bg-brand-800"),
  secondary: cn(buttonBase, "border border-line bg-white text-ink hover:bg-brand-50"),
  gold: cn(buttonBase, "bg-gold-400 text-ink hover:bg-gold-300"),
  danger: cn(buttonBase, "border border-red-200 bg-white text-red-700 hover:bg-red-50"),
  ghost: cn(buttonBase, "text-brand-700 hover:bg-brand-50"),
};

export function ButtonLink({
  variant = "primary",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: keyof typeof buttonStyles }) {
  return <Link className={cn(buttonStyles[variant], className)} {...props} />;
}

type NoticeTone = "info" | "warning" | "success" | "error";

const noticeTones: Record<NoticeTone, string> = {
  info: "border-brand-200 bg-brand-50 text-brand-900",
  warning: "border-gold-300 bg-gold-100 text-ink",
  success: "border-brand-200 bg-brand-50 text-brand-900",
  error: "border-red-200 bg-red-50 text-red-900",
};

const noticeIcons: Record<NoticeTone, ReactNode> = {
  info: <InfoIcon className="mt-0.5 shrink-0 text-lg" />,
  warning: <AlertIcon className="mt-0.5 shrink-0 text-lg text-gold-600" />,
  success: <CheckIcon className="mt-0.5 shrink-0 text-lg text-brand-700" />,
  error: <AlertIcon className="mt-0.5 shrink-0 text-lg text-red-700" />,
};

export function Notice({
  tone = "info",
  title,
  children,
  className,
}: {
  tone?: NoticeTone;
  title?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("flex gap-3 rounded-xl border p-4 text-sm", noticeTones[tone], className)}
    >
      {noticeIcons[tone]}
      <div className="space-y-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className="leading-relaxed">{children}</div> : null}
      </div>
    </div>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn("rounded-2xl border border-line bg-white p-5 sm:p-6", className)}>
      {children}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  children,
  action,
}: {
  icon?: ReactNode;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-line bg-white px-6 py-12 text-center">
      {icon ? <div className="mb-3 text-4xl text-brand-700">{icon}</div> : null}
      <h2 className="text-lg font-semibold">{title}</h2>
      {children ? <div className="mt-2 max-w-md text-sm text-muted">{children}</div> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        {description ? <p className="mt-1 text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

export function Container({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("mx-auto w-full max-w-6xl px-4 sm:px-6", className)}>{children}</div>;
}

export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <span role="status" className="inline-flex items-center gap-2 text-sm text-muted">
      <span className="size-4 animate-spin rounded-full border-2 border-brand-200 border-t-brand-700" />
      {label}
    </span>
  );
}
