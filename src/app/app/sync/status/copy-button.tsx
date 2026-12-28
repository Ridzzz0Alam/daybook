"use client";

import { useEffect, useState } from "react";
import { secondaryButton } from "../../shell/styles";

const SHOWN_MS = 2_000;

/** Copies a text, and says for a moment whether that worked. */
export function CopyButton({ text }: { text: string }) {
  const [said, setSaid] = useState("");

  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid(""), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [said]);

  const copy = () => navigator.clipboard.writeText(text).then(() => setSaid("Copied"), () => setSaid("Could not copy"));
  return (
    <>
      <button type="button" onClick={() => void copy()} className={secondaryButton}>
        {said || "Copy text"}
      </button>
      <span role="status" className="sr-only">
        {said}
      </span>
    </>
  );
}
