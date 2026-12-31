import { useTranslation } from "react-i18next";
import { useChannels } from "../../../shared/hooks/useChannels";
import { useRoles } from "../../../shared/hooks/useRoles";
import type { LogEntryItem } from "../../../shared/lib/schemas";

const asText = (value: unknown) =>
  typeof value === "string" || typeof value === "number" ? String(value) : "";
const asList = (value: unknown) =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];

interface LogDetailsProps {
  guildId: string;
  entry: LogEntryItem;
  /** Everything, instead of the first lines. */
  full?: boolean;
}

/** What actually happened: the words, names and reasons an event carries. */
export function LogDetails({ guildId, entry, full }: LogDetailsProps) {
  const { t } = useTranslation(["logs", "common", "moderation"]);
  const { data: channels } = useChannels(guildId);
  const { data: roles } = useRoles(guildId);
  const { content } = entry;

  const channel = (id: unknown) => {
    const name = channels?.find((c) => c.id === id)?.name;
    return name ? `#${name}` : asText(id);
  };
  const roleNames = (ids: unknown) =>
    asList(ids)
      .map((id) => roles?.find((r) => r.id === id)?.name ?? id)
      .join(", ");

  const channelText =
    content.fromChannel && content.toChannel
      ? `${channel(content.fromChannel)} \u2192 ${channel(content.toChannel)}`
      : channel(content.channelId);
  const renamed = asText(content.oldName) !== "" && content.oldName !== (content.newName ?? content.name);

  const rows: [string, string][] = [
    [t("common:labels.channel"), channelText],
    ["", asText(content.content)],
    [t("events.details.before"), asText(content.before) || (renamed ? asText(content.oldName) : "")],
    [t("events.details.after"), asText(content.after) || (renamed ? asText(content.newName ?? content.name) : "")],
    [t("common:labels.name"), renamed ? "" : asText(content.name)],
    [t("events.details.rolesAdded"), roleNames(content.addedRoles)],
    [t("events.details.rolesRemoved"), roleNames(content.removedRoles)],
    [t("moderation:table.reason"), asText(content.reason)],
    ["", asText(content.reference)],
  ];
  const shown = rows.filter(([, value]) => value !== "");
  if (shown.length === 0) return <span className="text-text-muted">{"\u2014"}</span>;

  return (
    <div className="space-y-1">
      {shown.map(([label, value]) => (
        <p
          key={`${label}:${value}`}
          className={`whitespace-pre-wrap wrap-break-word ${full ? "" : "line-clamp-2 max-w-md"}`}
        >
          {label && <span className="text-text-muted">{label}: </span>}
          <bdi>{value}</bdi>
        </p>
      ))}
    </div>
  );
}
