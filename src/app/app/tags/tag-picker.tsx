"use client";

import { type KeyboardEvent, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Tag } from "@/modules/tags/domain/tags";
import { CloseIcon } from "../shell/icons";
import { busyStyle, focusRing, insetFocusRing } from "../shell/styles";
import { type TagOption, tagOptions } from "./tag-options";
import { tagsOn } from "./tag-pills";
import { useNewTag } from "./use-new-tag";

/** The tags of the open task, and a field that adds one: from a list of the others, or a new one. */
export function TagPicker({
  task,
  tags,
  onChange,
}: {
  task: { tagIds: string[] };
  tags: Tag[];
  onChange: (tag: Tag, isOn: boolean) => void;
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [isOpen, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const { busy, error, create, clearError } = useNewTag();
  const own = tagsOn(task, tags);
  const options = tagOptions(tags, task.tagIds, text);
  const isShown = isOpen && options.length > 0;
  const optionId = (index: number) => `${id}-option-${index}`;

  /** Without a text nothing is chosen yet, so that Enter alone adds no tag. */
  function show(nextText: string) {
    setOpen(true);
    setActive(nextText.trim() ? 0 : -1);
  }

  function hide() {
    setOpen(false);
    setActive(-1);
  }

  function moveTo(index: number) {
    setOpen(true);
    setActive(index);
    // The list may only be there after this change.
    requestAnimationFrame(() => document.getElementById(optionId(index))?.scrollIntoView({ block: "nearest" }));
  }

  async function choose(option: TagOption) {
    if (busy) return;
    hide();
    const tag = "tag" in option ? option.tag : await create(option.create);
    // What was typed stays when the tag was refused.
    if (!tag) return;
    onChange(tag, true);
    setText("");
  }

  function remove(tag: Tag) {
    const index = own.findIndex((other) => other.id === tag.id);
    const neighbour = own[index + 1] ?? own[index - 1];
    flushSync(() => onChange(tag, false));
    const button = neighbour && box.current?.querySelector<HTMLElement>(`[data-tag="${neighbour.id}"] button`);
    (button ?? input.current)?.focus();
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing) return;
    const { length } = options;
    if (event.key === "ArrowDown" && length > 0) moveTo(isShown ? (active + 1) % length : 0);
    else if (event.key === "ArrowUp" && length > 0) moveTo(isShown && active > 0 ? active - 1 : length - 1);
    else if (event.key === "Enter") {
      // After a refusal the list is closed, and Enter tries the same again.
      const option = options[active] ?? (text.trim() ? options[0] : undefined);
      if (option) void choose(option);
    } else if (event.key === "Escape" && isShown) {
      // This one is for the list, not for the task detail around it.
      event.stopPropagation();
      hide();
    } else return;
    event.preventDefault();
  }

  return (
    <div ref={box} role="group" aria-label="Tags" className="min-w-0 flex-1">
      {own.length > 0 ? (
        <ul aria-label="Tags of this task" className="mb-1 flex flex-wrap gap-1">
          {own.map((tag) => (
            <li
              key={tag.id}
              data-tag={tag.id}
              className="flex max-w-full items-center rounded-full bg-surface-active pl-3 text-sm"
            >
              <span title={tag.name} className="truncate">
                #{tag.name}
              </span>
              <button
                type="button"
                aria-label={`Remove tag ${tag.name}`}
                onClick={() => remove(tag)}
                className={`flex size-11 shrink-0 items-center justify-center rounded-full text-ink-secondary hover:text-ink-primary lg:size-8 ${insetFocusRing}`}
              >
                <CloseIcon />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="relative">
        <input
          ref={input}
          role="combobox"
          aria-label="Add tag"
          aria-autocomplete="list"
          aria-expanded={isShown}
          aria-controls={`${id}-options`}
          aria-activedescendant={isShown && active >= 0 ? optionId(active) : undefined}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          aria-busy={busy ? "true" : undefined}
          readOnly={busy}
          value={text}
          placeholder="Add tag"
          autoComplete="off"
          onChange={(event) => {
            setText(event.target.value);
            clearError();
            show(event.target.value);
          }}
          onClick={() => show(text)}
          onBlur={hide}
          onKeyDown={handleKeyDown}
          className={`h-11 w-full rounded-lg border bg-surface-card px-3 text-base placeholder:text-ink-muted lg:h-10 lg:text-sm ${busyStyle} ${focusRing} ${
            error ? "border-danger-border" : "border-border-control"
          }`}
        />
        <ul
          id={`${id}-options`}
          role="listbox"
          aria-label="Tags to add"
          hidden={!isShown}
          // Keeps the focus in the field, which would otherwise close the list before the click arrives.
          onPointerDown={(event) => event.preventDefault()}
          onMouseDown={(event) => event.preventDefault()}
          className="absolute inset-x-0 top-full z-10 mt-1 max-h-56 overflow-y-auto rounded-xl border border-border-hairline bg-surface-card p-1 shadow-lg"
        >
          {isShown
            ? options.map((option, index) => (
                <li
                  key={"tag" in option ? option.tag.id : "create"}
                  id={optionId(index)}
                  role="option"
                  aria-selected={index === active}
                  onClick={() => void choose(option)}
                  className={`flex min-h-11 cursor-pointer items-center rounded-lg px-3 text-sm hover:bg-surface-hover lg:min-h-10 ${
                    index === active ? "bg-surface-active" : ""
                  }`}
                >
                  <span className="truncate">
                    {"tag" in option ? `#${option.tag.name}` : `Create tag “#${option.create}”`}
                  </span>
                </li>
              ))
            : null}
        </ul>
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-danger-ink">
          {error}
        </p>
      ) : null}
    </div>
  );
}
