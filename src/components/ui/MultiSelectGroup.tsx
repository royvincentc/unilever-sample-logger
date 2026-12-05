interface MultiSelectGroupProps {
  label: string;
  values: string[];
  options: readonly string[] | string[];
  onChange: (values: string[]) => void;
  required?: boolean;
}

export default function MultiSelectGroup({
  label,
  values,
  options,
  onChange,
  required = false,
}: MultiSelectGroupProps) {
  const toggle = (opt: string) => {
    if (values.includes(opt)) {
      onChange(values.filter(v => v !== opt));
    } else {
      onChange([...values, opt]);
    }
  };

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
            aria-pressed={values.includes(opt)}
            onClick={() => toggle(opt)}
            className="ul-chip px-4 py-2.5 text-sm font-medium"
          >
            {opt}
          </button>
        ))}
      </div>
    </div>
  );
}
