import type { ButtonHTMLAttributes, ReactNode } from "react";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "brand" | "danger" | "ghost" | "link";
  size?: "sm" | "md" | "lg";
  block?: boolean;
  children: ReactNode;
}

export default function Button({
  variant,
  size,
  block,
  className = "",
  type = "button",
  children,
  ...rest
}: ButtonProps) {
  const classes = [
    "btn",
    variant,
    size === "sm" ? "sm" : size === "lg" ? "lg" : "",
    block ? "block" : "",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <button type={type} className={`${classes} ${className}`.trim()} {...rest}>
      {children}
    </button>
  );
}
