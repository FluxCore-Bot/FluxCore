import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useBotInfo } from "../hooks/useBotInfo";
import { useGuilds } from "../hooks/useGuilds";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import { GuildIcon } from "./GuildIcon";
import { Icon } from "./Icon";

/** Names the server being managed, and leads to the others. */
export function ServerSwitcher({ guildId }: { guildId: string }) {
  const { t } = useTranslation();
  const { data: guilds = [] } = useGuilds();
  const { data: botInfo } = useBotInfo();
  const current = guilds.find((guild) => guild.id === guildId);
  // The bot has to be in a server before there is anything to open there.
  const others = guilds.filter((guild) => guild.id !== guildId && guild.botPresent);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          data-testid="sidebar-server"
          className="flex min-h-11 w-full items-center gap-3 rounded-md px-2 py-1.5 text-start transition-colors hover:bg-surface-high data-[state=open]:bg-surface-high"
        >
          {current && <GuildIcon guild={current} className="h-8 w-8 rounded text-sm" />}
          <span className="line-clamp-2 min-w-0 flex-1 font-label font-bold leading-tight [overflow-wrap:anywhere]">
            {current?.name ?? t("sidebar.backToServers")}
          </span>
          <Icon name="unfold_more" size={16} className="shrink-0 text-text-muted" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        {others.length > 0 && (
          <>
            <div className="max-h-72 overflow-y-auto">
              {others.map((guild) => (
                <DropdownMenuItem key={guild.id} asChild>
                  <Link to="/guild/$guildId/overview" params={{ guildId: guild.id }} className="hover:no-underline">
                    <GuildIcon guild={guild} className="h-6 w-6 rounded text-xs" />
                    <span className="truncate">{guild.name}</span>
                  </Link>
                </DropdownMenuItem>
              ))}
            </div>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem asChild>
          <Link to="/" className="hover:no-underline">
            <Icon name="arrow_back" size={16} className="rtl:rotate-180" />
            {t("sidebar.backToServers")}
          </Link>
        </DropdownMenuItem>
        {botInfo?.inviteUrl && (
          <DropdownMenuItem asChild>
            <a href={botInfo.inviteUrl} target="_blank" rel="noopener noreferrer" className="hover:no-underline">
              <Icon name="add_circle" size={16} />
              {t("sidebar.addToServer")}
            </a>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
