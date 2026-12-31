import { useState, useEffect } from "react";
import { useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useDiscardPrompt } from "../../../shared/hooks/useDiscardPrompt";
import { ApiError } from "../../../shared/lib/client";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { EmptyState } from "../../../shared/components/EmptyState";
import { ChannelName, RoleName } from "../../../shared/components/ChannelName";
import { MemberName } from "../../../shared/components/MemberName";
import { usePeople } from "../../../shared/hooks/usePeople";
import { LoadError } from "../../../shared/components/LoadError";
import { PageHeader } from "../../../shared/components/PageHeader";
import {
  useLeaderboard,
  useLevelSettings,
  useUpdateLevelSettings,
  useLevelRewards,
  useAddLevelReward,
  useRemoveLevelReward,
} from "../../../features/leveling/hooks/useLeveling";
import { Button } from "../../../shared/ui/button";
import { Input } from "../../../shared/ui/input";
import { Label } from "../../../shared/ui/label";
import { Card } from "../../../shared/ui/card";
import { Switch } from "../../../shared/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../shared/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../../shared/ui/table";
import { Separator } from "../../../shared/ui/separator";
import { Icon } from "../../../shared/components/Icon";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../shared/ui/tabs";
import { StatsCard } from "../../../shared/components/StatsCard";
import { DiscordSelect } from "../../../shared/ui/discord-select";
import { DiscordMultiSelect } from "../../../shared/ui/discord-multi-select";
import { PageSkeleton, TableSkeleton, FormSkeleton } from "../../../shared/ui/skeletons";
import { VariableEditor, VariableBrowser, DiscordMessagePreview, usePreviewContext, levelingVariables } from "../../../shared/ui/variable-field";
import { Users, Award, Power, Loader2 } from "lucide-react";
import { formatNumber } from "../../../shared/lib/format";

function formatVoiceTime(minutes: number, t: (key: string, opts?: Record<string, unknown>) => string): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours === 0) return t("formatters.voiceTimeMinutesOnly", { minutes: mins });
  return t("formatters.voiceTime", { hours, minutes: mins });
}

