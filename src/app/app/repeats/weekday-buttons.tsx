import type { WeekStart } from "@/modules/settings/domain/settings";
import { WEEKDAYS, type Weekday } from "@/modules/recurrence/domain/rule";
import { focusRing } from "../shell/styles";

/** In English, as the rule in words. */
export const WEEKDAY_NAMES: Record<Weekday, string> = {
  SU: "Sunday",
  MO: "Monday",
  TU: "Tuesday",
  WE: "Wednesday",
  TH: "Thursday",
  FR: "Friday",
  SA: "Saturday",
};

/** The days in the order of the user's week. */
export const weekFrom = (weekStart: WeekStart): Weekday[] => [...WEEKDAYS.slice(weekStart), ...WEEKDAYS.slice(0, weekStart)];

/** Seven buttons to press and release, which fit beside each other at 360px. The last one that is pressed stays so. */
export function WeekdayButtons({
  weekStart,
  pressed,
  fixed,
  onToggle,
}: {
  weekStart: WeekStart;
  pressed: Weekday[];
  /** One that stays pressed. */
  fixed?: Weekday;
  onToggle: (weekday: Weekday) => void;
}) {
  return (
    <div role="group" aria-label="On" className="flex flex-wrap gap-0.5 sm:gap-1">
      {weekFrom(weekStart).map((weekday) => {
        const isPressed = pressed.includes(weekday);
        return (
          <button
            key={weekday}
            type="button"
            aria-label={WEEKDAY_NAMES[weekday]}
            aria-pressed={isPressed}
            aria-disabled={weekday === fixed || (isPressed && pressed.length === 1) ? "true" : undefined}
            onClick={() => onToggle(weekday)}
            className={`flex size-10 shrink-0 items-center justify-center rounded-lg text-sm ${focusRing} ${
              isPressed
                ? "bg-accent-primary font-medium text-accent-primary-ink aria-disabled:cursor-default"
                : "border border-border-control hover:bg-surface-hover"
            }`}
          >
            {WEEKDAY_NAMES[weekday].slice(0, 2)}
          </button>
        );
      })}
    </div>
  );
}
