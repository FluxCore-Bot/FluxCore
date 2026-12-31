import { useState } from "react";
import { useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { usePermissions } from "../../../features/permissions/hooks/usePermissions";
import { RaidEvents } from "../../../features/security/components/RaidEvents";
import { SecuritySettings } from "../../../features/security/components/SecuritySettings";
import { useAntiRaidConfig, useLiftLockdown } from "../../../features/security/hooks/useAntiRaid";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { PageHeader } from "../../../shared/components/PageHeader";
import { ApiError } from "../../../shared/lib/client";
import { Alert } from "../../../shared/ui/alert";
import { Badge } from "../../../shared/ui/badge";
import { Button } from "../../../shared/ui/button";
import { PageSkeleton } from "../../../shared/ui/skeletons";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../shared/ui/tabs";

export function SecurityPage() {
  const { guildId } = useParams({ from: "/guild/$guildId" });
  const { t } = useTranslation(["security", "common"]);
  const { data: config } = useAntiRaidConfig(guildId);
  const liftLockdown = useLiftLockdown(guildId);
  const [lifting, setLifting] = useState(false);
  const canManage = usePermissions(guildId).can("security.config.manage");

  if (!config) return <PageSkeleton stats={0} tabCount={2} content="form" rows={6} />;

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} subtitle={t("subtitle")} />

      {config.lockdownActive && (
        <Alert variant="destructive" className="flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="font-medium">{t("lockdown.active")}</p>
          {canManage && (
            <Button variant="outline" size="sm" onClick={() => setLifting(true)} disabled={liftLockdown.isPending}>
              {t("lockdown.disableButton")}
            </Button>
          )}
        </Alert>
      )}
      <ConfirmDialog
        open={lifting}
        onOpenChange={setLifting}
        title={t("lockdown.disableButton")}
        description={t("lockdown.liftDesc")}
        confirmLabel={t("lockdown.disableButton")}
        onConfirm={() =>
          liftLockdown.mutate(undefined, {
            onSuccess: () => toast.success(t("toast.lockdownDisabled")),
            onError: (err) => toast.error(err instanceof ApiError ? err.message : t("toast.lockdownFailed")),
          })
        }
      />

      <Tabs defaultValue="settings">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <TabsList>
            <TabsTrigger value="settings">{t("common:nav.settings")}</TabsTrigger>
            <TabsTrigger value="events">{t("sections.events")}</TabsTrigger>
          </TabsList>
          {!config.enabled && (
            <Badge variant="warning">
              {t("antiRaid.title")}: {t("common:labels.disabled")}
            </Badge>
          )}
        </div>
        {/* Stays mounted, so looking at another tab does not drop unsaved edits. */}
        <TabsContent value="settings" forceMount className="mt-4 data-[state=inactive]:hidden">
          <SecuritySettings guildId={guildId} config={config} />
        </TabsContent>
        <TabsContent value="events" className="mt-4">
          <RaidEvents guildId={guildId} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
