interface ToggleSwitchProps {
  id?: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function ToggleSwitch({ id, label, checked, onChange }: ToggleSwitchProps) {
  return (
    <label
      htmlFor={id}
      className="flex items-center justify-between gap-3 min-h-[44px] py-1 cursor-pointer select-none"
    >
      <span className="text-[14px] font-medium text-[var(--text-primary)]">{label}</span>
      <span className="relative inline-flex items-center shrink-0">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="sr-only peer"
        />
        <span
          aria-hidden="true"
          className="w-11 h-6 rounded-full bg-white/15 peer-checked:bg-[#34C769] transition-colors duration-200 peer-focus-visible:outline-2 peer-focus-visible:outline-white peer-focus-visible:outline-offset-2"
        />
        <span
          aria-hidden="true"
          className="absolute left-0.5 top-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-200 peer-checked:translate-x-5"
        />
      </span>
    </label>
  );
}
