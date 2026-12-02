"use client";

import { useEffect, useRef, useState } from "react";
import s from "./CodeInput.module.css";

// One rounded box per digit. Typing moves forward, Backspace moves back, pasting fills every box,
// and the code is handed to onComplete once the last box is filled.
// `errors` counts wrong attempts; each new one shakes and clears the boxes.
// `letters` also takes A to Z (shown in capitals), for join codes; `initial` fills the boxes to start with.
const clean = (v: string, letters: boolean) => (letters ? v.toUpperCase().replace(/[^A-Z0-9]/g, "") : v.replace(/\D/g, ""));

export default function CodeInput({ length = 6, onComplete, onChange, errors = 0, disabled, letters = false, initial = "", label, stretch = false }: {
  length?: number; onComplete: (code: string) => void; onChange?: (code: string) => void; errors?: number; disabled?: boolean;
  letters?: boolean; initial?: string; label?: string; stretch?: boolean;
}) {
  const [digits, setDigits] = useState<string[]>(() => Array.from({ length }, (_, i) => clean(initial, letters)[i] ?? ""));
  useEffect(() => { onChange?.(digits.join("")); }, [digits]); // eslint-disable-line react-hooks/exhaustive-deps
  const [shake, setShake] = useState(0);
  const boxes = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (!errors) return;
    setShake(errors);
    setDigits(Array(length).fill(""));
  }, [errors, length]);
  // The row remounts to replay the shake, so focus the fresh first box afterwards.
  useEffect(() => { if (shake) boxes.current[0]?.focus(); }, [shake]);

  const fill = (from: number, chars: string) => {
    const next = [...digits];
    let i = from;
    for (const c of clean(chars, letters)) { if (i >= length) break; next[i++] = c; }
    setDigits(next);
    boxes.current[Math.min(i, length - 1)]?.focus();
    if (next.every(Boolean)) onComplete(next.join(""));
  };

  const onKey = (i: number) => (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[i] && i > 0) {
      e.preventDefault();
      const next = [...digits];
      next[i - 1] = "";
      setDigits(next);
      boxes.current[i - 1]?.focus();
    } else if (e.key === "ArrowLeft" && i > 0) boxes.current[i - 1]?.focus();
    else if (e.key === "ArrowRight" && i < length - 1) boxes.current[i + 1]?.focus();
  };

  return (
    <div key={shake} className={`${s.row} ${stretch ? s.stretch : ""} ${shake ? s.shake : ""}`} role="group" aria-label={label ?? `${length}-${letters ? "character" : "digit"} code`}>
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => { boxes.current[i] = el; }}
          className={s.box}
          data-filled={Boolean(d)}
          data-error={errors > 0 && digits.every((x) => !x) ? true : undefined}
          value={d}
          disabled={disabled}
          inputMode={letters ? "text" : "numeric"}
          autoCapitalize={letters ? "characters" : undefined}
          spellCheck={false}
          autoComplete={i === 0 && !letters ? "one-time-code" : "off"}
          maxLength={length}
          aria-label={`${letters ? "Character" : "Digit"} ${i + 1}`}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            const v = clean(e.target.value, letters);
            if (!v) { const next = [...digits]; next[i] = ""; setDigits(next); return; }
            fill(i, d && v.length === 2 ? v.slice(-1) : v);
          }}
          onPaste={(e) => { e.preventDefault(); fill(0, e.clipboardData.getData("text")); }}
          onKeyDown={onKey(i)}
        />
      ))}
    </div>
  );
}

/** A code to read out or copy, in the same boxes as the input. */
export function CodeBoxes({ code, label }: { code: string | null; label: string }) {
  // No code (it is turned off): six empty boxes hold its place, so the card keeps its shape either way.
  if (!code) return (
    <div className={s.row} role="img" aria-label={`${label}: off`} data-blank="">
      {Array.from({ length: 6 }, (_, i) => <span key={i} className={`${s.box} ${s.still}`} aria-hidden="true" />)}
    </div>
  );
  return (
    <div className={s.row} role="img" aria-label={`${label}: ${code.split("").join(" ")}`}>
      {code.split("").map((ch, i) => <span key={i} className={`${s.box} ${s.still}`} data-filled="true" aria-hidden="true">{ch}</span>)}
    </div>
  );
}
