import { useId } from "react";
import { Link, useMatchRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Icon } from "./Icon";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { ServerSwitcher } from "./ServerSwitcher";
import { Button } from "../ui/button";
import { ScrollArea } from "../ui/scroll-area";
import { useGuilds } from "../hooks/useGuilds";
import { usePermissions } from "../../features/permissions/hooks/usePermissions";
import { NAV_GROUPS, navItems, type NavItem } from "../lib/navigation";

interface SidebarProps {
  guildId: string;
  isOpen?: boolean;
  onClose?: () => void;
}

export function Sidebar({ guildId, isOpen, onClose }: SidebarProps) {
  const { t } = useTranslation();
  const { can } = usePermissions(guildId);
  const { data: guilds } = useGuilds();
  const guild = guilds?.find((g) => g.id === guildId);

  const visible = navItems.filter((item) => !item.permission || can(item.permission));

  return (
    <aside
      className={`fixed inset-s-0 top-14 z-50 flex h-[calc(100dvh-56px)] w-60 flex-col border-e border-border bg-bg p-3 text-sm tracking-tight transition-[translate,visibility] ease-arrive lg:visible lg:z-auto lg:translate-x-0 rtl:lg:translate-x-0 ${
        isOpen
          ? "translate-x-0 duration-250 rtl:translate-x-0"
          : "invisible -translate-x-full duration-150 rtl:translate-x-full"
      }`}
    >
      <div className="flex items-center gap-1">
        <ServerSwitcher guildId={guildId} />
        <Button
          variant="ghost"
          size="icon"
          onClick={onClose}
          className="h-11 w-11 shrink-0 lg:hidden"
          title={t("sidebar.closeSidebar")}
          aria-label={t("sidebar.closeSidebar")}
        >
          <Icon name="close" size={20} />
        </Button>
      </div>

      {/* type="auto": a list that continues below the fold must say so. */}
      <ScrollArea type="auto" className="mt-3 min-h-0 flex-1">
        <nav aria-label={guild?.name ?? t("brand.dashboard")} className="space-y-4 pb-2">
          <NavList guildId={guildId} items={visible.filter((item) => !item.group)} />
          {NAV_GROUPS.map((group) => (
            <NavList
              key={group.id}
              guildId={guildId}
              heading={t(group.i18nKey)}
              items={visible.filter((item) => item.group === group.id)}
            />
          ))}
        </nav>
      </ScrollArea>

      <div className="flex items-center justify-between gap-2 border-t border-border pt-3 sm:hidden">
        <LanguageSwitcher />
        <a
          href="/auth/logout"
          className="rounded px-3 py-3 text-xs text-text-muted transition-colors hover:bg-surface-high hover:text-text"
        >
          {t("header.logout")}
        </a>
      </div>
    </aside>
  );
}

interface NavListProps {
  guildId: string;
  heading?: string;
  items: NavItem[];
}

/** One group of pages. Nothing at all when none of them may be opened. */
function NavList({ guildId, heading, items }: NavListProps) {
  const { t } = useTranslation();
  const matchRoute = useMatchRoute();
  const headingId = useId();
  if (items.length === 0) return null;

  return (
    <div>
      {heading && (
        <p id={headingId} className="mb-1 px-3 text-xs font-medium text-text-secondary">
          {heading}
        </p>
      )}
      <ul className="space-y-px" role="list" aria-labelledby={heading ? headingId : undefined}>
        {items.map((item) => {
          const isActive = Boolean(matchRoute({ to: item.path, params: { guildId } }));
          return (
            <li key={item.path}>
              <Link
                to={item.path}
                params={{ guildId }}
                className={`flex items-center gap-3 rounded-md px-3 py-3 transition-colors hover:no-underline lg:py-1.5 ${
                  isActive
                    ? "bg-surface-high font-semibold text-accent"
                    : "text-text-muted hover:bg-surface-high/50 hover:text-text"
                }`}
                aria-current={isActive ? "page" : undefined}
              >
                <Icon name={item.icon} size={18} filled={isActive} />
                {t(item.i18nKey)}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
