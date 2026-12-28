import type { ReactNode } from "react";

function Icon({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {children}
    </svg>
  );
}

export const MenuIcon = () => (
  <Icon>
    <path d="M2 4h12M2 8h12M2 12h12" />
  </Icon>
);

export const MoreIcon = () => (
  <Icon>
    <path d="M3 8h.01M8 8h.01M13 8h.01" />
  </Icon>
);

export const GripIcon = () => (
  <Icon>
    <path d="M6 3.5h.01M10 3.5h.01M6 8h.01M10 8h.01M6 12.5h.01M10 12.5h.01" />
  </Icon>
);

export const SearchIcon = () => (
  <Icon>
    <path d="M7 2.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9ZM10.5 10.5l3 3" />
  </Icon>
);

export const PlusIcon = () => (
  <Icon>
    <path d="M8 3v10M3 8h10" />
  </Icon>
);

export const CloseIcon = () => (
  <Icon>
    <path d="m4 4 8 8M12 4l-8 8" />
  </Icon>
);

export const CheckIcon = () => (
  <Icon>
    <path d="m4 8.5 2.5 2.5L12 5.5" />
  </Icon>
);

export const ChevronIcon = ({ open }: { open: boolean }) => (
  <Icon className={`transition-transform duration-150 motion-reduce:transition-none ${open ? "rotate-90" : ""}`}>
    <path d="m6 3 5 5-5 5" />
  </Icon>
);

export const ListIcon = () => (
  <Icon>
    <path d="M6 4h7M6 8h7M6 12h7M3 4h.01M3 8h.01M3 12h.01" />
  </Icon>
);

export const CalendarIcon = () => (
  <Icon>
    <path d="M3.5 3.5h9a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1ZM2.5 6.75h11M5.5 2v2.5M10.5 2v2.5" />
  </Icon>
);

/** Two arrows in a circle. */
export const RepeatIcon = ({ className }: { className?: string }) => (
  <Icon className={className}>
    <path d="M2.5 7A5.5 5.5 0 0 1 12.4 4.7L13.5 6M13.5 2.75V6h-3.25M13.5 9a5.5 5.5 0 0 1-9.9 2.3L2.5 10M2.5 13.25V10h3.25" />
  </Icon>
);

export const TaskIcon = () => (
  <Icon>
    <path d="M4 2.5h8A1.5 1.5 0 0 1 13.5 4v8a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 12V4A1.5 1.5 0 0 1 4 2.5ZM5.5 8.2l1.8 1.8 3.2-3.6" />
  </Icon>
);

export const WarningIcon = () => (
  <Icon>
    <path d="M8 2.25 14.25 13.25H1.75ZM8 6.5v3M8 11.5h.01" />
  </Icon>
);

export const KeyIcon = () => (
  <Icon>
    <path d="M5.25 7.5a2.75 2.75 0 1 0 0 5.5 2.75 2.75 0 0 0 0-5.5ZM7.25 8.25 13 2.5M10.5 5l2 2" />
  </Icon>
);

/** An arrow in a circle. */
export const UpdateIcon = () => (
  <Icon>
    <path d="M8 1.75a6.25 6.25 0 1 1 0 12.5 6.25 6.25 0 0 1 0-12.5ZM8 5v6M5.5 8.5 8 11l2.5-2.5" />
  </Icon>
);

/** A cloud with a line through it. */
export const CloudOffIcon = () => (
  <Icon>
    <path d="M5.5 4.6A3.75 3.75 0 0 1 11.6 6.5a3 3 0 0 1 1.9 5M11 12.5H4.5A2.75 2.75 0 0 1 4.2 7M2.5 2.5l11 11" />
  </Icon>
);

export const UpIcon = () => (
  <Icon>
    <path d="M8 13V3M4 7l4-4 4 4" />
  </Icon>
);

export const InfoIcon = () => (
  <Icon>
    <path d="M8 1.75a6.25 6.25 0 1 1 0 12.5 6.25 6.25 0 0 1 0-12.5ZM8 7.25V11M8 5h.01" />
  </Icon>
);
