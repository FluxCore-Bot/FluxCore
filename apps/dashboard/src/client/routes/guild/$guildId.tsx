import { useEffect } from "react";
import { Link, Outlet, useParams, useLocation } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useGuilds } from "../../shared/hooks/useGuilds";
import { useBotInfo } from "../../shared/hooks/useBotInfo";
import { ApiError } from "../../shared/lib/client";
import { isForbidden } from "../../shared/lib/queryErrors";
import { navItems } from "../../shared/lib/navigation";
import { EmptyState } from "../../shared/components/EmptyState";
import { guildInviteUrl } from "../../shared/components/GuildCard";
import { Alert } from "../../shared/ui/alert";
import { Button } from "../../shared/ui/button";
import { usePermissions } from "../../features/permissions/hooks/usePermissions";
import { Sidebar } from "../../shared/components/Sidebar";
import { useMobileSidebar } from "../../shared/hooks/useMobileSidebar";

/** The server itself can't be opened, so no page inside it can load either. */
function ServerUnavailable({ guildId, error }: { guildId: string; error: Error }) {
  const { t } = useTranslation(["common", "guilds"]);
  const { data: botInfo } = useBotInfo();
  const noBot = error instanceof ApiError && error.errorKey === "errors:permissions.botNotInGuild";

  return (
    <EmptyState
      icon={noBot ? "dns" : "lock"}
      title={t(noBot ? "server.noBot" : "server.noAccess")}
      action={
        <div className="flex flex-wrap justify-center gap-3">
          {noBot && botInfo?.inviteUrl && (
            <Button asChild>
              <a href={guildInviteUrl(botInfo.inviteUrl, guildId)} target="_blank" rel="noopener noreferrer">
                {t("guilds:addBot")}
              </a>
            </Button>
          )}
          <Button variant="outline" asChild>
            <Link to="/">{t("sidebar.backToServers")}</Link>
          </Button>
        </div>
      }
    />
  );
}

export function GuildLayout() {
  const { guildId } = useParams({ from: "/guild/$guildId" });
  const { isOpen, close } = useMobileSidebar();
  const location = useLocation();

  // Close sidebar on route change (mobile)
  useEffect(() => {
    close();
  }, [location.pathname, close]);

  // "Moderation · Northwind", so staff can tell their tabs apart.
  const { t } = useTranslation(["common", "guilds"]);
  const { data: guilds } = useGuilds();
  const server = guilds?.find((g) => g.id === guildId)?.name;
  const item = navItems.find((i) => location.pathname.startsWith(i.path.replace("$guildId", guildId)));
  const title = [item && t(item.i18nKey), server].filter(Boolean).join(" \u00b7 ");
  useEffect(() => {
    document.title = title || t("brand.dashboard");
    return () => {
      document.title = t("brand.dashboard");
    };
  }, [title, t]);

  const { error: permissionsError, refetch, isFetching } = usePermissions(guildId);

  if (permissionsError && isForbidden(permissionsError)) {
    return (
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-2xl p-4 focus:outline-none sm:p-6 lg:p-8">
        <ServerUnavailable guildId={guildId} error={permissionsError} />
      </main>
    );
  }

  return (
    <div className="flex min-h-[calc(100vh-56px)]">
      {/* Backdrop overlay for mobile */}
      <div
        aria-hidden="true"
        className={`fixed inset-0 z-40 bg-black/60 backdrop-blur-sm transition-[opacity,visibility] lg:hidden ${
          isOpen ? "duration-250" : "invisible opacity-0 duration-150"
        }`}
        onClick={close}
      />

      <Sidebar guildId={guildId} isOpen={isOpen} onClose={close} />

      {/* The root layout leaves this page's main landmark to us, so the skip
          link lands past the sidebar. */}
      <main
        id="main-content"
        tabIndex={-1}
        className="w-full min-h-full min-w-0 focus:outline-none lg:ms-60"
      >
        <div className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
          {permissionsError && (
            <Alert variant="warning" className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <p>{t("server.permissionsFailed")}</p>
              <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
                {t("actions.retry")}
              </Button>
            </Alert>
          )}
          <Outlet />
        </div>
      </main>
    </div>
  );
}
