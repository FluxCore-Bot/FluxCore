import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../shared/hooks/useAuth";
import { useGuilds, useRefreshGuilds } from "../shared/hooks/useGuilds";
import { useBotInfo } from "../shared/hooks/useBotInfo";
import { GuildCard } from "../shared/components/GuildCard";
import { GuildSearch, filterGuilds } from "../shared/components/GuildSearch";
import { EmptyState } from "../shared/components/EmptyState";
import { LoadError } from "../shared/components/LoadError";
import { Icon } from "../shared/components/Icon";
import { LandingPage } from "../features/landing/LandingPage";
import { CardGridSkeleton } from "../shared/ui/skeletons";
import { Button } from "../shared/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "../shared/ui/tooltip";

function RefreshServersButton({
  onRefresh,
  isRefreshing,
}: {
  onRefresh: () => void;
  isRefreshing: boolean;
}) {
  const { t } = useTranslation("guilds");
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          onClick={onRefresh}
          disabled={isRefreshing}
          aria-label={t("refresh")}
          data-testid="refresh-servers"
        >
          <Icon
            name="sync"
            size={18}
            className={isRefreshing ? "animate-spin" : ""}
          />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{t("refresh")}</TooltipContent>
    </Tooltip>
  );
}

export function IndexPage() {
  const { t } = useTranslation("guilds");
  const {
    data: user,
    isLoading: authLoading,
    error: authError,
    refetch: refetchAuth,
    isFetching: authFetching,
  } = useAuth();
  const {
    data: guilds,
    isLoading: guildsLoading,
    error: guildsError,
    refetch: refetchGuilds,
    isFetching: guildsFetching,
  } = useGuilds(!!user);
  const refreshGuilds = useRefreshGuilds();
  const { data: botInfo } = useBotInfo();
  const [query, setQuery] = useState("");

  const filtered = useMemo(
    () => filterGuilds(guilds ?? [], query),
    [guilds, query],
  );

  if (authLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
        <CardGridSkeleton cards={6} />
      </div>
    );
  }

  // `null` means signed out; `undefined` means we could not find out.
  if (user === undefined) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
        <LoadError error={authError} onRetry={() => void refetchAuth()} isRetrying={authFetching} />
      </div>
    );
  }

  if (!user) {
    return <LandingPage />;
  }

  if (guildsLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
        <h1 className="mb-2 text-4xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="mb-8 text-lg text-text-muted">{t("loading")}</p>
        <CardGridSkeleton cards={6} />
      </div>
    );
  }

  if (!guilds) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
        <h1 className="mb-8 text-4xl font-semibold tracking-tight">{t("title")}</h1>
        <LoadError error={guildsError} onRetry={() => void refetchGuilds()} isRetrying={guildsFetching} />
      </div>
    );
  }

  if (guilds.length === 0) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-2 flex items-start justify-between gap-4">
          <h1 className="text-4xl font-semibold tracking-tight">{t("title")}</h1>
          <RefreshServersButton
            onRefresh={() => refreshGuilds.mutate()}
            isRefreshing={refreshGuilds.isPending}
          />
        </div>
        <p className="text-lg text-text-muted">{t("subtitle")}</p>
        <div className="py-12">
          <EmptyState
            icon="dns"
            title={t("empty.title")}
            description={t("empty.description")}
            action={
              botInfo?.inviteUrl && (
                <a
                  href={botInfo.inviteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-5 text-sm font-semibold text-bg shadow-lg shadow-accent/20 transition-all hover:brightness-110 active:scale-[0.98]"
                >
                  <Icon name="add_circle" size={16} />
                  {t("common:sidebar.addToServer")}
                </a>
              )
            }
          />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
      <header className="mb-8 flex flex-col gap-4 sm:mb-12 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="mb-2 text-3xl font-semibold tracking-tight sm:text-4xl">{t("title")}</h1>
          <p className="text-base text-text-muted sm:text-lg">{t("subtitle")}</p>
        </div>
        <div className="flex w-fit items-center gap-3">
          <RefreshServersButton
            onRefresh={() => refreshGuilds.mutate()}
            isRefreshing={refreshGuilds.isPending}
          />
          {botInfo?.inviteUrl && (
            <a
              href={botInfo.inviteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-5 text-sm font-semibold text-bg shadow-lg shadow-accent/20 transition-all hover:brightness-110 active:scale-[0.98]"
            >
              <Icon name="add_circle" size={16} />
              {t("common:sidebar.addToServer")}
            </a>
          )}
        </div>
      </header>

      <GuildSearch
        value={query}
        onChange={setQuery}
        resultCount={filtered.length}
      />

      {filtered.length === 0 ? (
        <p className="py-12 text-center text-text-muted" data-testid="guild-search-empty">
          {t("search.noResults", { query: query.trim() })}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((guild) => (
            <GuildCard
              key={guild.id}
              guild={guild}
              inviteUrl={botInfo?.inviteUrl}
            />
          ))}
        </div>
      )}
    </div>
  );
}
