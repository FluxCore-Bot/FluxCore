import { useTranslation } from "react-i18next";
import { useConstants } from "../../../shared/hooks/useConstants";
import { formatNumber } from "../../../shared/lib/format";
import { useAutomationLabels } from "../../automation/lib/labels";

const SHOWN = 8;

/** What sets off the server's rules most often. */
export function TopEvents({ data }: { data: { eventType: string; count: number }[] }) {
  const { t } = useTranslation("overview");
  const { data: constants } = useConstants();
  const labels = useAutomationLabels(constants);
  const events = data.slice(0, SHOWN);
  const most = Math.max(...events.map((event) => event.count));

  return (
    <section aria-labelledby="events-title" className="rounded-lg bg-surface-low p-5 glass-edge">
      <h3 id="events-title" className="mb-4 text-sm font-semibold">
        {t("eventDistribution.title")}
      </h3>
      {events.length === 0 ? (
        <p className="text-sm text-text-muted">{t("eventDistribution.empty")}</p>
      ) : (
        <ul className="space-y-3 text-sm">
          {events.map(({ eventType, count }) => (
            <li key={eventType}>
              <div className="flex justify-between gap-4">
                <span className="min-w-0 wrap-break-word">{labels.eventLabel(eventType)}</span>
                <span className="text-text-muted tabular-nums">{formatNumber(count)}</span>
              </div>
              <div
                aria-hidden="true"
                className="mt-1.5 h-1.5 rounded-e-sm bg-[#7c80f5]"
                style={{ width: `${(count / most) * 100}%` }}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
