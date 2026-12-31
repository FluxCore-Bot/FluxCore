import * as React from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/utils";
import { Popover, PopoverAnchor, PopoverContent } from "../popover";
import { ScrollArea } from "../scroll-area";
import type { VariableDescriptor } from "./types";
import { tokenize } from "./tokens";
import { detectUnknownTokens } from "./validation";
import { insertToken, getActiveQuery } from "./caret";
import { filterByQuery } from "./filterVariables";
import { knownTokenSet } from "./registry";

interface VariableEditorProps {
  value: string;
  onChange: (value: string) => void;
  variables: VariableDescriptor[];
  multiline?: boolean;
  rows?: number;
  maxLength?: number;
  placeholder?: string;
  disabled?: boolean;
  id?: string;
  "aria-label"?: string;
  "aria-required"?: boolean;
  "aria-invalid"?: boolean;
  className?: string;
}

// Border, background, rounding and the focus ring live on the CONTAINER, so the
// highlight backdrop and the text field can stack without a doubled border.
const CONTAINER =
  "relative w-full rounded-sm border border-field-border bg-surface-lowest text-text transition-colors focus-within:border-accent focus-within:shadow-[0_0_4px_rgba(163,166,255,0.10)]";
// Padding + typography shared by BOTH layers so glyphs line up exactly.
// font-family, letter-spacing and tab-size are pinned so the mirror can never
// drift out of alignment with the field's caret.
const FIELD_BASE = "px-3 text-sm font-sans tracking-normal [tab-size:2]";
const INPUT_BOX = "h-9 py-1";
const AREA_BOX = "min-h-[60px] py-2";

