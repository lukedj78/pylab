"use client";
import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { Wordmark } from "@/components/pylab/wordmark";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import type { IconName } from "@/components/ui/icon-names";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { ADMIN_NAV_COOKIE } from "./nav-cookie";

export type NavItem = { href: string; label: string; icon: IconName; badge?: { count: number; label: string } };
export type NavGroup = { id: string; label: string; items: NavItem[] };
export type ShellLabels = {
  nav: string;
  menu: string;
  menuTitle: string;
  menuDescription: string;
  close: string;
  collapse: string;
  expand: string;
  breadcrumb: string;
  root: string;
  backToApp: string;
  devTools: string;
};

/** The page's own last step of the breadcrumb (a person's name on their page, J5), set by `AdminCrumb`. */
const CrumbContext = createContext<(label: string | null) => void>(() => {});

/** Adds the page's own last step to the breadcrumb ("Admin / Users / Giulia") while the page is shown. */
export function AdminCrumb({ label }: { label: string }) {
  const set = useContext(CrumbContext);
  useEffect(() => {
    set(label);
    return () => set(null);
  }, [label, set]);
  return null;
}

const linkClass =
  "relative flex h-9 items-center gap-3 rounded-sm px-3 text-sm font-medium no-underline outline-none focus-visible:ring-2 focus-visible:ring-(--ring)";

