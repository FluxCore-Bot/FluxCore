import { useTranslation } from "react-i18next";
import { Input } from "../ui/input";
import { SettingRow } from "./SettingRow";

/** Whether a number is one the row accepts. An emptied field is NaN. */
export function inRange(value: number, min: number, max: number): boolean {
  return Number.isInteger(value) && value >= min && value <= max;
}

interface NumberRowProps {
  id: string;
  label: string;
  description?: string;
  value: number;
  min: number;
  max: number;
  /** Gets NaN when the field is emptied, so nothing is made up for it. */
  onChange: (value: number) => void;
}

/** A setting that is a whole number between two limits. */
export function NumberRow({ id, label, description, value, min, max, onChange }: NumberRowProps) {
  const { t } = useTranslation("common");
  const invalid = !inRange(value, min, max);
  return (
    <SettingRow
      id={id}
      htmlFor={id}
      label={label}
      description={description}
      error={invalid ? t("form.numberRange", { min, max }) : undefined}
    >
      <Input
        id={id}
        type="number"
        min={min}
        max={max}
        value={Number.isNaN(value) ? "" : value}
        onChange={(e) => onChange(e.target.value === "" ? NaN : Number(e.target.value))}
        aria-invalid={invalid}
        aria-describedby={invalid ? `${id}-error` : description ? `${id}-desc` : undefined}
        className="w-24"
      />
    </SettingRow>
  );
}
