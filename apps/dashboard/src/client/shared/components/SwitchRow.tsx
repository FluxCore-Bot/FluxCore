import { Switch } from "../ui/switch";
import { SettingRow } from "./SettingRow";

interface SwitchRowProps {
  id: string;
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** A setting that is either on or off. */
export function SwitchRow({ id, label, description, checked, onChange }: SwitchRowProps) {
  return (
    <SettingRow id={id} label={label} description={description} layout="inline">
      <Switch
        aria-labelledby={`${id}-label`}
        aria-describedby={description ? `${id}-desc` : undefined}
        checked={checked}
        onCheckedChange={onChange}
      />
    </SettingRow>
  );
}
