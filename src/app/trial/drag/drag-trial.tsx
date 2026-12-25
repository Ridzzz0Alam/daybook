"use client";

import { useEffect, useRef, useState } from "react";
import { type Drag, type Place, type Task, useDrag } from "./use-drag";

const DAYS = ["Mon 1", "Tue 2", "Wed 3", "Thu 4", "Fri 5", "Sat 6", "Sun 7"];
const HOLDS = [120, 250, 400];
const START: Task[] = [
  { id: "a", title: "Design review", day: 3, start: 10 * 60, length: 60 },
  { id: "b", title: "Call Bob", day: 3, start: 12 * 60, length: 44 },
  { id: "c", title: "Write the report", day: 3, start: 14 * 60, length: 120 },
  { id: "d", title: "Gym", day: 4, start: 9 * 60 + 30, length: 90 },
  { id: "e", title: "Dentist", day: 4, start: 13 * 60, length: 44 },
  { id: "f", title: "Dinner with Ann", day: 4, start: 19 * 60, length: 120 },
  { id: "g", title: "Water plants", day: 5, start: 8 * 60, length: 44 },
  { id: "h", title: "Groceries", day: 5, start: 11 * 60, length: 60 },
  { id: "i", title: "Film", day: 5, start: 20 * 60, length: 120 },
];
const TRY = [
  "Scroll the hours, starting with your finger on a task. It must just scroll.",
  "Tap a task. It must say “Opened”.",
  "Hold “Call Bob” and move it 15 minutes later.",
  "Move “Gym” to another day.",
  "Move “Design review” to 21:00: hold it at the lower edge.",
  "Choose “Week” and drop a task on a day at the top.",
  "Do it again with another hold time, and with the time above your finger.",
];

