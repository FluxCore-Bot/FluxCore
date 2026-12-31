import { useEffect } from "react";
import { Outlet, useParams, useLocation } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useGuilds } from "../../shared/hooks/useGuilds";
import { navItems } from "../../shared/lib/navigation";
import { Sidebar } from "../../shared/components/Sidebar";
import { useMobileSidebar } from "../../shared/hooks/useMobileSidebar";

export function GuildLayout() {
  const { guildId } = useParams({ from: "/guild/$guildId" });
  const { isOpen, close } = useMobileSidebar();
  const location = useLocation();

  // Close sidebar on route change (mobile)
  useEffect(() => {
    close();
  }, [location.pathname, close]);

  // "Moderation · Northwind", so staff can tell their tabs apart.
  const { t } = useTranslation();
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

  return (
    <div className="flex min-h-[calc(100vh-56px)]">
      {/* Backdrop overlay for mobile */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={close}
        />
      )}

      <Sidebar guildId={guildId} isOpen={isOpen} onClose={close} />

      {/* The root layout leaves this page's main landmark to us, so the skip
          link lands past the sidebar. */}
      <main
        id="main-content"
        tabIndex={-1}
        className="w-full min-h-full min-w-0 focus:outline-none lg:ms-60"
      >
        <div className="mx-auto max-w-6xl p-4 sm:p-6 lg:p-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
