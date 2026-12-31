import { useTranslation } from "react-i18next";
import { Icon } from "../../../shared/components/Icon";
import type { RolePanelEntryItem, RolePanelItem } from "../../../shared/lib/schemas";

/**
 * Discord's own button colors, on purpose: a preview should look like what
 * members get. The style's name is on the button's own field, so nothing
 * depends on telling these apart.
 */
const DISCORD_BUTTONS: Record<number, string> = {
  1: "bg-[#5865f2] text-white",
  2: "bg-[#4f545c] text-white",
  3: "bg-[#3ba55d] text-white",
  4: "bg-[#ed4245] text-white",
};

interface RolePanelPreviewProps {
  type: RolePanelItem["type"];
  title: string;
  description: string;
  entries: RolePanelEntryItem[];
}

/** The panel as members see it in Discord. */
export function RolePanelPreview({ type, title, description, entries }: RolePanelPreviewProps) {
  const { t } = useTranslation("roles");
  const listed = entries.map((entry) => [entry.emoji, entry.label].filter(Boolean).join(" ")).join("\n");

  return (
    <div className="space-y-3 rounded-lg bg-surface-low p-4 text-sm glass-edge">
      <div className="rounded-md bg-surface-high p-4">
        <p className="font-semibold wrap-break-word">{title}</p>
        <p className="mt-1 whitespace-pre-wrap wrap-break-word text-text-muted">{description || listed}</p>
      </div>
      {type === "button" && (
        <div className="flex flex-wrap gap-2">
          {entries.map((entry, index) => (
            <span
              key={index}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 font-medium ${DISCORD_BUTTONS[entry.style ?? 2] ?? DISCORD_BUTTONS[2]}`}
            >
              {entry.emoji && <span>{entry.emoji}</span>}
              {entry.label}
            </span>
          ))}
        </div>
      )}
      {type === "dropdown" && entries.length > 0 && (
        <div className="flex max-w-sm items-center justify-between rounded border border-[#4f545c] bg-[#2f3136] px-3 py-2 text-[#b9bbbe]">
          {t("preview.selectRoles")}
          <Icon name="expand_more" size={16} />
        </div>
      )}
      {type === "reaction" && (
        <div className="flex flex-wrap gap-2">
          {entries.map((entry, index) => (
            <span key={index} className="rounded bg-[#2f3136] px-2 py-1">
              {entry.emoji || "?"}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