function Badges({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  if (!item.badge) return null;
  return collapsed ? (
    <span aria-hidden="true" className="absolute end-2 top-2 size-2 rounded-full bg-brand" />
  ) : (
    <Badge variant="violet" shape="square" className="ms-auto font-mono" aria-label={item.badge.label}>
      {item.badge.count}
    </Badge>
  );
}

function NavLink({ item, collapsed, pathname }: { item: NavItem; collapsed: boolean; pathname: string }) {
  const current = pathname === item.href || pathname.startsWith(`${item.href}/`);
  const className = cn(
    linkClass,
    current ? "bg-brand-soft text-foreground" : "text-muted-foreground hover:text-foreground",
    collapsed && "justify-center px-0",
  );
  const label = item.badge ? `${item.label}, ${item.badge.label}` : item.label;
  const content = (
    <>
      <Icon name={item.icon} />
      {collapsed ? <span className="sr-only">{label}</span> : <span className="truncate">{item.label}</span>}
      <Badges item={item} collapsed={collapsed} />
    </>
  );
  if (!collapsed) {
    return (
      <Link href={item.href} aria-current={current ? "page" : undefined} className={className}>
        {content}
      </Link>
    );
  }
  return (
    <Tooltip>
      <TooltipTrigger
        render={<Link href={item.href} aria-current={current ? "page" : undefined} className={className} />}
      >
        {content}
      </TooltipTrigger>
      <TooltipContent side="right">{item.label}</TooltipContent>
    </Tooltip>
  );
}

function NavGroups({
  groups,
  collapsed,
  pathname,
  label,
}: {
  groups: NavGroup[];
  collapsed: boolean;
  pathname: string;
  label: string;
}) {
  return (
    <nav aria-label={label} className="flex flex-col gap-4">
      {groups.map((group) => (
        <div key={group.id} className="flex flex-col gap-1">
          {collapsed ? (
            <span aria-hidden="true" className="mx-3 my-1 h-px bg-border-muted" />
          ) : group.label === "" ? null : (
            <p className="m-0 px-3 font-mono text-caption tracking-[0.18em] text-muted-foreground uppercase">
              {group.label}
            </p>
          )}
          {group.items.map((item) => (
            <NavLink key={item.href} item={item} collapsed={collapsed} pathname={pathname} />
          ))}
        </div>
      ))}
    </nav>
  );
}

function FooterLink({
  href,
  icon,
  label,
  collapsed,
}: {
  href: string;
  icon: IconName;
  label: string;
  collapsed: boolean;
}) {
  const cls = cn(linkClass, "text-muted-foreground hover:text-foreground", collapsed && "justify-center px-0");
  if (!collapsed) {
    return (
      <Link href={href} className={cls}>
        <Icon name={icon} />
        {label}
      </Link>
    );
  }
  return (
    <Tooltip>
      <TooltipTrigger render={<Link href={href} className={cls} />}>
        <Icon name={icon} />
        <span className="sr-only">{label}</span>
      </TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}

function Footer({ labels, collapsed }: { labels: ShellLabels; collapsed: boolean }) {
  return (
    <div className="mt-auto flex flex-col gap-1 border-t border-border-muted pt-3">
      <FooterLink href="/dev" icon="layout-dashboard" label={labels.devTools} collapsed={collapsed} />
      <FooterLink href="/app" icon="arrow-left" label={labels.backToApp} collapsed={collapsed} />
    </div>
  );
}

/**
 * The admin shell (boards J0–J3): a 248 px sidebar with four groups that folds to 72 px (the choice is a cookie the
 * server reads, so the first render has the right width), a drawer for it on a phone, and the breadcrumb above the page.
 */
export function AdminShell({
  groups,
  labels,
  initialCollapsed,
  children,
}: {
  groups: NavGroup[];
  labels: ShellLabels;
  initialCollapsed: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [open, setOpen] = useState(false);
  const [crumb, setCrumb] = useState<string | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the drawer closes when the route changes
  useEffect(() => setOpen(false), [pathname]);
  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    // biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API is not in every browser we serve
    document.cookie = `${ADMIN_NAV_COOKIE}=${next ? "collapsed" : "expanded"}; path=/; max-age=31536000; samesite=lax`;
  };
  const current = groups.flatMap((g) => g.items).find((i) => pathname === i.href || pathname.startsWith(`${i.href}/`));

  return (
    <div className="flex min-h-dvh bg-page">
      <aside
        data-testid="admin-sidebar"
        data-collapsed={collapsed ? "true" : "false"}
        className={cn(
          "sticky top-0 hidden h-dvh flex-none flex-col gap-4 overflow-y-auto border-e border-border-muted bg-background p-3 md:flex",
          collapsed ? "w-[72px]" : "w-[248px]",
        )}
      >
        <div className={cn("flex h-10 items-center gap-2", collapsed ? "justify-center" : "justify-between ps-2")}>
          {!collapsed && (
            <span className="flex items-center gap-3">
              <Wordmark href="/app" />
              <Badge variant="violet" shape="square" className="font-mono">
                admin
              </Badge>
            </span>
          )}
          <Tooltip>
            <TooltipTrigger
              variant="ghost"
              size="icon"
              onClick={toggle}
              aria-label={collapsed ? labels.expand : labels.collapse}
              data-testid="admin-sidebar-toggle"
            >
              <Icon name="panel-left" />
            </TooltipTrigger>
            <TooltipContent side="right">{collapsed ? labels.expand : labels.collapse}</TooltipContent>
          </Tooltip>
        </div>
        <NavGroups groups={groups} collapsed={collapsed} pathname={pathname} label={labels.nav} />
        <Footer labels={labels} collapsed={collapsed} />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex min-h-14 items-center gap-3 border-b border-border-muted bg-background px-4 sm:px-8">
          <div className="md:hidden">
            <Sheet open={open} onOpenChange={setOpen} side="left">
              <SheetTrigger variant="ghost" size="icon" aria-label={labels.menu} data-testid="admin-menu">
                <Icon name="menu" />
              </SheetTrigger>
              <SheetContent
                data-testid="admin-drawer"
                closeLabel={labels.close}
                className="data-[side=left]:w-[min(300px,calc(100vw-48px))] gap-4 p-3"
              >
                <SheetHeader className="ps-2">
                  <SheetTitle className="flex items-center gap-3">
                    {labels.menuTitle}
                    <Badge variant="violet" shape="square" className="font-mono">
                      admin
                    </Badge>
                  </SheetTitle>
                  <SheetDescription className="sr-only">{labels.menuDescription}</SheetDescription>
                </SheetHeader>
                <NavGroups groups={groups} collapsed={false} pathname={pathname} label={labels.nav} />
                <Footer labels={labels} collapsed={false} />
              </SheetContent>
            </Sheet>
          </div>
          <nav aria-label={labels.breadcrumb}>
            <ol className="m-0 flex list-none items-center gap-2 p-0 text-sm text-muted-foreground">
              <li>
                <Link href="/app/admin" className="text-muted-foreground no-underline hover:text-foreground">
                  {labels.root}
                </Link>
              </li>
              {current && (
                <>
                  <li aria-hidden="true">/</li>
                  <li
                    className="font-medium text-foreground"
                    aria-current={pathname === current.href ? "page" : undefined}
                  >
                    {pathname === current.href ? (
                      current.label
                    ) : (
                      <Link href={current.href} className="text-foreground no-underline hover:underline">
                        {current.label}
                      </Link>
                    )}
                  </li>
                  {crumb && pathname !== current.href && (
                    <>
                      <li aria-hidden="true">/</li>
                      <li className="min-w-0 truncate font-medium text-foreground" aria-current="page">
                        {crumb}
                      </li>
                    </>
                  )}
                </>
              )}
            </ol>
          </nav>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-12 sm:px-8 sm:pt-8">
          <CrumbContext value={setCrumb}>{children}</CrumbContext>
        </main>
      </div>
    </div>
  );
}
