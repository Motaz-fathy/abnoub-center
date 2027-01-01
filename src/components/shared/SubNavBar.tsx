"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export interface SubNavItem {
  href: string;
  label: string;
  exact?: boolean;
  matchPrefixes?: string[];
}

interface SubNavBarProps {
  items: SubNavItem[];
  ariaLabel?: string;
}

/**
 * Shared enterprise module sub-navigation bar (Linear / Vercel style).
 * Uses a clean bottom-border active indicator and wraps gracefully on mobile.
 */
export function SubNavBar({ items, ariaLabel = "تنقل القسم" }: SubNavBarProps) {
  const pathname = usePathname();

  return (
    <nav
      aria-label={ariaLabel}
      className="no-print flex flex-wrap items-center gap-1 border-b border-border/80"
    >
      {items.map((item) => {
        const active = item.exact
          ? pathname === item.href ||
            Boolean(item.matchPrefixes?.some((p) => pathname.startsWith(p)))
          : pathname === item.href || pathname.startsWith(`${item.href}/`);

        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "relative -mb-px inline-flex items-center px-3 py-2 text-xs font-medium transition-colors sm:text-[13px]",
              active
                ? "text-primary font-semibold after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:rounded-full after:bg-primary"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
