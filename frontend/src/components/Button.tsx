import type { ButtonHTMLAttributes, ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import { cn } from "../lib/cn";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "brand";
type ButtonSize = "sm" | "md" | "lg" | "icon";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  leftIcon?: ReactNode;
}

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "bg-ink-950 text-white shadow-sm hover:bg-ink-900 active:bg-ink-950 disabled:bg-ink-400",
  secondary:
    "border border-slate-200 bg-white text-slate-700 shadow-sm hover:border-slate-300 hover:bg-slate-50 active:bg-slate-100",
  ghost: "text-slate-600 hover:bg-slate-100 hover:text-slate-900 active:bg-slate-200/70",
  danger:
    "bg-rose-600 text-white shadow-sm shadow-rose-600/20 hover:bg-rose-500 active:bg-rose-700",
  brand:
    "bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-lg shadow-brand-700/25 hover:from-brand-500 hover:to-brand-600 active:from-brand-600 active:to-brand-800",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "h-9 rounded-[10px] px-3 text-[13px]",
  md: "h-10 rounded-xl px-4 text-sm",
  lg: "h-12 rounded-xl px-5 text-[15px]",
  icon: "h-10 w-10 rounded-xl",
};

export const Button = ({
  className,
  variant = "primary",
  size = "md",
  isLoading = false,
  leftIcon,
  children,
  disabled,
  type = "button",
  ...props
}: ButtonProps) => (
  <button
    type={type}
    className={cn(
      "inline-flex select-none items-center justify-center gap-2 font-medium transition-colors duration-150 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-55",
      VARIANTS[variant],
      SIZES[size],
      className,
    )}
    disabled={disabled || isLoading}
    {...props}
  >
    {isLoading ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : leftIcon}
    {children}
  </button>
);