export default function VariableEditor(props: VariableEditorProps) {
  const {
    value,
    onChange,
    variables,
    multiline,
    rows = 3,
    maxLength,
    placeholder,
    disabled,
    id,
  } = props;
  const { t } = useTranslation("common");
  const known = React.useMemo(() => knownTokenSet(variables), [variables]);
  const fieldRef = React.useRef<HTMLTextAreaElement & HTMLInputElement>(null);
  const backdropRef = React.useRef<HTMLDivElement>(null);

  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [queryStart, setQueryStart] = React.useState(0);
  // -1 means "no item highlighted yet"; ArrowDown moves to 0 first
  const [active, setActive] = React.useState(-1);

  const matches = React.useMemo(
    () => (open ? filterByQuery(variables, query) : []),
    [open, query, variables],
  );

  // Debounce the expensive unknown-token analysis (Levenshtein suggestions) so it
  // doesn't run on every keystroke. The live mirror tokenization below stays
  // synchronous so caret alignment is never delayed.
  const [debouncedValue, setDebouncedValue] = React.useState(value);
  React.useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), 200);
    return () => clearTimeout(timer);
  }, [value]);
  const unknowns = React.useMemo(
    () => detectUnknownTokens(debouncedValue, known),
    [debouncedValue, known],
  );
  const segments = React.useMemo(() => tokenize(value, known), [value, known]);

  // Keep the highlight backdrop pixel-aligned with the field when it resizes
  // (container width change, textarea auto-grow, zoom, late font load).
  React.useEffect(() => {
    const el = fieldRef.current;
    const bd = backdropRef.current;
    if (!el || !bd || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      bd.scrollTop = el.scrollTop;
      bd.scrollLeft = el.scrollLeft;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  React.useEffect(() => {
    // Reset to -1 (nothing highlighted) whenever the match list changes
    setActive(-1);
  }, [matches.length]);

  function syncQueryFromValue(domValue: string, caret: number) {
    const q = getActiveQuery(domValue, caret);
    if (q) {
      setQuery(q.query);
      setQueryStart(q.start);
      setOpen(true);
    } else {
      setOpen(false);
    }
  }

  function syncQueryFromCaret() {
    const el = fieldRef.current;
    if (!el) return;
    syncQueryFromValue(el.value, el.selectionStart ?? el.value.length);
  }

  function commit(token: string) {
    const el = fieldRef.current;
    if (!el) return;
    // Use the DOM's live value so we always have the real current text
    const domValue = el.value;
    const caret = el.selectionStart ?? domValue.length;
    const { value: next, cursor } = insertToken(domValue, queryStart, caret, token);
    onChange(next);
    setOpen(false);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(cursor, cursor);
    });
  }

  function handleChange(e: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>) {
    const newValue = e.target.value;
    const caret = e.target.selectionStart ?? newValue.length;
    onChange(newValue);
    // Read directly from the event target — available synchronously before rAF
    syncQueryFromValue(newValue, caret);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (!open || matches.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => (a + 1) % matches.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => (a <= 0 ? matches.length - 1 : a - 1));
    } else if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault();
      // If nothing is highlighted yet, default to first match
      const idx = active < 0 ? 0 : active;
      commit(matches[idx].token);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    }
  }

  function handleScroll(e: React.UIEvent<HTMLElement>) {
    if (backdropRef.current) {
      backdropRef.current.scrollTop = e.currentTarget.scrollTop;
      backdropRef.current.scrollLeft = e.currentTarget.scrollLeft;
    }
  }

  const listboxId = id ? `${id}-listbox` : "vf-listbox";
  const errorsId = id ? `${id}-errors` : "vf-errors";
  const hintId = id ? `${id}-hint` : "vf-hint";
  const describedBy =
    [unknowns.length > 0 ? errorsId : null, hintId].filter(Boolean).join(" ") ||
    undefined;

  return (
    <div>
      <Popover open={open && matches.length > 0}>
        <PopoverAnchor asChild>
          <div
            className={cn(
              CONTAINER,
              disabled && "cursor-not-allowed opacity-50",
              props.className,
            )}
          >
            {/* Overlay backdrop for token highlighting — aria-hidden, pointer-events-none */}
            <div
              ref={backdropRef}
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute inset-0 overflow-hidden text-text",
                FIELD_BASE,
                multiline ? AREA_BOX : INPUT_BOX,
                multiline ? "whitespace-pre-wrap wrap-break-word" : "whitespace-pre",
              )}
            >
              {segments.map((seg, i) =>
                seg.type === "var" ? (
                  <span
                    key={i}
                    className={
                      seg.known
                        ? "text-accent"
                        : "text-danger underline decoration-danger/50"
                    }
                  >
                    {seg.value}
                  </span>
                ) : (
                  <span key={i}>{seg.value}</span>
                ),
              )}
              {/* Preserve trailing newline height in textarea */}
              {value.endsWith("\n") ? "\n" : ""}
            </div>

            {multiline ? (
              <textarea
                ref={fieldRef}
                id={id}
                rows={rows}
                value={value}
                maxLength={maxLength}
                placeholder={placeholder}
                disabled={disabled}
                aria-label={props["aria-label"]}
                aria-required={props["aria-required"]}
                aria-invalid={props["aria-invalid"]}
                role="combobox"
                aria-expanded={open && matches.length > 0}
                aria-controls={listboxId}
                aria-autocomplete="list"
                aria-activedescendant={active >= 0 ? `${listboxId}-opt-${active}` : undefined}
                aria-describedby={describedBy}
                className={cn(
                  "relative block w-full resize-none bg-transparent text-transparent caret-text outline-none placeholder:text-outline",
                  FIELD_BASE,
                  AREA_BOX,
                  "whitespace-pre-wrap wrap-break-word",
                )}
                onChange={handleChange}
                onKeyDown={handleKeyDown}
                onScroll={handleScroll}
                onClick={syncQueryFromCaret}
                onBlur={() => setTimeout(() => setOpen(false), 100)}
              />
            ) : (
              <input
                ref={fieldRef}
                id={id}
                type="text"
                value={value}
                maxLength={maxLength}
                placeholder={placeholder}
                disabled={disabled}
                aria-label={props["aria-label"]}
                aria-required={props["aria-required"]}
                aria-invalid={props["aria-invalid"]}
                role="combobox"
                aria-expanded={open && matches.length > 0}
                aria-controls={listboxId}
                aria-autocomplete="list"
                aria-activedescendant={active >= 0 ? `${listboxId}-opt-${active}` : undefined}
                aria-describedby={describedBy}
                className={cn(
                  "relative block w-full bg-transparent text-transparent caret-text outline-none placeholder:text-outline",
                  FIELD_BASE,
                  INPUT_BOX,
                )}
                onChange={handleChange}
                onKeyDown={handleKeyDown}
                onScroll={handleScroll}
                onClick={syncQueryFromCaret}
                onBlur={() => setTimeout(() => setOpen(false), 100)}
              />
            )}
          </div>
        </PopoverAnchor>

        <PopoverContent
          align="start"
          className="w-72 p-0"
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <ScrollArea className="max-h-56">
            <ul role="listbox" id={listboxId} className="p-1">
              {matches.map((m, i) => (
                <li
                  key={m.token}
                  id={`${listboxId}-opt-${i}`}
                  role="option"
                  aria-selected={i === active}
                  className={cn(
                    "flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-sm px-2 py-1.5 text-sm",
                    active >= 0 && i === active
                      ? "bg-accent/15 text-text"
                      : "text-text-muted",
                  )}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    commit(m.token);
                  }}
                  onMouseEnter={() => setActive(i)}
                >
                  <span className="font-mono text-accent">{m.token}</span>
                  <span className="truncate text-xs">
                    {m.description ?? (m.labelKey ? t(m.labelKey) : "")}
                  </span>
                </li>
              ))}
            </ul>
          </ScrollArea>
        </PopoverContent>
      </Popover>

      {/* SR-only hint describing how to insert variables (referenced by the field). */}
      <span id={hintId} className="sr-only">
        {t("variableField.hintSr")}
      </span>

      {/* Live announcement of autocomplete result count for screen readers. */}
      <span className="sr-only" role="status" aria-live="polite">
        {open && matches.length > 0
          ? t("variableField.results", { count: matches.length })
          : ""}
      </span>

      {unknowns.length > 0 && (
        <ul
          id={errorsId}
          role="alert"
          aria-live="polite"
          aria-label={t("variableField.errorsLabel")}
          className="mt-1 space-y-0.5"
        >
          {unknowns.map((u) => (
            <li key={u.token} className="text-xs text-danger">
              {t("variableField.unknown", { token: u.token })}
              {u.suggestion
                ? " " + t("variableField.didYouMean", { suggestion: u.suggestion })
                : ""}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
