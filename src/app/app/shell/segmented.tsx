import { focusRing } from "./styles";

/** Buttons of which one is on, such as the views of a page. */
export function Segmented<Value extends string>({
  label,
  options,
  value,
  onChange,
  className = "",
  buttonStyle,
}: {
  label: string;
  options: readonly (readonly [Value, string])[];
  value: Value;
  onChange: (value: Value) => void;
  className?: string;
  buttonStyle: string;
}) {
  return (
    <div role="group" aria-label={label} className={`flex shrink-0 rounded-lg border border-border-control p-0.5 ${className}`}>
      {options.map(([option, name]) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className={`rounded-md px-3 text-sm ${buttonStyle} ${focusRing} ${
            value === option ? "bg-accent-primary font-medium text-accent-primary-ink" : "hover:bg-surface-hover"
          }`}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
