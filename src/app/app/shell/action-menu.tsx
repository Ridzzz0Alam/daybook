"use client";

import { type KeyboardEvent, type ToggleEvent, useId, useRef, useState } from "react";
import { MoreIcon } from "./icons";
import { insetFocusRing } from "./styles";

export type MenuAction = { label: string; onSelect: () => void; disabled?: boolean };

const GAP = 4;

/**
 * A "…" button with a menu. The browser's popover puts the menu above everything, closes it on Escape or a click
 * elsewhere, and gives the focus back to the button.
 */
export function ActionMenu({ id, label, actions, disabled }: { id: string; label: string; actions: MenuAction[]; disabled?: boolean }) {
  const menuId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  const items = () => [...(menu.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];

  function handleToggle(event: ToggleEvent<HTMLDivElement>) {
    const isOpen = event.newState === "open";
    setOpen(isOpen);
    if (!isOpen || !button.current || !menu.current) return;
    const anchor = button.current.getBoundingClientRect();
    const { offsetHeight: height, offsetWidth: width } = menu.current;
    const below = anchor.bottom + GAP;
    const top = below + height > window.innerHeight ? anchor.top - GAP - height : below;
    menu.current.style.top = `${Math.max(GAP, top)}px`;
    menu.current.style.left = `${Math.max(GAP, Math.min(anchor.left, window.innerWidth - width - GAP))}px`;
    items()[0]?.focus();
  }

  function handleKeyDown(event: KeyboardEvent) {
    // The browser closes the menu on Escape. The drawer around it must not close as well.
    if (event.key === "Escape") event.stopPropagation();
    if (event.key === "Tab") menu.current?.hidePopover();
    const all = items();
    const index = all.findIndex((item) => item === document.activeElement);
    const next = {
      ArrowDown: all[(index + 1) % all.length],
      ArrowUp: all[(index - 1 + all.length) % all.length],
      Home: all[0],
      End: all.at(-1),
    }[event.key];
    if (!next) return;
    event.preventDefault();
    next.focus();
  }

  return (
    <>
      <button
        ref={button}
        id={id}
        type="button"
        popoverTarget={disabled ? undefined : menuId}
        aria-disabled={disabled ? "true" : undefined}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onKeyDown={(event) => {
          // The menu shows just before it takes the focus. An Escape in between is for the menu, not for the drawer.
          if (event.key === "Escape" && menu.current?.matches(":popover-open")) event.stopPropagation();
        }}
        className={`flex size-11 shrink-0 items-center justify-center rounded-lg text-ink-secondary hover:bg-surface-hover hover:text-ink-primary aria-disabled:cursor-default aria-disabled:opacity-50 lg:size-10 ${insetFocusRing}`}
      >
        <MoreIcon />
      </button>
      <div
        ref={menu}
        id={menuId}
        popover="auto"
        role="menu"
        aria-label={label}
        onToggle={handleToggle}
        onKeyDown={handleKeyDown}
        className="fixed inset-auto m-0 min-w-48 rounded-xl border border-border-hairline bg-surface-card p-1 text-ink-primary shadow-lg"
      >
        {actions.map((action) => (
          <button
            key={action.label}
            type="button"
            role="menuitem"
            tabIndex={-1}
            aria-disabled={action.disabled ? "true" : undefined}
            onClick={() => {
              if (action.disabled) return;
              menu.current?.hidePopover();
              action.onSelect();
            }}
            className={`flex min-h-11 w-full items-center rounded-lg px-3 text-left text-sm hover:bg-surface-hover aria-disabled:cursor-default aria-disabled:opacity-50 lg:min-h-10 ${insetFocusRing}`}
          >
            {action.label}
          </button>
        ))}
      </div>
    </>
  );
}
