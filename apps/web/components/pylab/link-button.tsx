"use client";
import type { ComponentProps } from "react";
import { type ButtonSize, type ButtonVariant, buttonClass } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

/** A link that looks like the kit's button (the classes live in a client module, so server pages render this). */
export function LinkButton({
  variant = "default",
  size = "default",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return <Link className={buttonClass({ variant, size, className })} {...props} />;
}
