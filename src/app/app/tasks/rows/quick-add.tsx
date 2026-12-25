"use client";

import { type Ref, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { isTitle } from "@/modules/tasks/domain/text-rules";
import type { TypedDate } from "../../dates/typed-date";
import { useTypedDate } from "../../dates/use-typed-date";
import { secondaryButton } from "../../shell/styles";
import { TitleField } from "../title-field";

const typedIn = (data: FormData) => String(data.get("title") ?? "");

/**
 * A field that adds a task with Enter, and is then ready for the next one. It can be used before the page is ready: React
 * keeps a submit until then because the form has an `action`, and the effect takes over what was only typed.
 */
export function QuickAdd({
  label,
  placeholder,
  findsDates = false,
  onAdd,
  ref,
}: {
  label: string;
  placeholder: string;
  /** Whether a date in the title becomes the due date. Not for subtasks, which have none. */
  findsDates?: boolean;
  /** `text` is all that was typed, also with a `date`. */
  onAdd: (text: string, date: TypedDate | null) => void;
  ref?: Ref<HTMLInputElement>;
}) {
  const field = useTypedDate(findsDates);
  const { text, date, dateIn, change, clear } = field;
  const [error, setError] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  const takeOver = useEffectEvent(() => {
    const typed = form.current ? typedIn(new FormData(form.current)) : "";
    if (typed) change(typed);
  });
  useLayoutEffect(() => takeOver(), []);

  function add(entered: string, found: TypedDate | null) {
    const typed = entered.trim();
    if (!isTitle(typed)) {
      setError(true);
      return;
    }
    setError(false);
    clear();
    onAdd(typed, found);
  }

  return (
    <form
      ref={form}
      noValidate
      // Only for a submit from before the page was ready: `onSubmit` handles every other one, at once.
      action={(data) => add(typedIn(data), dateIn(typedIn(data)))}
      onReset={(event) => event.preventDefault()}
      onSubmit={(event) => {
        event.preventDefault();
        add(text, date);
      }}
    >
      <TitleField
        ref={ref}
        label={label}
        placeholder={placeholder}
        field={field}
        findsDates={findsDates}
        hasError={error}
        action={
          <button type="submit" className={`${secondaryButton} col-start-2 row-start-1 lg:h-11`}>
            Add
          </button>
        }
      />
    </form>
  );
}
