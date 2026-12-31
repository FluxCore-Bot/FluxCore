import { useTranslation } from "react-i18next";
import { isWebLink } from "@fluxcore/systems/messageBody";
import { ColorPicker } from "../ui/color-picker";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import {
  DiscordMessagePreview,
  VariableBrowser,
  VariableEditor,
  type PreviewRealData,
  type VariableDescriptor,
} from "../ui/variable-field";

export interface EmbedConfig {
  title?: string;
  description?: string;
  color?: number;
  thumbnail?: string;
  image?: string;
  footer?: string;
}

/** Whether Discord can show this picture: a link, or a variable that becomes one. */
const isPicture = (text: string | undefined, variables: VariableDescriptor[]) =>
  !text || isWebLink(text) || variables.some(({ token, example }) => token === text && isWebLink(example));

/** Which picture Discord would refuse, if any. */
export const badPicture = (embed: EmbedConfig, variables: VariableDescriptor[]) =>
  (["thumbnail", "image"] as const).find((field) => !isPicture(embed[field], variables));

/** Builds a Discord embed next to a preview of it. */
export function EmbedEditor<T extends EmbedConfig>({
  value,
  onChange,
  real,
  variables,
  stacked,
}: {
  value: T;
  onChange: (config: T) => void;
  real: PreviewRealData;
  variables: VariableDescriptor[];
  /** Puts the preview below, where there is no room beside the fields. */
  stacked?: boolean;
}) {
  const { t } = useTranslation(["welcome", "errors"]);
  // The example texts greet a member, which only some messages can do.
  const greets = variables.some(({ token }) => token === "{user.avatar}");
  const example = (text: string) => (greets ? text : undefined);
  const badThumbnail = !isPicture(value.thumbnail, variables);
  const badImage = !isPicture(value.image, variables);
  const invalid = (field: string) => t("errors:validation.invalidFormat", { field });
  return (
    <div className={`grid gap-6 ${stacked ? "" : "lg:grid-cols-2"}`}>
      <div className="space-y-4">
        <div>
          <Label htmlFor="embed-title">{t("embed.title")}</Label>
          <VariableEditor
            id="embed-title"
            value={value.title ?? ""}
            onChange={(v) => onChange({ ...value, title: v || undefined })}
            variables={variables}
            placeholder={example(t("embed.titlePlaceholder"))}
            maxLength={256}
          />
        </div>
        <div>
          <div className="flex items-center justify-between">
            <Label htmlFor="embed-description">{t("embed.description")}</Label>
            <VariableBrowser
              variables={variables}
              onInsert={(tok) => onChange({ ...value, description: (value.description ?? "") + tok })}
            />
          </div>
          <VariableEditor
            id="embed-description"
            multiline
            rows={3}
            value={value.description ?? ""}
            onChange={(v) => onChange({ ...value, description: v || undefined })}
            variables={variables}
            placeholder={example(t("embed.descriptionPlaceholder"))}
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
              variables={variables}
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
              variables={variables}
              placeholder={greets ? "{user.avatar}" : "https://..."}
              maxLength={2000}
              aria-invalid={badThumbnail}
            />
            {badThumbnail && <p className="mt-1 text-xs text-danger">{invalid(t("embed.thumbnail"))}</p>}
          </div>
          <div>
            <Label htmlFor="embed-image">{t("embed.image")}</Label>
            <Input
              id="embed-image"
              placeholder="https://..."
              value={value.image ?? ""}
              maxLength={2000}
              onChange={(e) => onChange({ ...value, image: e.target.value || undefined })}
              aria-invalid={badImage}
            />
            {badImage && <p className="mt-1 text-xs text-danger">{invalid(t("embed.image"))}</p>}
          </div>
        </div>
      </div>
      <DiscordMessagePreview
        variables={variables}
        real={real}
        embed={{
          title: value.title,
          description: value.description,
          footer: value.footer,
          thumbnail: value.thumbnail,
          color: value.color,
          image: value.image,
        }}
      />
    </div>
  );
}
