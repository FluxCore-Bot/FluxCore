import { HexColorPicker } from "react-colorful";
import { cn } from "../lib/utils";
import { Input } from "./input";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

interface ColorPickerProps {
  value: string;
  onChange: (value: string) => void;
  className?: string;
  /** Goes on the hex field, so a label can point at it. */
  id?: string;
  /** Names the hex field, and the swatch unless `swatchLabel` is given. */
  "aria-label": string;
  swatchLabel?: string;
}

/** A swatch that opens a color area, next to a field for the exact hex value. */
export function ColorPicker({
  value,
  onChange,
  className,
  id,
  "aria-label": label,
  swatchLabel = label,
}: ColorPickerProps) {
  const color = value || "#000000";
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={swatchLabel}
            className="h-9 w-9 shrink-0 rounded-md border border-field-border"
            style={{ backgroundColor: color }}
          />
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto p-3" aria-label={swatchLabel}>
          <HexColorPicker color={color} onChange={onChange} />
        </PopoverContent>
      </Popover>
      <Input
        id={id}
        value={value || ""}
        onChange={(e) => onChange(e.target.value)}
        placeholder="#000000"
        aria-label={label}
        className="w-28 font-mono text-xs"
      />
    </div>
  );
}
