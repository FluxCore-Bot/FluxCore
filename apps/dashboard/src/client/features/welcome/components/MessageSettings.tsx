import { useTranslation } from "react-i18next";
import { Reveal } from "../../../shared/components/Reveal";
import { EmbedEditor } from "../../../shared/components/EmbedEditor";
import { SettingRow, SettingsGroup } from "../../../shared/components/SettingRow";
import { SettingsSection } from "../../../shared/components/SettingsForm";
import { SwitchRow } from "../../../shared/components/SwitchRow";
import { DiscordSelect } from "../../../shared/ui/discord-select";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../shared/ui/select";
import {
  DiscordMessagePreview,
  VariableBrowser,
  VariableEditor,
  welcomeVariables,
  type PreviewRealData,
} from "../../../shared/ui/variable-field";
import type { EmbedConfig, MessageStyle, WelcomeImageSettings } from "../hooks/useWelcome";
import { WelcomeImageEditor } from "./WelcomeImageEditor";

export interface MessageDraft {
  enabled: boolean;
  channelId: string | null;
  message: EmbedConfig;
  messageStyle: MessageStyle;
  content: string;
  imageEnabled: boolean;
  imageConfig: WelcomeImageSettings;
}

interface MessageSettingsProps {
  guildId: string;
  /** Which of the two messages; they have the same settings. */
  kind: "welcome" | "farewell";
  value: MessageDraft;
  onChange: (change: Partial<MessageDraft>) => void;
  real: PreviewRealData;
}

/** The message sent when someone joins or leaves, and the picture with it. */
export function MessageSettings({ guildId, kind, value, onChange, real }: MessageSettingsProps) {
  const { t } = useTranslation(["welcome", "common"]);
  const plain = value.messageStyle === "plain";

  return (
    <>
      <SettingsGroup>
        <SwitchRow
          id={`${kind}-enabled`}
          label={t(`${kind}.title`)}
          description={t(`${kind}.description`)}
          checked={value.enabled}
          onChange={(enabled) => onChange({ enabled })}
        />
        <SettingRow id={`${kind}-channel`} htmlFor={`${kind}-channel`} label={t("common:labels.channel")}>
          <DiscordSelect
            id={`${kind}-channel`}
            guildId={guildId}
            type="text"
            value={value.channelId}
            onValueChange={(channelId) => onChange({ channelId })}
            allowNone
          />
        </SettingRow>
        <SettingRow
          id={`${kind}-style`}
          htmlFor={`${kind}-style`}
          label={t("messageStyle.label")}
          description={t(plain ? "messageStyle.plainHint" : "messageStyle.embedHint")}
        >
          <Select
            value={value.messageStyle}
            onValueChange={(style) => onChange({ messageStyle: style === "embed" ? "embed" : "plain" })}
          >
            <SelectTrigger id={`${kind}-style`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="plain">{t("messageStyle.plain")}</SelectItem>
              <SelectItem value="embed">{t("messageStyle.embed")}</SelectItem>
            </SelectContent>
          </Select>
        </SettingRow>
        {plain ? (
          <SettingRow id={`${kind}-content`} htmlFor={`${kind}-content`} label={t("messageStyle.contentLabel")} layout="wide">
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="space-y-2">
                <VariableEditor
                  id={`${kind}-content`}
                  multiline
                  rows={4}
                  value={value.content}
                  onChange={(content) => onChange({ content })}
                  variables={welcomeVariables}
                  placeholder={t("messageStyle.contentPlaceholder")}
                  maxLength={2000}
                />
                <VariableBrowser
                  variables={welcomeVariables}
                  onInsert={(token) => onChange({ content: value.content + token })}
                />
              </div>
              <DiscordMessagePreview variables={welcomeVariables} real={real} content={value.content} />
            </div>
          </SettingRow>
        ) : (
          <SettingRow id={`${kind}-embed`} label={t("welcome.embedBuilder")} layout="wide">
            <EmbedEditor variables={welcomeVariables} value={value.message} onChange={(message) => onChange({ message })} real={real} />
          </SettingRow>
        )}
      </SettingsGroup>

      <SettingsSection title={t(`${kind}Image.title`)}>
        <SettingsGroup>
          <SwitchRow
            id={`${kind}-image`}
            label={t("common:actions.enable")}
            description={t(`${kind}Image.description`)}
            checked={value.imageEnabled}
            onChange={(imageEnabled) => onChange({ imageEnabled })}
          />
          <Reveal when={value.imageEnabled}>
            <div className="py-5">
              <WelcomeImageEditor
                guildId={guildId}
                settings={value.imageConfig}
                onChange={(imageConfig) => onChange({ imageConfig })}
                type={kind}
              />
            </div>
          </Reveal>
        </SettingsGroup>
      </SettingsSection>
    </>
  );
}
