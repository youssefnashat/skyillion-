"use client";

/**
 * Minecraft-style chat for commands (/help, /admin <password>, /test). Opens with T or /, or the
 * Chat button; Enter runs the line, Esc closes. Replies show above the bar for a few seconds.
 */
import { useEffect, useRef, useState } from "react";
import { Segs, type Line } from "./McTooltip";

export default function CommandBar({ onRun }: { onRun: (line: string) => Promise<Line[]> }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [out, setOut] = useState<{ id: number; line: Line }[]>([]);
  const [busy, setBusy] = useState(false);
  const id = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (open || e.ctrlKey || e.metaKey || e.altKey || el?.closest("input, textarea, [contenteditable]")) return;
      if (e.key === "t" || e.key === "T" || e.key === "/") {
        e.preventDefault();
        setText(e.key === "/" ? "/" : "");
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  // replies fade out after a while, like chat
  useEffect(() => {
    if (!out.length || open) return;
    const t = setTimeout(() => setOut([]), 10_000);
    return () => clearTimeout(t);
  }, [out, open]);

  const run = async () => {
    const line = text.trim();
    if (!line || busy) return;
    setBusy(true);
    setText("");
    const masked = line.replace(/^(\/?admin\s+)(?!off\b)\S.*$/i, "$1••••••");
    const reply = await onRun(line);
    setOut((o) => [...o, { id: ++id.current, line: [{ t: masked, c: "#AAAAAA" }] }, ...reply.map((r) => ({ id: ++id.current, line: r }))].slice(-8));
    setBusy(false);
  };

  return (
    <div className={`cmd${open ? " open" : ""}`}>
      {out.length > 0 && (
        <div className="cmd-out" role="log" aria-live="polite">
          {out.map((l) => (
            <div key={l.id} className="chat-line">
              <Segs line={l.line} />
            </div>
          ))}
        </div>
      )}
      {open ? (
        <form
          className="cmd-form"
          onSubmit={(e) => {
            e.preventDefault();
            run();
          }}
        >
          <input
            ref={inputRef}
            className="cmd-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
            onBlur={() => !text.trim() && setOpen(false)}
            type={/^\/?admin\s+(?!off\b)\S/i.test(text) ? "password" : "text"}
            aria-label="Command (try /help)"
            placeholder="/help"
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="send"
            maxLength={120}
          />
        </form>
      ) : (
        <button type="button" className="cmd-open" onClick={() => setOpen(true)} aria-label="Open chat for commands">
          Chat <kbd>T</kbd>
        </button>
      )}
    </div>
  );
}
