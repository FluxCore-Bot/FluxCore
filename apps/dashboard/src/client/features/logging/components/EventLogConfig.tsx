import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "@tanstack/react-router";
import { toast } from "sonner";
import { ApiError } from "../../../shared/lib/client";
import { useLogConfig, useUpdateLogConfig } from "../hooks/useLogging";
import { useChannels } from "../../../shared/hooks/useChannels";
import { LoadError } from "../../../shared/components/LoadError";
import { SettingRow, SettingsGroup } from "../../../shared/components/SettingRow";
import { Switch } from "../../../shared/ui/switch";
import { TableSkeleton } from "../../../shared/ui/skeletons";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../shared/ui/select";


export const CATEGORY_ICONS: Record<string, string> = {
  message: "message-circle",
  member: "users",
  voice: "mic",
  channel: "hash",
  role: "shield",
  server: "settings",
  moderation: "gavel",
};

export function EventLogConfig() {
  const { t } = useTranslation(["logs", "settings", "warnings"]);
  const { guildId } = useParams({ from: "/guild/$guildId" });
  const { data: logConfigData, isLoading, error, refetch, isFetching } = useLogConfig(guildId);
  const { data: channels } = useChannels(guildId);
  const updateConfig = useUpdateLogConfig(guildId);

  if (isLoading) return <TableSkeleton rows={4} />;
  if (!logConfigData) {
    return <LoadError error={error} onRetry={() => void refetch()} isRetrying={isFetching} />;
  }

  const { configs, categories, eventTypes } = logConfigData;

  const textChannels = channels?.filter((c) => c.type === 0) ?? [];

  return (
    <SettingsGroup>
      {categories.map((category) => {
        const config = configs.find((c) => c.category === category);
        return (
          <CategoryRow
            key={category}
            category={category}
            config={config ?? null}
            channels={textChannels}
            events={eventTypes[category] ?? []}
            onUpdate={(data, revert) => {
              updateConfig.mutate(
                { category, data },
                {
                  onSuccess: () => toast.success(t("settings:actionSystem.saved")),
                  onError: (err) => {
                    revert();
                    toast.error(t("warnings:toast.settingFailed"), {
                      description: err instanceof ApiError ? err.message : undefined,
                    });
                  },
                },
              );
            }}
          />
        );
      })}
    </SettingsGroup>
  );
}

interface CategoryRowProps {
  category: string;
  config: {
    id: number;
    channelId: string;
    enabled: boolean;
    ignoredChannels: string[];
    ignoredRoles: string[];
    enabledEvents: string[];
  } | null;
  channels: { id: string; name: string; type: number }[];
  events: string[];
  onUpdate: (data: {
    channelId: string;
    enabled?: boolean;
    ignoredChannels?: string[];
    ignoredRoles?: string[];
    enabledEvents?: string[];
  }, revert: () => void) => void;
}

function CategoryRow({
  category,
  config,
  channels,
  events,
  onUpdate,
}: CategoryRowProps) {
  const { t } = useTranslation("logs");
  const name = t(`events.categoryEvents.${category}`, { defaultValue: category });
  const [selectedChannel, setSelectedChannel] = useState(config?.channelId ?? "");
  const [enabled, setEnabled] = useState(config?.enabled ?? false);

  const handleToggle = (checked: boolean) => {
    setEnabled(checked);
    if (selectedChannel) {
      onUpdate({ channelId: selectedChannel, enabled: checked }, () => setEnabled(!checked));
    }
  };

  const handleChannelChange = (channelId: string) => {
    const previous = selectedChannel;
    setSelectedChannel(channelId);
    onUpdate({ channelId, enabled }, () => setSelectedChannel(previous));
  };

  // Set from the bot's side only; shown so nobody wonders why a channel is quiet.
  const ignored = config?.ignoredChannels.length ?? 0;
  const description = [
    events.map((type) => t(`events.types.${type}`, { defaultValue: type })).join(", "),
    ignored > 0 && `${ignored} ${t("common:labels.channels").toLowerCase()}`,
  ]
    .filter(Boolean)
    .join(" \u00b7 ");

  return (
    <SettingRow id={`log-${category}`} label={name} description={description}>
      <div className="flex w-full items-center gap-3">
        <Select value={selectedChannel} onValueChange={handleChannelChange}>
          <SelectTrigger className="min-w-0 flex-1" aria-label={`${name}: ${t("events.config.selectChannel")}`}>
            <SelectValue placeholder={t("events.config.selectChannel")} />
          </SelectTrigger>
          <SelectContent>
            {channels.map((ch) => (
              <SelectItem key={ch.id} value={ch.id}>
                #{ch.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Switch checked={enabled} onCheckedChange={handleToggle} aria-label={name} />
      </div>
    </SettingRow>
  );
}
