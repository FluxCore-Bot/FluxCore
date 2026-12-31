import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { EditorPanel } from "../../../shared/components/EditorPanel";
import { Field } from "../../../shared/components/Field";
import { inRange } from "../../../shared/components/NumberRow";
import { ApiError } from "../../../shared/lib/client";
import { DiscordSelect } from "../../../shared/ui/discord-select";
import { Input } from "../../../shared/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../shared/ui/select";
import { useCreateGiveaway } from "../hooks/useGiveaways";

const MAX_WINNERS = 20;
const UNITS = [
  { value: "m", label: "common:time.minutes", ms: 60_000 },
  { value: "h", label: "common:time.hours", ms: 3_600_000 },
  { value: "d", label: "common:time.days", ms: 86_400_000 },
  { value: "w", label: "common:time.weeks", ms: 604_800_000 },
];
const EMPTY = {
  prize: "",
  channelId: null as string | null,
  winners: "1",
  duration: "1",
  unit: "h",
  roleId: null as string | null,
};

export function GiveawayCreator({ guildId, onClose }: { guildId: string; onClose: () => void }) {
  const { t } = useTranslation(["giveaways", "common"]);
  const createGiveaway = useCreateGiveaway(guildId);
  const [form, setForm] = useState(EMPTY);
  const [tried, setTried] = useState(false);
  const set = (change: Partial<typeof form>) => setForm((now) => ({ ...now, ...change }));

  const required = (field: string) => t("common:form.fieldRequired", { field });
  const problems = {
    prize: form.prize.trim() === "" ? required(t("form.prize")) : undefined,
    channel: form.channelId ? undefined : required(t("form.channel")),
    duration: Number(form.duration) > 0 ? undefined : required(t("form.duration")),
    winners:
      form.winners !== "" && inRange(Number(form.winners), 1, MAX_WINNERS)
        ? undefined
        : t("common:form.numberRange", { min: 1, max: MAX_WINNERS }),
  };
  const shown = tried ? problems : { prize: undefined, channel: undefined, duration: undefined, winners: undefined };

  function save() {
    setTried(true);
    if (!form.channelId || Object.values(problems).some(Boolean)) return;
    createGiveaway.mutate(
      {
        channelId: form.channelId,
        prize: form.prize.trim(),
        winners: Number(form.winners),
        durationMs: Math.round(Number(form.duration) * (UNITS.find((unit) => unit.value === form.unit)?.ms ?? 0)),
        requiredRoleIds: form.roleId ? [form.roleId] : undefined,
      },
      {
        onSuccess: () => {
          toast.success(t("toast.created"));
          onClose();
        },
        onError: (err) => toast.error(err instanceof ApiError ? err.message : t("toast.createFailed")),
      },
    );
  }

  return (
    <EditorPanel
      title={t("actions.create")}
      saveLabel={t("actions.create")}
      saving={createGiveaway.isPending}
      dirty={JSON.stringify(form) !== JSON.stringify(EMPTY)}
      onSave={save}
      onClose={onClose}
    >
      <Field id="giveaway-prize" label={t("form.prize")} error={shown.prize}>
        <Input
          id="giveaway-prize"
          value={form.prize}
          maxLength={256}
          onChange={(e) => set({ prize: e.target.value })}
          aria-invalid={Boolean(shown.prize)}
        />
      </Field>
      <Field id="giveaway-channel" label={t("form.channel")} error={shown.channel}>
        <DiscordSelect
          id="giveaway-channel"
          guildId={guildId}
          type="text"
          value={form.channelId}
          onValueChange={(channelId) => set({ channelId })}
          invalid={Boolean(shown.channel)}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="giveaway-duration" label={t("form.duration")} error={shown.duration}>
          <div className="flex gap-2">
            <Input
              id="giveaway-duration"
              type="number"
              min={1}
              value={form.duration}
              onChange={(e) => set({ duration: e.target.value })}
              aria-invalid={Boolean(shown.duration)}
              className="w-24 shrink-0"
            />
            <Select value={form.unit} onValueChange={(unit) => set({ unit })}>
              <SelectTrigger aria-label={t("form.duration")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {UNITS.map((unit) => (
                  <SelectItem key={unit.value} value={unit.value}>
                    {t(unit.label)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </Field>
        <Field id="giveaway-winners" label={t("form.winnersCount")} error={shown.winners}>
          <Input
            id="giveaway-winners"
            type="number"
            min={1}
            max={MAX_WINNERS}
            value={form.winners}
            onChange={(e) => set({ winners: e.target.value })}
            aria-invalid={Boolean(shown.winners)}
            className="w-24"
          />
        </Field>
      </div>
      <Field id="giveaway-role" label={`${t("form.requiredRole")} (${t("common:labels.optional")})`}>
        <DiscordSelect
          id="giveaway-role"
          guildId={guildId}
          type="role"
          value={form.roleId}
          onValueChange={(roleId) => set({ roleId })}
          allowNone
          noneLabel={t("common:labels.none")}
        />
      </Field>
    </EditorPanel>
  );
}
