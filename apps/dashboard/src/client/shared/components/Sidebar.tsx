import { Link, useMatchRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Icon } from "./Icon";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { ScrollArea } from "../ui/scroll-area";
import { Separator } from "../ui/separator";
import { Tooltip, TooltipTrigger, TooltipContent } from "../ui/tooltip";
import { useBotInfo } from "../hooks/useBotInfo";
import { usePermissions } from "../../features/permissions/hooks/usePermissions";
import { navItems } from "../lib/navigation";

interface SidebarProps {
  guildId: string;
  isOpen?: boolean;
  onClose?: () => void;
}

export function Sidebar({ guildId, isOpen, onClose }: SidebarProps) {
  const { t } = useTranslation();
  const matchRoute = useMatchRoute();
  const { data: botInfo } = useBotInfo();
  const { can } = usePermissions(guildId);

  const visibleNavItems = navItems.filter(
    (item) => !item.permission || can(item.permission),
  );

  return (
    <aside
      className={`fixed inset-s-0 top-14 z-50 flex h-[calc(100vh-56px)] w-60 flex-col border-e border-border bg-bg p-4 text-sm tracking-tight transition-[translate,visibility] duration-300 lg:visible lg:z-auto lg:translate-x-0 rtl:lg:translate-x-0 ${
        isOpen
          ? "translate-x-0 rtl:translate-x-0"
          : "invisible -translate-x-full rtl:translate-x-full"
      }`}
    >
      {/* Close button — mobile only */}
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            onClick={onClose}
            className="mb-2 -me-2 flex h-11 w-11 items-center justify-center self-end rounded-md text-text-muted transition-colors hover:bg-surface-high hover:text-text lg:hidden"
            aria-label={t("sidebar.closeSidebar")}
          >
            <Icon name="close" size={20} />
          </button>
        </TooltipTrigger>
        <TooltipContent>{t("sidebar.closeSidebar")}</TooltipContent>
      </Tooltip>

      {/* Brand */}
      <div className="mb-4 flex items-center gap-3 px-2">
        <div className="flex h-8 w-8 items-center justify-center rounded bg-accent text-accent-hover">
          <Icon name="bolt" filled />
        </div>
        <div>
          <p className="font-label font-bold leading-none text-accent">{t("brand.engine")}</p>
          <div className="mt-1 flex items-center gap-2">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />
            <span className="section-label text-text-muted">{t("status.online")}</span>
            <span className="section-label text-text-muted/50" aria-hidden="true">|</span>
            <span className="font-mono text-[0.625rem] text-text-muted">
              {t("status.latency", { ms: botInfo?.latency ?? "\u2014" })}
            </span>
          </div>
        </div>
      </div>

      {/* Navigation */}
      {/* type="auto": a list that continues below the fold must say so. */}
      <ScrollArea type="auto" className="min-h-0 flex-1">
        <nav aria-label={t("brand.engine")} className="px-2">
          <ul className="space-y-0.5" role="list">
            {visibleNavItems.map((item) => {
              const isActive = !!matchRoute({
                to: item.path,
                params: { guildId },
              });
              const label = t(item.i18nKey);
              return (
                <li key={item.path}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Link
                        to={item.path}
                        params={{ guildId }}
                        className={`flex items-center gap-3 rounded-md px-3 py-3 transition-all duration-200 hover:no-underline lg:py-1.5 ${
                          isActive
                            ? "bg-surface-high font-semibold text-accent shadow-[0px_0px_12px_0px_rgba(163,166,255,0.1)]"
                            : "text-text-muted hover:bg-surface-high/50 hover:text-text"
                        }`}
                        aria-current={isActive ? "page" : undefined}
                      >
                        <Icon name={item.icon} filled={isActive} />
                        <span>{label}</span>
                      </Link>
                    </TooltipTrigger>
                    <TooltipContent side="bottom">{label}</TooltipContent>
                  </Tooltip>
                </li>
              );
            })}
          </ul>
        </nav>
      </ScrollArea>

      {/* Footer */}
      <div className="mt-auto space-y-4 pt-4">
        <Separator />

        {botInfo?.inviteUrl && (
          <a
            href={botInfo.inviteUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 rounded-md bg-accent/10 px-3 py-2 text-xs font-medium text-accent transition-colors hover:bg-accent/15"
          >
            <Icon name="add_circle" size={16} />
            {t("sidebar.addToServer")}
          </a>
        )}

        <Link
          to="/"
          className="flex items-center gap-3 px-3 py-2 text-xs text-text-muted transition-colors hover:text-text hover:no-underline"
        >
          <Icon name="arrow_back" size={16} className="rtl:rotate-180" />
          {t("sidebar.backToServers")}
        </Link>

        <div className="flex items-center justify-between gap-2 sm:hidden">
          <LanguageSwitcher />
          <a
            href="/auth/logout"
            className="rounded px-3 py-3 text-xs text-text-muted transition-colors hover:bg-surface-high hover:text-text"
          >
            {t("header.logout")}
          </a>
        </div>
      </div>
    </aside>
  );
}
