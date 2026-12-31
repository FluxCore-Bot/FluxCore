import { useTranslation } from "react-i18next";
import { EmptyState } from "../../../shared/components/EmptyState";
import { ListTable } from "../../../shared/components/ListTable";
import { MemberName } from "../../../shared/components/MemberName";
import { Pagination } from "../../../shared/components/Pagination";
import { usePeople } from "../../../shared/hooks/usePeople";
import { formatNumber } from "../../../shared/lib/format";
import { TableSkeleton } from "../../../shared/ui/skeletons";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../shared/ui/table";
import { useLeaderboard } from "../hooks/useLeveling";

export const RANKS_PER_PAGE = 10;

interface LeaderboardProps {
  guildId: string;
  page: number;
  onPage: (page: number) => void;
}

export function Leaderboard({ guildId, page, onPage }: LeaderboardProps) {
  const { t } = useTranslation(["leveling", "warnings"]);
  const { data, isLoading } = useLeaderboard(guildId, { page, limit: RANKS_PER_PAGE });
  const people = usePeople(guildId, (data?.entries ?? []).map((entry) => entry.userId));

  const voiceTime = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    return hours === 0
      ? t("formatters.voiceTimeMinutesOnly", { minutes })
      : t("formatters.voiceTime", { hours, minutes: minutes % 60 });
  };

  if (isLoading) return <TableSkeleton columns={6} />;
  if (!data?.entries.length) return <EmptyState icon="star" title={t("emptyLeaderboard")} />;

  return (
    <div className="space-y-4">
      <ListTable>
        <TableHeader>
          <TableRow>
            <TableHead>{t("table.rank")}</TableHead>
            <TableHead>{t("warnings:table.user")}</TableHead>
            <TableHead className="text-end">{t("table.level")}</TableHead>
            <TableHead className="hidden text-end sm:table-cell">{t("table.xp")}</TableHead>
            <TableHead className="hidden text-end md:table-cell">{t("table.messages")}</TableHead>
            <TableHead className="hidden text-end md:table-cell">{t("table.voiceTime")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className="tabular-nums">
          {data.entries.map((entry, i) => (
            <TableRow key={entry.userId}>
              <TableCell className="text-text-muted">#{(page - 1) * RANKS_PER_PAGE + i + 1}</TableCell>
              <TableCell>
                <MemberName guildId={guildId} id={entry.userId} people={people} />
              </TableCell>
              <TableCell className="text-end font-semibold">{entry.level}</TableCell>
              <TableCell className="hidden text-end sm:table-cell">{formatNumber(entry.xp)}</TableCell>
              <TableCell className="hidden text-end md:table-cell">{formatNumber(entry.messageCount)}</TableCell>
              <TableCell className="hidden text-end whitespace-nowrap md:table-cell">
                {voiceTime(entry.voiceMinutes)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </ListTable>
      <Pagination page={page} totalPages={Math.ceil(data.total / RANKS_PER_PAGE)} onPage={onPage} />
    </div>
  );
}
