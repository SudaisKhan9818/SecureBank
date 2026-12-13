import type { ButtonHTMLAttributes, ElementType, FormEventHandler, HTMLAttributes, InputHTMLAttributes, ReactNode } from "react";
import { AlertTriangle, CheckCircle2, CircleHelp, Info, XCircle } from "lucide-react";

type CardProps = Omit<HTMLAttributes<HTMLElement>, "onSubmit"> & { as?: ElementType; onSubmit?: FormEventHandler<HTMLFormElement> };
export function Card({ as: Component = "div", className = "", ...props }: CardProps) {
  return <Component className={`ui-card ${className}`} {...props} />;
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "danger" };
export function Button({ variant = "secondary", className = "", ...props }: ButtonProps) {
  return <button className={`ui-button ui-button-${variant} ${className}`} {...props} />;
}

type InputProps = InputHTMLAttributes<HTMLInputElement>;
export function Input({ className = "", ...props }: InputProps) {
  return <input className={`ui-input ${className}`} {...props} />;
}

type BadgeProps = { status?: "success" | "danger" | "warning" | "info" | "neutral"; children: ReactNode; className?: string };
export function Badge({ status = "neutral", children, className = "" }: BadgeProps) {
  const Icon = status === "success" ? CheckCircle2 : status === "danger" ? XCircle : status === "warning" ? AlertTriangle : status === "info" ? Info : CircleHelp;
  return <span className={`ui-badge ui-badge-${status} ${className}`}><Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{children}</span>;
}

export function PageHeader({ title, description, action }: { title: ReactNode; description?: ReactNode; action?: ReactNode }) {
  return <header className="page-header flex flex-wrap items-center justify-between gap-4">
    <div><h1 className="page-title">{title}</h1>{description && <p className="mt-2 text-sm text-text-secondary">{description}</p>}</div>
    {action}
  </header>;
}
