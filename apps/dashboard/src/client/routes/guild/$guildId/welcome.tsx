import { useMemo } from "react";
import { useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { usePermissions } from "../../../features/permissions/hooks/usePermissions";
import { MessageSettings, type MessageDraft } from "../../../features/welcome/components/MessageSettings";
import {
  useTestWelcome,
  useUpdateWelcomeConfig,
  useWelcomeConfig,
  type WelcomeConfigData,
} from "../../../features/welcome/hooks/useWelcome";
import {
  createDefaultFarewellImage,
  createDefaultWelcomeImage,
} from "../../../features/welcome/lib/defaultImages";
import { PageHeader } from "../../../shared/components/PageHeader";
import { EmbedEditor } from "../../../shared/components/EmbedEditor";
import { SettingRow, SettingsGroup } from "../../../shared/components/SettingRow";
import { SettingsForm } from "../../../shared/components/SettingsForm";
import { SwitchRow } from "../../../shared/components/SwitchRow";
import { useDraft } from "../../../shared/hooks/useDraft";
import { ApiError } from "../../../shared/lib/client";
import { toastOutcome } from "../../../shared/lib/toastOutcome";
import { Button } from "../../../shared/ui/button";
import { DiscordMultiSelect } from "../../../shared/ui/discord-multi-select";
import { PageSkeleton } from "../../../shared/ui/skeletons";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../shared/ui/tabs";
import { usePreviewContext, welcomeVariables } from "../../../shared/ui/variable-field";

const TABS = ["welcome", "farewell", "dm", "autorole"];

type WelcomeForm = Omit<WelcomeConfigData, "guildId" | "welcomeImageConfig" | "farewellImageConfig"> & {
  welcomeImageConfig: MessageDraft["imageConfig"];
  farewellImageConfig: MessageDraft["imageConfig"];
};

export function WelcomePage() {
  const { t } = useTranslation("welcome");
  const { guildId } = useParams({ from: "/guild/$guildId" });
  const { data: config } = useWelcomeConfig(guildId);
  const { can } = usePermissions(guildId);
  const updateConfig = useUpdateWelcomeConfig(guildId);
  const testWelcome = useTestWelcome(guildId);
  const real = usePreviewContext(guildId);
  const defaults = useMemo(
    () => ({ welcome: createDefaultWelcomeImage(t), farewell: createDefaultFarewellImage(t) }),
    [t],
  );

  const { draft, set, reset, dirty } = useDraft<WelcomeForm>(
    config && {
      welcomeEnabled: config.welcomeEnabled,
      welcomeChannelId: config.welcomeChannelId ?? null,
      welcomeMessage: config.welcomeMessage,
      welcomeMessageStyle: config.welcomeMessageStyle,
      welcomeContent: config.welcomeContent,
      farewellEnabled: config.farewellEnabled,
      farewellChannelId: config.farewellChannelId ?? null,
      farewellMessage: config.farewellMessage,
      farewellMessageStyle: config.farewellMessageStyle,
      farewellContent: config.farewellContent,
      dmEnabled: config.dmEnabled,
      dmMessage: config.dmMessage,
      autoRoleIds: config.autoRoleIds,
      welcomeImageEnabled: config.welcomeImageEnabled,
      welcomeImageConfig: config.welcomeImageConfig ?? defaults.welcome,
      farewellImageEnabled: config.farewellImageEnabled,
      farewellImageConfig: config.farewellImageConfig ?? defaults.farewell,
    },
  );

  if (!config || !draft) return <PageSkeleton stats={0} tabCount={4} content="form" />;

  const save = () =>
    updateConfig.mutate(draft, {
      onSuccess: () => toast.success(t("toast.saved")),
      onError: (err) => toast.error(err instanceof ApiError ? err.message : t("toast.saveFailed")),
    });
  const sendTest = () =>
    testWelcome.mutate(undefined, {
      onSuccess: (done) => toastOutcome(t("toast.testSent"), done),
      onError: (err) => toast.error(err instanceof ApiError ? err.message : t("toast.testFailed")),
    });

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          can("welcome.test.execute") && (
            <Button
              variant="outline"
              onClick={sendTest}
              // The bot sends what is saved, not what is being typed here.
              disabled={testWelcome.isPending || dirty || !config.welcomeEnabled}
            >
              {testWelcome.isPending ? t("sending") : t("sendTest")}
            </Button>
          )
        }
      />

      <SettingsForm
        dirty={dirty}
        saving={updateConfig.isPending}
        readOnly={!can("welcome.config.manage")}
        onSave={save}
        onDiscard={reset}
      >
        <Tabs defaultValue="welcome">
          <TabsList>
            {TABS.map((tab) => (
              <TabsTrigger key={tab} value={tab}>
                {t(`tabs.${tab}`)}
              </TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value="welcome" className="mt-4 space-y-6">
            <MessageSettings
              guildId={guildId}
              kind="welcome"
              real={real}
              value={{
                enabled: draft.welcomeEnabled,
                channelId: draft.welcomeChannelId,
                message: draft.welcomeMessage,
                messageStyle: draft.welcomeMessageStyle,
                content: draft.welcomeContent,
                imageEnabled: draft.welcomeImageEnabled,
                imageConfig: draft.welcomeImageConfig,
              }}
              onChange={(change) => set(forKind("welcome", change))}
            />
          </TabsContent>

          <TabsContent value="farewell" className="mt-4 space-y-6">
            <MessageSettings
              guildId={guildId}
              kind="farewell"
              real={real}
              value={{
                enabled: draft.farewellEnabled,
                channelId: draft.farewellChannelId,
                message: draft.farewellMessage,
                messageStyle: draft.farewellMessageStyle,
                content: draft.farewellContent,
                imageEnabled: draft.farewellImageEnabled,
                imageConfig: draft.farewellImageConfig,
              }}
              onChange={(change) => set(forKind("farewell", change))}
            />
          </TabsContent>

          <TabsContent value="dm" className="mt-4">
            <SettingsGroup>
              <SwitchRow
                id="dm-enabled"
                label={t("dm.title")}
                description={t("dm.description")}
                checked={draft.dmEnabled}
                onChange={(dmEnabled) => set({ dmEnabled })}
              />
              <SettingRow id="dm-embed" label={t("welcome.embedBuilder")} layout="wide">
                <EmbedEditor variables={welcomeVariables} value={draft.dmMessage} onChange={(dmMessage) => set({ dmMessage })} real={real} />
              </SettingRow>
            </SettingsGroup>
          </TabsContent>

          <TabsContent value="autorole" className="mt-4">
            <SettingsGroup>
              <SettingRow
                id="autorole-ids"
                htmlFor="autorole-ids"
                label={t("autorole.title")}
                description={t("autorole.description")}
              >
                <DiscordMultiSelect
                  id="autorole-ids"
                  guildId={guildId}
                  type="role"
                  selectedIds={draft.autoRoleIds}
                  onChange={(autoRoleIds) => set({ autoRoleIds })}
                />
              </SettingRow>
            </SettingsGroup>
          </TabsContent>
        </Tabs>
      </SettingsForm>
    </div>
  );
}

/** One message's settings, under the names the server stores them by. */
function forKind(kind: "welcome" | "farewell", change: Partial<MessageDraft>): Partial<WelcomeForm> {
  const named = Object.entries(change).map(([key, value]) => [kind + key[0].toUpperCase() + key.slice(1), value]);
  return Object.fromEntries(named);
}
