"use client";

import { type FormEvent, useId, useRef, useState } from "react";
import type { ListOverview } from "@/modules/lists/domain/lists";
import type { TaskDates } from "@/modules/tasks/domain/schedule";
import { isTitle } from "@/modules/tasks/domain/text-rules";
import { plainDueText } from "../../dates/date-text";
import { useDates } from "../../dates/dates-provider";
import type { TypedDate } from "../../dates/typed-date";
import { useTypedDate } from "../../dates/use-typed-date";
import { Modal } from "../../shell/modal";
import { primaryButton, secondaryButton } from "../../shell/styles";
import { ListSelect } from "../../tasks/task-parts";
import { TitleField } from "../../tasks/title-field";

/** Adds a task with the dates of the day or hour that it was opened from, or with a date that is typed in the title. */
export function CalendarAddModal({
  dates,
  overview,
  onAdd,
  onClose,
}: {
  dates: TaskDates;
  overview: ListOverview;
  /** `text` is all that was typed, also with a `date`. */
  onAdd: (listId: string, text: string, date: TypedDate | null) => void;
  onClose: () => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const context = useDates();
  const field = useTypedDate(true);
  const [listId, setListId] = useState(overview.inbox.id);
  const [hasError, setError] = useState(false);

  function add(event: FormEvent) {
    event.preventDefault();
    const text = field.text.trim();
    if (isTitle(text)) onAdd(listId, text, field.date);
    else {
      setError(true);
      input.current?.focus();
    }
  }

  return (
    <Modal
      labelledBy={`${id}-title`}
      describedBy={`${id}-due`}
      initialFocus={input}
      onClose={onClose}
      className="w-[min(calc(100vw-2rem),26rem)] p-4"
    >
      <form noValidate onSubmit={add} className="space-y-4">
        <div>
          <h2 id={`${id}-title`} className="text-base font-semibold">
            Add task
          </h2>
          <p id={`${id}-due`} className="mt-1 text-sm text-ink-secondary">
            Due: {plainDueText(field.date?.dates ?? dates, context)}
          </p>
        </div>
        <div>
          <TitleField
            ref={input}
            label="Title"
            placeholder="Add a task… Press Enter to save"
            field={field}
            findsDates
            hasError={hasError}
          />
        </div>
        <div className="text-sm">
          <label htmlFor={`${id}-list`} className="font-medium">
            List
          </label>
          <ListSelect id={`${id}-list`} overview={overview} value={listId} onChange={setListId} />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={secondaryButton}>
            Cancel
          </button>
          <button type="submit" className={primaryButton}>
            Add
          </button>
        </div>
      </form>
    </Modal>
  );
}
