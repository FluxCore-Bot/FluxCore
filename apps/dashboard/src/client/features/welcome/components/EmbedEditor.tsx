import { useTranslation } from "react-i18next";
import { ColorPicker } from "../../../shared/ui/color-picker";
import { Input } from "../../../shared/ui/input";
import { Label } from "../../../shared/ui/label";
import {
  DiscordMessagePreview,
  VariableBrowser,
  VariableEditor,
  welcomeVariables,
  type PreviewRealData,
} from "../../../shared/ui/variable-field";
import type { EmbedConfig } from "../hooks/useWelcome";

/** Builds a Discord embed next to a preview of it. */
export function EmbedEditor({
  value,
  onChange,
  real,
}: {
  value: EmbedConfig;
  onChange: (config: EmbedConfig) => void;
  real: PreviewRealData;
}) {
  const { t } = useTranslation("welcome");
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        <div>
          <Label htmlFor="embed-title">{t("embed.title")}</Label>
          <VariableEditor
            id="embed-title"
            value={value.title ?? ""}
            onChange={(v) => onChange({ ...value, title: v || undefined })}
            variables={welcomeVariables}
            placeholder={t("embed.titlePlaceholder")}
            maxLength={256}
          />
        </div>
        <div>
          <div className="flex items-center justify-between">
            <Label htmlFor="embed-description">{t("embed.description")}</Label>
            <VariableBrowser
              variables={welcomeVariables}
              onInsert={(tok) => onChange({ ...value, description: (value.description ?? "") + tok })}
            />
          </div>
          <VariableEditor
            id="embed-description"
            multiline
            rows={3}
            value={value.description ?? ""}
            onChange={(v) => onChange({ ...value, description: v || undefined })}
            variables={welcomeVariables}
            placeholder={t("embed.descriptionPlaceholder")}
            maxLength={4096}
          />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="embed-color">{t("embed.color")}</Label>
            <ColorPicker
              id="embed-color"
              aria-label={t("embed.color")}
              value={value.color !== undefined ? `#${value.color.toString(16).padStart(6, "0")}` : ""}
              onChange={(hex) => {
                const color = parseInt(hex.replace("#", ""), 16);
                onChange({ ...value, color: Number.isFinite(color) ? color : undefined });
              }}
            />
          </div>
          <div>
            <Label htmlFor="embed-footer">{t("embed.footer")}</Label>
            <VariableEditor
              id="embed-footer"
              value={value.footer ?? ""}
              onChange={(v) => onChange({ ...value, footer: v || undefined })}
              variables={welcomeVariables}
              placeholder={t("embed.footerPlaceholder")}
              maxLength={2048}
            />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="embed-thumbnail">{t("embed.thumbnail")}</Label>
            <VariableEditor
              id="embed-thumbnail"
              value={value.thumbnail ?? ""}
              onChange={(v) => onChange({ ...value, thumbnail: v || undefined })}
              variables={welcomeVariables}
              placeholder="{user.avatar}"
              maxLength={2048}
            />
          </div>
          <div>
            <Label htmlFor="embed-image">{t("embed.image")}</Label>
            <Input
              id="embed-image"
              placeholder="https://..."
              value={value.image ?? ""}
              onChange={(e) => onChange({ ...value, image: e.target.value || undefined })}
            />
          </div>
        </div>
      </div>
      <DiscordMessagePreview
        variables={welcomeVariables}
        real={real}
        embed={{
          title: value.title,
          description: value.description,
          footer: value.footer,
          thumbnail: value.thumbnail,
          color: value.color,
        }}
      />
    </div>
  );
}