export function LevelingPage() {
  const { guildId } = useParams({ from: "/guild/$guildId" });
  const { t } = useTranslation(["leveling", "common", "warnings"]);
  const [page, setPage] = useState(1);

  // Leaderboard
  const { data: leaderboardData, isLoading: leaderboardLoading } = useLeaderboard(guildId, {
    page,
    limit: 10,
  });

  // Settings
  const { data: settings, isLoading: settingsLoading, error: settingsError, refetch: refetchSettings } = useLevelSettings(guildId);
  const updateSettings = useUpdateLevelSettings(guildId);

  // Rewards
  const { data: rewards, isLoading: rewardsLoading, error: rewardsError, refetch: refetchRewards } = useLevelRewards(guildId);
  const addReward = useAddLevelReward(guildId);
  const removeReward = useRemoveLevelReward(guildId);

  // Reward form state
  const [newRewardLevel, setNewRewardLevel] = useState("");
  const [newRewardRole, setNewRewardRole] = useState<string | null>(null);

  // Exclusion form state
  const [noXpChannels, setNoXpChannels] = useState<string[]>([]);
  const [noXpRoles, setNoXpRoles] = useState<string[]>([]);

  // Local number-input state (committed on blur, not per keystroke)
  const [xpPerMessageInput, setXpPerMessageInput] = useState("");
  const [xpCooldownInput, setXpCooldownInput] = useState("");
  const [voiceXpPerMinuteInput, setVoiceXpPerMinuteInput] = useState("");

  // Multiplier form state
  const [multiplierType, setMultiplierType] = useState<"channels" | "roles">("channels");
  const [multiplierId, setMultiplierId] = useState("");
  const [multiplierValue, setMultiplierValue] = useState("");

  // Destructive-action confirmation state
  const [rewardDeleteId, setRewardDeleteId] = useState<number | null>(null);
  const [multiplierDeleteTarget, setMultiplierDeleteTarget] = useState<
    { type: "channels" | "roles"; id: string } | null
  >(null);

  const real = usePreviewContext(guildId);

  useEffect(() => {
    if (settings) {
      setNoXpChannels(settings.noXpChannels ?? []);
      setNoXpRoles(settings.noXpRoles ?? []);
      setXpPerMessageInput(String(settings.xpPerMessage));
      setXpCooldownInput(String(settings.xpCooldownSeconds));
      setVoiceXpPerMinuteInput(String(settings.voiceXpPerMinute));
    }
  }, [settings]);

  const totalPages = leaderboardData
    ? Math.max(1, Math.ceil(leaderboardData.total / 10))
    : 1;

  function handleToggleSetting(key: "enabled" | "voiceXpEnabled" | "announceEnabled", value: boolean) {
    updateSettings.mutate(
      { [key]: value },
      {
        onError: (err) =>
          toast.error(err instanceof ApiError ? err.message : t("toast.saveFailed")),
      },
    );
  }

  function handleNumberSetting(key: "xpPerMessage" | "xpCooldownSeconds" | "voiceXpPerMinute", value: string) {
    const num = parseInt(value, 10);
    if (!Number.isFinite(num) || num < 0) return;
    updateSettings.mutate(
      { [key]: num },
      {
        onError: (err) =>
          toast.error(err instanceof ApiError ? err.message : t("toast.saveFailed")),
      },
    );
  }

  // Choosing "a specific channel" saves nothing until a channel is picked.
  const [pickingChannel, setPickingChannel] = useState(false);
  const saved = settings?.announceChannel ?? null;
  const announceChannelId = saved && saved !== "dm" ? saved : null;
  const destination =
    announceChannelId || pickingChannel ? "channel" : saved === "dm" ? "dm" : "same";

  function saveAnnounceChannel(announceChannel: string | null) {
    updateSettings.mutate(
      { announceChannel },
      {
        onSuccess: () => setPickingChannel(false),
        onError: (err) =>
          toast.error(err instanceof ApiError ? err.message : t("toast.saveFailed")),
      },
    );
  }

  function handleAnnounceChannelChange(value: string) {
    setPickingChannel(value === "channel");
    if (value === "same") saveAnnounceChannel(null);
    if (value === "dm") saveAnnounceChannel("dm");
  }

  const people = usePeople(guildId, (leaderboardData?.entries ?? []).map((entry) => entry.userId));

  function handleAnnounceMessageChange(value: string) {
    updateSettings.mutate(
      { announceMessage: value },
      {
        onError: (err) =>
          toast.error(err instanceof ApiError ? err.message : t("toast.saveFailed")),
      },
    );
  }

  function handleAddReward() {
    const level = parseInt(newRewardLevel, 10);
    if (!Number.isFinite(level) || level < 1 || level > 100) {
      toast.error(t("toast.levelValidation"));
      return;
    }
    if (!newRewardRole) {
      toast.error(t("toast.roleIdRequired"));
      return;
    }
    addReward.mutate(
      { level, roleId: newRewardRole },
      {
        onSuccess: () => {
          toast.success(t("toast.rewardAdded"));
          setNewRewardLevel("");
          setNewRewardRole(null);
        },
        onError: (err) =>
          toast.error(err instanceof ApiError ? err.message : t("toast.rewardAddFailed")),
      },
    );
  }

  function handleRemoveReward(id: number) {
    setRewardDeleteId(id);
  }

  function confirmRemoveReward() {
    if (rewardDeleteId === null) return;
    removeReward.mutate(rewardDeleteId, {
      onSuccess: () => toast.success(t("toast.rewardRemoved")),
      onError: (err) =>
        toast.error(err instanceof ApiError ? err.message : t("toast.rewardRemoveFailed")),
    });
    setRewardDeleteId(null);
  }

  const { prompt } = useDiscardPrompt(
    settings !== undefined &&
      JSON.stringify([noXpChannels, noXpRoles]) !==
        JSON.stringify([settings.noXpChannels ?? [], settings.noXpRoles ?? []]),
  );

  function handleSaveExclusions() {
    updateSettings.mutate(
      { noXpChannels: noXpChannels, noXpRoles: noXpRoles },
      {
        onSuccess: () => toast.success(t("toast.exclusionUpdated")),
        onError: (err) =>
          toast.error(err instanceof ApiError ? err.message : t("toast.exclusionFailed")),
      },
    );
  }

  function handleAddMultiplier() {
    if (!multiplierId || !multiplierValue.trim()) {
      toast.error(t("toast.multiplierIdRequired"));
      return;
    }
    const val = parseFloat(multiplierValue);
    if (!Number.isFinite(val) || val <= 0 || val > 10) {
      toast.error(t("toast.multiplierRange"));
      return;
    }

    const currentMultipliers = settings?.xpMultipliers ?? {};
    const updated = {
      ...currentMultipliers,
      [multiplierType]: {
        ...(currentMultipliers[multiplierType] ?? {}),
        [multiplierId]: val,
      },
    };

    updateSettings.mutate(
      { xpMultipliers: updated },
      {
        onSuccess: () => {
          toast.success(t("toast.multiplierAdded"));
          setMultiplierId("");
          setMultiplierValue("");
        },
        onError: (err) =>
          toast.error(err instanceof ApiError ? err.message : t("toast.multiplierAddFailed")),
      },
    );
  }

  function handleRemoveMultiplier(type: "channels" | "roles", id: string) {
    setMultiplierDeleteTarget({ type, id });
  }

  function confirmRemoveMultiplier() {
    if (!multiplierDeleteTarget) return;
    const { type, id } = multiplierDeleteTarget;
    const currentMultipliers = settings?.xpMultipliers ?? {};
    const group = { ...(currentMultipliers[type] ?? {}) };
    delete group[id];
    const updated = {
      ...currentMultipliers,
      [type]: group,
    };

    updateSettings.mutate(
      { xpMultipliers: updated },
      {
        onSuccess: () => toast.success(t("toast.multiplierRemoved")),
        onError: (err) =>
          toast.error(err instanceof ApiError ? err.message : t("toast.multiplierRemoveFailed")),
      },
    );
    setMultiplierDeleteTarget(null);
  }

  if (leaderboardLoading && settingsLoading && rewardsLoading) {
    return <PageSkeleton stats={3} tabCount={5} content="table" />;
  }

  return (
    <div className="space-y-8">
      {prompt}
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
      />

      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatsCard
          label={t("stats.rankedMembers")}
          value={leaderboardLoading ? "..." : leaderboardData?.total ?? "\u2014"}
          icon={Users}
          accent="primary"
        />
        <StatsCard
          label={t("stats.roleRewards")}
          value={rewardsLoading ? "..." : rewards?.length ?? "\u2014"}
          icon={Award}
          accent="secondary"
        />
        <StatsCard
          label={t("stats.systemStatus")}
          value={settingsLoading ? "..." : !settings ? "\u2014" : settings.enabled ? t("stats.enabled") : t("stats.disabled")}
          icon={Power}
          accent={!settings ? "neutral" : settings.enabled ? "success" : "danger"}
        />
      </div>

      <Tabs defaultValue="leaderboard">
        <TabsList>
          <TabsTrigger value="leaderboard">{t("tabs.leaderboard")}</TabsTrigger>
          <TabsTrigger value="settings">{t("tabs.settings")}</TabsTrigger>
          <TabsTrigger value="rewards">{t("tabs.roleRewards")}</TabsTrigger>
          <TabsTrigger value="exclusions">{t("tabs.exclusions")}</TabsTrigger>
          <TabsTrigger value="multipliers">{t("tabs.multipliers")}</TabsTrigger>
        </TabsList>

        {/* Leaderboard */}
        <TabsContent value="leaderboard">
          <Card className="bg-surface-container p-6 glass-edge">
            {leaderboardLoading ? (
              <TableSkeleton columns={6} />
            ) : leaderboardData && leaderboardData.entries.length > 0 ? (
              <>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-16">{t("table.rank")}</TableHead>
                        <TableHead>{t("warnings:table.user")}</TableHead>
                        <TableHead>{t("table.level")}</TableHead>
                        <TableHead>{t("table.xp")}</TableHead>
                        <TableHead>{t("table.messages")}</TableHead>
                        <TableHead>{t("table.voiceTime")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {leaderboardData.entries.map((entry, i) => (
                        <TableRow key={entry.userId}>
                          <TableCell className="font-mono text-xs font-bold">
                            #{(page - 1) * 10 + i + 1}
                          </TableCell>
                          <TableCell><MemberName guildId={guildId} id={entry.userId} people={people} /></TableCell>
                          <TableCell className="font-bold">{entry.level}</TableCell>
                          <TableCell>{formatNumber(entry.xp)}</TableCell>
                          <TableCell>{formatNumber(entry.messageCount)}</TableCell>
                          <TableCell>{formatVoiceTime(entry.voiceMinutes, t)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {totalPages > 1 && (
                  <div className="mt-4 flex items-center justify-between">
                    <p className="text-sm text-text-muted">
                      {t("pagination.pageInfo", { page, totalPages, total: leaderboardData.total })}
                    </p>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        disabled={page <= 1}
                      >
                        {t("pagination.previous")}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        disabled={page >= totalPages}
                      >
                        {t("pagination.next")}
                      </Button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <EmptyState
                icon="star"
                title={t("tabs.leaderboard")}
                description={t("emptyLeaderboard")}
              />
            )}
          </Card>
        </TabsContent>

        {/* Settings */}
        <TabsContent value="settings">
          <Card className="bg-surface-container p-6 glass-edge">
            <h3 className="mb-4 font-label text-lg font-semibold">{t("settings.title")}</h3>

            {settingsLoading ? (
              <FormSkeleton rows={6} />
            ) : settings ? (
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium">{t("settings.enabled")}</p>
                    <p className="text-sm text-text-muted">
                      {t("settings.enabledDesc")}
                    </p>
                  </div>
                  <Switch aria-label={t("settings.enabled")}
                    checked={settings.enabled}
                    onCheckedChange={(checked) => handleToggleSetting("enabled", checked)}
                  />
                </div>

                <Separator />

                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium">{t("settings.xpPerMessage")}</p>
                    <p className="text-sm text-text-muted">
                      {t("settings.xpPerMessageDesc")}
                    </p>
                  </div>
                  <Input
                    aria-label={t("settings.xpPerMessage")}
                    type="number"
                    min={1}
                    max={1000}
                    value={xpPerMessageInput}
                    onChange={(e) => setXpPerMessageInput(e.target.value)}
                    onBlur={(e) => handleNumberSetting("xpPerMessage", e.target.value)}
                    className="w-24"
                  />
                </div>

                <Separator />

                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium">{t("settings.xpCooldown")}</p>
                    <p className="text-sm text-text-muted">
                      {t("settings.xpCooldownDesc")}
                    </p>
                  </div>
                  <Input
                    aria-label={t("settings.xpCooldown")}
                    type="number"
                    min={0}
                    max={3600}
                    value={xpCooldownInput}
                    onChange={(e) => setXpCooldownInput(e.target.value)}
                    onBlur={(e) => handleNumberSetting("xpCooldownSeconds", e.target.value)}
                    className="w-24"
                  />
                </div>

                <Separator />

                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium">{t("settings.voiceXpEnabled")}</p>
                    <p className="text-sm text-text-muted">
                      {t("settings.voiceXpEnabledDesc")}
                    </p>
                  </div>
                  <Switch aria-label={t("settings.voiceXpEnabled")}
                    checked={settings.voiceXpEnabled}
                    onCheckedChange={(checked) => handleToggleSetting("voiceXpEnabled", checked)}
                  />
                </div>

                {settings.voiceXpEnabled && (
                  <>
                    <Separator />
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium">{t("settings.voiceXpPerMinute")}</p>
                        <p className="text-sm text-text-muted">
                          {t("settings.voiceXpPerMinuteDesc")}
                        </p>
                      </div>
                      <Input
                        aria-label={t("settings.voiceXpPerMinute")}
                        type="number"
                        min={0}
                        max={100}
                        value={voiceXpPerMinuteInput}
                        onChange={(e) => setVoiceXpPerMinuteInput(e.target.value)}
                        onBlur={(e) => handleNumberSetting("voiceXpPerMinute", e.target.value)}
                        className="w-24"
                      />
                    </div>
                  </>
                )}

                <Separator />

                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium">{t("settings.levelUpAnnouncements")}</p>
                    <p className="text-sm text-text-muted">
                      {t("settings.levelUpAnnouncementsDesc")}
                    </p>
                  </div>
                  <Switch aria-label={t("settings.levelUpAnnouncements")}
                    checked={settings.announceEnabled}
                    onCheckedChange={(checked) => handleToggleSetting("announceEnabled", checked)}
                  />
                </div>

                {settings.announceEnabled && (
                  <>
                    <Separator />
                    <div className="space-y-3">
                      <div>
                        <Label htmlFor="leveling-field-1">{t("settings.announceDest")}</Label>
                        <Select
                          value={destination}
                          onValueChange={handleAnnounceChannelChange}
                        >
                          <SelectTrigger id="leveling-field-1" className="w-64">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="same">{t("settings.announceDestSameChannel")}</SelectItem>
                            <SelectItem value="dm">{t("settings.announceDestDM")}</SelectItem>
                            <SelectItem value="channel">{t("settings.announceDestChannel")}</SelectItem>
                          </SelectContent>
                        </Select>
                        {destination === "channel" && (
                          <div className="mt-3 max-w-sm">
                            <Label htmlFor="announce-channel">{t("common:labels.channel")}</Label>
                            <DiscordSelect
                              id="announce-channel"
                              guildId={guildId}
                              type="text"
                              value={announceChannelId}
                              onValueChange={(id) => id && saveAnnounceChannel(id)}
                            />
                          </div>
                        )}
                      </div>
                      <div className="space-y-2">
                        <Label>{t("settings.announceMessage")}</Label>
                        <VariableEditor
                          multiline
                          value={settings.announceMessage}
                          onChange={(v) => handleAnnounceMessageChange(v)}
                          variables={levelingVariables}
                          placeholder={t("settings.announceMessagePlaceholder")}
                        />
                        <VariableBrowser
                          variables={levelingVariables}
                          onInsert={(tok) => handleAnnounceMessageChange(settings.announceMessage + tok)}
                        />
                        <DiscordMessagePreview
                          variables={levelingVariables}
                          real={real}
                          content={settings.announceMessage}
                        />
                      </div>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <LoadError error={settingsError} onRetry={() => void refetchSettings()} />
            )}
          </Card>
        </TabsContent>

        {/* Role Rewards */}
        <TabsContent value="rewards">
          <Card className="bg-surface-container p-6 glass-edge">
            <h3 className="mb-4 font-label text-lg font-semibold">{t("roleRewards.title")}</h3>
            <p className="mb-4 text-sm text-text-muted">
              {t("roleRewards.description")}
            </p>

            {rewardsLoading ? (
              <TableSkeleton columns={3} />
            ) : !rewards ? (
              <LoadError error={rewardsError} onRetry={() => void refetchRewards()} />
            ) : rewards.length > 0 ? (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("roleRewards.level")}</TableHead>
                      <TableHead>{t("common:labels.role")}</TableHead>
                      <TableHead className="w-16" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rewards.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="font-bold">{t("roleRewards.levelPrefix", { level: r.level })}</TableCell>
                        <TableCell><RoleName guildId={guildId} id={r.roleId} /></TableCell>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleRemoveReward(r.id)}
                            disabled={removeReward.isPending}
                            title={t("common:actions.remove")}
                            aria-label={t("common:actions.remove")}
                          >
                            <Icon name="delete" size={16} className="text-danger" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <EmptyState
                icon="star"
                title={t("roleRewards.title")}
                description={t("roleRewards.noRewards")}
              />
            )}

            {rewards && (
              <>
                <Separator className="my-6" />

                <h4 className="mb-3 font-label text-sm font-semibold">{t("roleRewards.addRewardTitle")}</h4>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div>
                    <Label htmlFor="reward-level">{t("roleRewards.level")}</Label>
                    <Input
                      id="reward-level"
                      type="number"
                      min={1}
                      max={100}
                      placeholder={t("roleRewards.levelPlaceholder")}
                      value={newRewardLevel}
                      onChange={(e) => setNewRewardLevel(e.target.value)}
                      className="w-24"
                    />
                  </div>
                  <div>
                    <Label htmlFor="reward-role">{t("common:labels.role")}</Label>
                    <DiscordSelect id="reward-role"
                      guildId={guildId}
                      type="role"
                      value={newRewardRole}
                      onValueChange={setNewRewardRole}
                      placeholder={t("roleRewards.rolePlaceholder")}
                      className="w-48"
                    />
                  </div>
                  <Button
                    onClick={handleAddReward}
                    disabled={addReward.isPending}
                  >
                    {addReward.isPending && (
                      <Loader2 size={16} strokeWidth={1.5} className="me-1 animate-spin" aria-hidden="true" />
                    )}
                    {addReward.isPending ? t("common:actions.loading") : t("roleRewards.addReward")}
                  </Button>
                </div>
              </>
            )}
          </Card>
        </TabsContent>

        {/* Exclusions */}
        <TabsContent value="exclusions">
          {settings ? (
            <Card className="bg-surface-container p-6 glass-edge">
              <h3 className="mb-4 font-label text-lg font-semibold">{t("exclusions.title")}</h3>
              <p className="mb-4 text-sm text-text-muted">
                {t("exclusions.description")}
              </p>

              <div className="space-y-4">
                <div>
                  <Label htmlFor="leveling-field-2">{t("exclusions.noXpChannels")}</Label>
                  <DiscordMultiSelect id="leveling-field-2"
                    guildId={guildId}
                    type="text"
                    selectedIds={noXpChannels}
                    onChange={setNoXpChannels}
                    placeholder={t("exclusions.noXpChannelsPlaceholder")}
                  />
                </div>
                <div>
                  <Label htmlFor="leveling-field-3">{t("exclusions.noXpRoles")}</Label>
                  <DiscordMultiSelect id="leveling-field-3"
                    guildId={guildId}
                    type="role"
                    selectedIds={noXpRoles}
                    onChange={setNoXpRoles}
                    placeholder={t("exclusions.noXpRolesPlaceholder")}
                  />
                </div>
                <Button
                  onClick={handleSaveExclusions}
                  disabled={updateSettings.isPending}
                >
                  {updateSettings.isPending && (
                    <Loader2 size={16} strokeWidth={1.5} className="me-1 animate-spin" aria-hidden="true" />
                  )}
                  {updateSettings.isPending ? t("common:actions.loading") : t("exclusions.save")}
                </Button>
              </div>
            </Card>
          ) : (
            <LoadError error={settingsError} onRetry={() => void refetchSettings()} />
          )}
        </TabsContent>

        {/* Multipliers */}
        <TabsContent value="multipliers">
          {settings ? (
            <Card className="bg-surface-container p-6 glass-edge">
              <h3 className="mb-4 font-label text-lg font-semibold">{t("multipliers.title")}</h3>
              <p className="mb-4 text-sm text-text-muted">
                {t("multipliers.description")}
              </p>

              {/* Current multipliers */}
              {settings?.xpMultipliers && (
                <div className="mb-6 space-y-4">
                  {settings.xpMultipliers.channels &&
                    Object.entries(settings.xpMultipliers.channels).length > 0 && (
                      <div>
                        <h4 className="mb-2 font-label text-sm font-semibold">{t("multipliers.channelMultipliers")}</h4>
                        <div className="overflow-x-auto">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>{t("common:labels.channel")}</TableHead>
                                <TableHead>{t("multipliers.multiplier")}</TableHead>
                                <TableHead className="w-16" />
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {Object.entries(settings.xpMultipliers.channels).map(
                                ([id, value]) => (
                                  <TableRow key={id}>
                                    <TableCell><ChannelName guildId={guildId} id={id} /></TableCell>
                                    <TableCell>{t("multipliers.multiplierSuffix", { value })}</TableCell>
                                    <TableCell>
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => handleRemoveMultiplier("channels", id)}
                                        title={t("common:actions.remove")}
                                        aria-label={t("common:actions.remove")}
                                      >
                                        <Icon name="delete" size={16} className="text-danger" />
                                      </Button>
                                    </TableCell>
                                  </TableRow>
                                ),
                              )}
                            </TableBody>
                          </Table>
                        </div>
                      </div>
                    )}

                  {settings.xpMultipliers.roles &&
                    Object.entries(settings.xpMultipliers.roles).length > 0 && (
                      <div>
                        <h4 className="mb-2 font-label text-sm font-semibold">{t("multipliers.roleMultipliers")}</h4>
                        <div className="overflow-x-auto">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>{t("common:labels.role")}</TableHead>
                                <TableHead>{t("multipliers.multiplier")}</TableHead>
                                <TableHead className="w-16" />
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {Object.entries(settings.xpMultipliers.roles).map(
                                ([id, value]) => (
                                  <TableRow key={id}>
                                    <TableCell><RoleName guildId={guildId} id={id} /></TableCell>
                                    <TableCell>{t("multipliers.multiplierSuffix", { value })}</TableCell>
                                    <TableCell>
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => handleRemoveMultiplier("roles", id)}
                                        title={t("common:actions.remove")}
                                        aria-label={t("common:actions.remove")}
                                      >
                                        <Icon name="delete" size={16} className="text-danger" />
                                      </Button>
                                    </TableCell>
                                  </TableRow>
                                ),
                              )}
                            </TableBody>
                          </Table>
                        </div>
                      </div>
                    )}
                </div>
              )}

              <Separator className="my-6" />

              <h4 className="mb-3 font-label text-sm font-semibold">{t("multipliers.addTitle")}</h4>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div>
                  <Label htmlFor="leveling-field-4">{t("multipliers.type")}</Label>
                  <Select value={multiplierType} onValueChange={(v) => setMultiplierType(v as "channels" | "roles")}>
                    <SelectTrigger id="leveling-field-4" className="w-32">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="channels">{t("multipliers.typeChannel")}</SelectItem>
                      <SelectItem value="roles">{t("multipliers.typeRole")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="leveling-field-5">{t("multipliers.id")}</Label>
                  <DiscordSelect id="leveling-field-5"
                    guildId={guildId}
                    type={multiplierType === "channels" ? "text" : "role"}
                    value={multiplierId || null}
                    onValueChange={(v) => setMultiplierId(v ?? "")}
                    placeholder={t("multipliers.idPlaceholder")}
                  />
                </div>
                <div>
                  <Label htmlFor="multiplier-value">{t("multipliers.value")}</Label>
                  <Input
                    id="multiplier-value"
                    type="number"
                    min={0.1}
                    max={10}
                    step={0.1}
                    placeholder={t("multipliers.valuePlaceholder")}
                    value={multiplierValue}
                    onChange={(e) => setMultiplierValue(e.target.value)}
                    className="w-24"
                  />
                </div>
                <Button
                  onClick={handleAddMultiplier}
                  disabled={updateSettings.isPending}
                >
                  {updateSettings.isPending && (
                    <Loader2 size={16} strokeWidth={1.5} className="me-1 animate-spin" aria-hidden="true" />
                  )}
                  {updateSettings.isPending ? t("common:actions.loading") : t("multipliers.add")}
                </Button>
              </div>
            </Card>
          ) : (
            <LoadError error={settingsError} onRetry={() => void refetchSettings()} />
          )}
        </TabsContent>
      </Tabs>

      {/* Remove Reward Confirmation */}
      <ConfirmDialog
        open={rewardDeleteId !== null}
        onOpenChange={(open) => { if (!open) setRewardDeleteId(null); }}
        title={t("common:actions.remove", { defaultValue: "Remove Reward" })}
        description={t("confirmRemoveReward")}
        confirmLabel={t("common:actions.remove", { defaultValue: "Remove" })}
        destructive
        onConfirm={confirmRemoveReward}
      />

      {/* Remove Multiplier Confirmation */}
      <ConfirmDialog
        open={multiplierDeleteTarget !== null}
        onOpenChange={(open) => { if (!open) setMultiplierDeleteTarget(null); }}
        title={t("common:actions.remove", { defaultValue: "Remove Multiplier" })}
        description={t("confirmRemoveMultiplier")}
        confirmLabel={t("common:actions.remove", { defaultValue: "Remove" })}
        destructive
        onConfirm={confirmRemoveMultiplier}
      />
    </div>
  );
}
