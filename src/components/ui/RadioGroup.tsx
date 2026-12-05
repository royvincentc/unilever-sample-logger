interface RadioGroupProps {
  label: string;
  value: string;
  options: readonly string[] | string[];
  onChange: (value: string) => void;
  required?: boolean;
}

export default function RadioGroup({
  label,
  value,
  options,
  onChange,
  required = false,
}: RadioGroupProps) {
  return (
    <div className="space-y-2">
      <label className="ul-label">
        {label}
        {required && <span className="ul-required">*</span>}
      </label>
      <div role="group" aria-label={label} className="flex flex-wrap gap-2">
        {(options as string[]).map((opt) => (
          <button
            key={opt}
            type="button"
            aria-pressed={value === opt}
            onClick={() => onChange(opt)}
            className="ul-chip px-4 py-2.5 text-sm font-medium"
          >
            {opt}
          </button>
        ))}
      </div>
    </div>
  );
}