const clock = (minute: number) => `${String(Math.floor(minute / 60) % 24).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
const textOf = ({ length }: Task, { day, start }: NonNullable<Place>) => `${DAYS[day]}, ${clock(start)}–${clock(start + length)}`;

const choice = (isOn: boolean) =>
  `h-9 rounded-lg px-2.5 text-xs font-medium ${isOn ? "bg-accent-primary text-accent-primary-ink" : "border border-border-control"}`;

export function DragTrial() {
  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [tasks, setTasks] = useState(START);
  const [view, setView] = useState<"three" | "week">("three");
  const [chosen, setChosen] = useState(3);
  const [holdMs, setHoldMs] = useState(120);
  const [vibrates, setVibrates] = useState(true);
  const [hasBubble, setBubble] = useState(false);
  const [message, setMessage] = useState("Hold a task, then move it.");
  const [counts, setCounts] = useState({ moved: 0, back: 0, opened: 0 });

  const count = (name: keyof typeof counts) => setCounts((before) => ({ ...before, [name]: before[name] + 1 }));

  function drop(task: Task, place: Place) {
    if (!place || (place.day === task.day && place.start === task.start)) {
      count("back");
      setMessage(`Not moved: “${task.title}”.`);
      return;
    }
    count("moved");
    setTasks((before) => before.map((each) => (each.id === task.id ? { ...each, ...place } : each)));
    setMessage(`Moved “${task.title}” to ${textOf(task, place)}.`);
  }
  const drag = useDrag({ root, scroller, tasks, holdMs, vibrates, onDrop: drop });

  useEffect(() => {
    // Newer browsers answer with a promise, which an effect must not return.
    scroller.current?.scrollTo({ top: 8 * 60 - 20 });
  }, []);

  const days = view === "three" ? [3, 4, 5] : [chosen];
  return (
    <main className="flex h-dvh flex-col overscroll-none bg-surface-canvas text-ink-primary">
      <div className="space-y-2 border-b border-border-hairline px-2 py-2">
        <details className="text-sm">
          <summary className="flex h-9 cursor-pointer items-center font-semibold">Drag trial: what to try ▾</summary>
          <ol className="list-decimal space-y-1 pb-2 pl-5 text-ink-secondary">
            {TRY.map((each) => (
              <li key={each}>{each}</li>
            ))}
          </ol>
        </details>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-ink-secondary">Hold</span>
          {HOLDS.map((each) => (
            <button key={each} type="button" aria-pressed={each === holdMs} onClick={() => setHoldMs(each)} className={choice(each === holdMs)}>
              {each} ms
            </button>
          ))}
          <button type="button" aria-pressed={hasBubble} onClick={() => setBubble(!hasBubble)} className={choice(hasBubble)}>
            Time above finger
          </button>
          <button type="button" aria-pressed={vibrates} onClick={() => setVibrates(!vibrates)} className={choice(vibrates)}>
            Vibrate
          </button>
          <button type="button" aria-pressed={view === "week"} onClick={() => setView(view === "week" ? "three" : "week")} className={choice(view === "week")}>
            Week
          </button>
          <button type="button" onClick={() => setTasks(START)} className={choice(false)}>
            Reset
          </button>
        </div>
        <p role="status" className="truncate text-xs">
          {message}
        </p>
        <p className="text-xs text-ink-secondary tabular-nums">
          Moved {counts.moved} · Not moved {counts.back} · Opened {counts.opened}
        </p>
      </div>
      <div ref={root} className="flex min-h-0 flex-1 flex-col select-none [-webkit-touch-callout:none]">
        {view === "week" ? (
          <div className="flex border-b border-border-hairline">
            {DAYS.map((name, day) => (
              <button
                key={name}
                type="button"
                data-strip-day={day}
                aria-pressed={day === chosen}
                onClick={() => setChosen(day)}
                className={`h-14 flex-1 text-xs ${drag?.place?.day === day ? "bg-surface-active" : ""} ${day === chosen ? "font-semibold underline underline-offset-4" : ""}`}
              >
                {name}
              </button>
            ))}
          </div>
        ) : (
          <div className="flex border-b border-border-hairline pl-10 text-center text-xs">
            {days.map((day) => (
              <p key={day} className="h-7 flex-1 pt-1.5">
                {DAYS[day]}
              </p>
            ))}
          </div>
        )}
        <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <div className="flex py-2">
            <div aria-hidden="true" className="relative w-10 shrink-0 text-[10px] text-ink-secondary">
              {Array.from({ length: 24 }, (_, hour) => (
                <span key={hour} style={{ top: hour * 60 }} className="absolute right-1 -translate-y-1/2">
                  {clock(hour * 60)}
                </span>
              ))}
            </div>
            {days.map((day) => (
              <Column key={day} day={day} tasks={tasks.filter((task) => task.day === day)} drag={drag} onOpen={(task) => {
                count("opened");
                setMessage(`Opened “${task.title}”.`);
              }} />
            ))}
          </div>
        </div>
      </div>
      {drag && hasBubble ? (
        <p
          style={{ top: Math.max(drag.y - 96, 4), left: `clamp(6rem, ${drag.x}px, calc(100vw - 6rem))` }}
          className="pointer-events-none fixed z-50 -translate-x-1/2 rounded-lg bg-toast-bg px-3 py-2 text-sm font-medium whitespace-nowrap text-toast-ink shadow-lg"
        >
          {drag.place ? textOf(drag.task, drag.place) : "Not moved"}
        </p>
      ) : null}
    </main>
  );
}

function Column({ day, tasks, drag, onOpen }: { day: number; tasks: Task[]; drag: Drag | null; onOpen: (task: Task) => void }) {
  const place = drag?.place?.day === day ? drag.place : null;
  return (
    <div
      data-day={day}
      style={{ height: 24 * 60, backgroundImage: "linear-gradient(var(--border-hairline) 1px, transparent 1px)", backgroundSize: "100% 60px" }}
      className={`relative min-w-0 flex-1 border-l border-border-hairline ${place ? "bg-surface-active" : ""}`}
    >
      {tasks.map((task) => (
        <button
          key={task.id}
          type="button"
          data-trial-task={task.id}
          onClick={() => onOpen(task)}
          style={{ top: task.start, height: task.length }}
          className={`absolute inset-x-px overflow-hidden rounded-lg bg-priority-low-bg px-1.5 py-1 text-left text-xs leading-4 text-priority-low-ink ${drag?.task.id === task.id ? "opacity-50" : ""}`}
        >
          <span className="block truncate font-medium">{task.title}</span>
          <span className="block truncate tabular-nums">{clock(task.start)}</span>
        </button>
      ))}
      {drag && place ? (
        <div
          data-copy
          style={{ top: place.start, height: drag.task.length }}
          className="pointer-events-none absolute inset-x-px z-20 rounded-lg bg-priority-low-bg px-1.5 py-1 text-xs leading-4 text-priority-low-ink shadow-xl ring-2 ring-focus-ring"
        >
          <span className="block truncate font-medium">{drag.task.title}</span>
          <span className="block truncate tabular-nums">{clock(place.start)}–{clock(place.start + drag.task.length)}</span>
        </div>
      ) : null}
    </div>
  );
}
