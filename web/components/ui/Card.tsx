import * as React from "react";
import { cn } from "@/lib/utils";

type CardElement = "div" | "article" | "a" | "section";

type CardProps = {
  as?: CardElement;
  className?: string;
  children?: React.ReactNode;
  href?: string;
} & Omit<React.HTMLAttributes<HTMLElement>, "className" | "children">;

function CardBase({ as = "div", className, children, ...rest }: CardProps) {
  const Tag = as as React.ElementType;
  return (
    <Tag
      className={cn(
        "rounded-xl border border-[color:var(--color-border)] bg-[color:var(--color-surface)]",
        className,
      )}
      {...rest}
    >
      {children}
    </Tag>
  );
}

function CardHeader({
  className,
  children,
  ...rest
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "px-4 py-3 border-b border-[color:var(--color-border)]",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

function CardBody({
  className,
  children,
  ...rest
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("p-4", className)} {...rest}>
      {children}
    </div>
  );
}

function CardFooter({
  className,
  children,
  ...rest
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "px-4 py-3 border-t border-[color:var(--color-border)]",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

export const Card = Object.assign(CardBase, {
  Header: CardHeader,
  Body: CardBody,
  Footer: CardFooter,
});

export default Card;
