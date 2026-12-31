import { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "@tanstack/react-router";
import { useSettings, useUpdateSettings } from "../hooks/useSettings";
import { toast } from "sonner";
import { useDiscardPrompt } from "../../../shared/hooks/useDiscardPrompt";
import { ApiError } from "../../../shared/lib/client";
import { Button } from "../../../shared/ui/button";
import { Input } from "../../../shared/ui/input";
import { Label } from "../../../shared/ui/label";
import { Switch } from "../../../shared/ui/switch";
import { Alert } from "../../../shared/ui/alert";
import { Card } from "../../../shared/ui/card";
import { DiscordSelect } from "../../../shared/ui/discord-select";
import { FormSkeleton } from "../../../shared/ui/skeletons";

export function SettingsForm() {
  const { t } = useTranslation(["settings", "common"]);
  const { guildId } = useParams({ from: "/guild/$guildId" });
  const { data: settings } = useSettings(guildId);
  const updateSettings = useUpdateSettings(guildId);

  const [maxRules, setMaxRules] = useState(25);
  const [globalEnabled, setGlobalEnabled] = useState(true);
  const [logChannelId, setLogChannelId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const maxRulesInvalid =
    !Number.isFinite(maxRules) || maxRules < 1 || maxRules > 100;

  useEffect(() => {
    if (settings) {
      setMaxRules(settings.maxRules);
      setGlobalEnabled(settings.globalEnabled);
      setLogChannelId(settings.logChannelId);
    }
  }, [settings]);

  const { prompt } = useDiscardPrompt(
    settings !== undefined &&
      (maxRules !== settings.maxRules ||
        globalEnabled !== settings.globalEnabled ||
        logChannelId !== settings.logChannelId),
  );

  // Never offer a form of defaults: saving it would overwrite the real settings.
  if (!settings) return <FormSkeleton />;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (maxRulesInvalid) {
      return;
    }

    try {
      await updateSettings.mutateAsync({ maxRules, globalEnabled, logChannelId });
      toast.success(t("actionSystem.saved"));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common:accessibility.error"));
    }
  };

  return (
    <Card className="p-6">
      {prompt}
      <h3 className="mb-6 font-label text-lg font-semibold">{t("actionSystem.title")}</h3>

      {error && (
        <Alert variant="destructive" className="mb-4">{error}</Alert>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <Label htmlFor="maxRules">{t("actionSystem.maxRules")}</Label>
          <Input
            id="maxRules"
            type="number"
            value={maxRules}
            onChange={(e) => setMaxRules(Number(e.target.value))}
            min={1}
            max={100}
            aria-invalid={maxRulesInvalid}
            aria-describedby={maxRulesInvalid ? "maxRules-error" : undefined}
          />
          {maxRulesInvalid && (
            <p id="maxRules-error" className="mt-1 text-xs text-danger">
              {t("actionSystem.maxRulesError")}
            </p>
          )}
        </div>

        <div>
          <Label htmlFor="settings-log-channel">{t("actionSystem.logChannel")}</Label>
          <DiscordSelect
            id="settings-log-channel"
            guildId={guildId}
            type="text"
            value={logChannelId}
            onValueChange={setLogChannelId}
            allowNone
            noneLabel={t("actionSystem.noLogChannel")}
            placeholder={t("actionSystem.noLogChannel")}
            describedBy="settings-log-channel-desc"
          />
          <p id="settings-log-channel-desc" className="mt-1 text-xs text-text-muted">
            {t("actionSystem.logChannelDesc")}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Switch
            id="settings-global-enable"
            checked={globalEnabled}
            onCheckedChange={setGlobalEnabled}
          />
          <Label htmlFor="settings-global-enable" className="mb-0 text-sm">
            {t("actionSystem.globalEnable")}
          </Label>
        </div>

        <Button
          type="submit"
          disabled={updateSettings.isPending || maxRulesInvalid}
        >
          {updateSettings.isPending ? t("actionSystem.saving") : t("actionSystem.save")}
        </Button>
      </form>
    </Card>
  );
}
