import { useTranslation } from "react-i18next";
import { Button } from "../../../shared/ui/button";
import { DatePicker } from "../../../shared/ui/date-picker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../shared/ui/select";
import { ACTION_KEYS, hasFilters, type CaseSearch } from "../lib/caseSearch";
import { MemberFilter } from "./MemberFilter";

interface CaseFiltersProps {
  guildId: string;
  search: CaseSearch;
  onChange: (change: CaseSearch) => void;
  onClear: () => void;
}

export function CaseFilters({ guildId, search, onChange, onClear }: CaseFiltersProps) {
  const { t } = useTranslation("moderation");
  const actionLabel = search.action ? t(`actions.${search.action}`) : t("filter.allActions");

  return (
    <div className="flex flex-wrap items-center gap-3">
      <MemberFilter
        guildId={guildId}
        label={t("common:labels.member")}
        anyLabel={t("filter.anyMember")}
        value={search.user ?? ""}
        onChange={(id) => onChange({ user: id || undefined })}
      />
      <MemberFilter
        guildId={guildId}
        label={t("table.moderator")}
        anyLabel={t("filter.anyModerator")}
        value={search.moderator ?? ""}
        onChange={(id) => onChange({ moderator: id || undefined })}
      />
      <Select
        value={search.action ?? "all"}
        onValueChange={(value) => onChange({ action: ACTION_KEYS.find((key) => key === value) })}
      >
        <SelectTrigger className="w-full pointer-coarse:h-11 sm:w-36" aria-label={`${t("table.action")}: ${actionLabel}`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{t("filter.allActions")}</SelectItem>
          {ACTION_KEYS.map((key) => (
            <SelectItem key={key} value={key}>
              {t(`actions.${key}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <DatePicker
        className="pointer-coarse:h-11 sm:w-48"
        label={t("filter.from")}
        value={search.from}
        max={search.to}
        onChange={(from) => onChange({ from })}
      />
      <DatePicker
        className="pointer-coarse:h-11 sm:w-48"
        label={t("filter.to")}
        value={search.to}
        min={search.from}
        onChange={(to) => onChange({ to })}
      />
      {hasFilters(search) && (
        <Button variant="ghost" className="pointer-coarse:h-11" onClick={onClear}>
          {t("filter.clear")}
        </Button>
      )}
    </div>
  );
}
