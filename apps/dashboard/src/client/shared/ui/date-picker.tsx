import { useState } from "react";
import { format, parseISO } from "date-fns";
import { CalendarDays, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { formatDate } from "../lib/format";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { Calendar } from "./calendar";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

interface DatePickerProps {
  /** What the date is for, such as "From". Shown in front of the chosen date. */
  label: string;
  /** A day as "2026-12-31", or undefined when none is chosen. */
  value: string | undefined;
  min?: string;
  max?: string;
  onChange: (value: string | undefined) => void;
  className?: string;
}

export function DatePicker({ label, value, min, max, onChange, className }: DatePickerProps) {
  const { t } = useTranslation("rules");
  const [open, setOpen] = useState(false);
  const selected = value ? parseISO(value) : undefined;

  function choose(next: string | undefined) {
    onChange(next);
    setOpen(false);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "flex h-9 w-full items-center justify-between gap-2 rounded-sm border border-field-border bg-surface-lowest px-3 text-start text-sm whitespace-nowrap",
            selected ? "text-text" : "text-text-muted",
            className,
          )}
        >
          {selected ? (
            <span>
              <span className="text-text-muted">{label}</span> {formatDate(selected)}
            </span>
          ) : (
            label
          )}
          <CalendarDays size={16} strokeWidth={1.5} className="shrink-0 text-text-muted" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-3" aria-label={label}>
        <Calendar
          mode="single"
          autoFocus
          selected={selected}
          defaultMonth={selected ?? (max ? parseISO(max) : undefined)}
          disabled={[...(min ? [{ before: parseISO(min) }] : []), ...(max ? [{ after: parseISO(max) }] : [])]}
          onSelect={(day) => choose(day ? format(day, "yyyy-MM-dd") : undefined)}
        />
        {selected && (
          <Button variant="ghost" size="sm" className="mt-2 w-full" onClick={() => choose(undefined)}>
            <X size={14} strokeWidth={1.5} aria-hidden="true" />
            {t("bulk.clear")}
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}
