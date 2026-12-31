import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "@tanstack/react-router";
import { toast } from "sonner";
import { ApiError } from "../../../shared/lib/client";
import { useLogConfig, useUpdateLogConfig } from "../hooks/useLogging";
import { useChannels } from "../../../shared/hooks/useChannels";
import { LoadError } from "../../../shared/components/LoadError";
import { Icon } from "../../../shared/components/Icon";
import { Switch } from "../../../shared/ui/switch";
import { TableSkeleton } from "../../../shared/ui/skeletons";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../shared/ui/select";
import { Badge } from "../../../shared/ui/badge";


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
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Icon name="settings" size={20} className="text-accent" />
        <h2 className="text-lg font-semibold font-display">{t("events.title")}</h2>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {categories.map((category) => {
          const config = configs.find((c) => c.category === category);
          return (
            <CategoryCard
              key={category}
              guildId={guildId}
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
              isSaving={updateConfig.isPending}
            />
          );
        })}
      </div>
    </div>
  );
}

interface CategoryCardProps {
  guildId: string;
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
  isSaving: boolean;
}

function CategoryCard({
  category,
  config,
  channels,
  events,
  onUpdate,
}: CategoryCardProps) {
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

  return (
    <div className="rounded-lg bg-surface-container p-4 glass-edge space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Icon
            name={CATEGORY_ICONS[category] ?? "circle"}
            size={16}
            className="text-text-muted"
          />
          <span className="text-sm font-semibold font-display">
            {name}
          </span>
        </div>
        <Switch checked={enabled} onCheckedChange={handleToggle} aria-label={name} />
      </div>

      <Select value={selectedChannel} onValueChange={handleChannelChange}>
        <SelectTrigger className="w-full text-sm" aria-label={`${name}: ${t("events.config.selectChannel")}`}>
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

      <div className="flex flex-wrap gap-1">
        {events.slice(0, 4).map((evt) => (
          <Badge key={evt} variant="secondary" className="text-xs">
            {evt}
          </Badge>
        ))}
        {events.length > 4 && (
          <Badge variant="outline" className="text-xs">
            {t("events.config.moreEvents", { count: events.length - 4 })}
          </Badge>
        )}
      </div>

      {config && (
        <p className="text-xs text-text-muted">
          {config.enabled ? t("common:labels.active") : t("common:labels.disabled")}
          {config.ignoredChannels.length > 0 &&
            ` | ${config.ignoredChannels.length} ${t("common:labels.channels").toLowerCase()}`}
        </p>
      )}
    </div>
  );
}
