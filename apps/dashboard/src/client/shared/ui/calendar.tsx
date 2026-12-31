import type { ComponentProps } from "react";
import { DayPicker } from "react-day-picker";
import { useTranslation } from "react-i18next";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from "lucide-react";
import i18next from "i18next";
import { cn } from "../lib/utils";
import { useAppDirection } from "../hooks/useDirection";
import { buttonVariants } from "./button";

const ICONS = { left: ChevronLeft, right: ChevronRight, up: ChevronUp, down: ChevronDown };

/** Not every browser can say on which day a language starts its week. */
const WEEK_STARTS_SATURDAY = new Set(["ar", "fa"]);
const WEEK_STARTS_SUNDAY = new Set([
  "en", "he", "hi", "bn", "ta", "te", "mr", "gu", "kn", "ml", "pa", "ur",
  "ja", "ko", "th", "id", "fil", "pt-BR", "zh-TW",
]);
function weekStart(language: string): 0 | 1 | 6 {
  const base = language.split("-")[0];
  if (WEEK_STARTS_SATURDAY.has(base)) return 6;
  return WEEK_STARTS_SUNDAY.has(language) || WEEK_STARTS_SUNDAY.has(base) ? 0 : 1;
}

/** One month to pick a day from, in the dashboard's language and direction. */
export function Calendar(props: ComponentProps<typeof DayPicker>) {
  const { t } = useTranslation("common");
  const { dir } = useAppDirection();
  const language = i18next.language ?? "en";
  // Some languages default to another calendar, which would not match the grid.
  const locale = `${language}-u-ca-gregory`;
  const text = (date: Date, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, options).format(date);
  const caption = (date: Date) => text(date, { month: "long", year: "numeric" });

  return (
    <DayPicker
      showOutsideDays
      dir={dir}
      weekStartsOn={weekStart(language)}
      formatters={{
        formatCaption: caption,
        formatDay: (date) => new Intl.NumberFormat(language).format(date.getDate()),
        // One letter: many languages only shorten the names to a full word.
        formatWeekdayName: (date) => text(date, { weekday: "narrow" }),
      }}
      labels={{
        labelGrid: caption,
        labelNav: () => "",
        labelNext: () => t("pagination.next"),
        labelPrevious: () => t("pagination.previous"),
        labelWeekday: (date) => text(date, { weekday: "long" }),
        labelDayButton: (date) => text(date, { dateStyle: "full" }),
      }}
      classNames={{
        months: "relative",
        month: "space-y-3",
        month_caption: "flex h-8 items-center justify-center text-sm font-semibold",
        nav: "absolute inset-x-0 top-0 flex justify-between",
        button_previous: cn(buttonVariants({ variant: "ghost", size: "icon" }), "h-8 w-8"),
        button_next: cn(buttonVariants({ variant: "ghost", size: "icon" }), "h-8 w-8"),
        weekday: "h-8 w-9 text-xs font-normal text-text-muted",
        day: "p-0 text-center",
        day_button:
          "h-9 w-9 rounded-md text-sm transition-colors hover:bg-surface-hover disabled:pointer-events-none disabled:text-outline",
        today: "font-bold text-accent",
        outside: "text-text-muted",
        selected: "[&>button]:bg-accent [&>button]:text-accent-hover [&>button]:hover:bg-accent",
      }}
      components={{
        Chevron: ({ orientation = "right" }) => {
          const Arrow = ICONS[orientation];
          return <Arrow size={16} strokeWidth={1.5} aria-hidden="true" />;
        },
      }}
      {...props}
    />
  );
}
