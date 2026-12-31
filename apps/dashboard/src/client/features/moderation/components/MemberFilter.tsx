import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "../../../shared/components/Icon";
import { useDebounced } from "../../../shared/hooks/useDebounced";
import { useMemberSearch, useMembersByIds } from "../../../shared/hooks/useMembers";
import { Button } from "../../../shared/ui/button";
import { Input } from "../../../shared/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "../../../shared/ui/popover";

interface MemberFilterProps {
  guildId: string;
  /** What is being picked, e.g. "Member". */
  label: string;
  /** Shown while nobody is picked, e.g. "All members". */
  anyLabel: string;
  /** Selected user id, or "" for everyone. */
  value: string;
  onChange: (userId: string) => void;
}

/** The id in a pasted snowflake or `<@mention>`, or null for a name. */
export function parseUserId(text: string): string | null {
  return /^(?:<@!?(\d{17,20})>|(\d{17,20}))$/.exec(text.trim())?.slice(1).find(Boolean) ?? null;
}

/**
 * Picks one member by name. Discord's search only covers people still in the
 * server, so a pasted id is accepted too: that is how to reach the banned.
 */
export function MemberFilter({ guildId, label, anyLabel, value, onChange }: MemberFilterProps) {
  const { t } = useTranslation("moderation");
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const query = useDebounced(search.trim(), 250);

  const pastedId = parseUserId(search);
  const { data: found, isError, isFetching } = useMemberSearch(guildId, parseUserId(query) ? "" : query);
  const lookupIds = [value, pastedId].filter((id): id is string => Boolean(id));
  const { data: known = [] } = useMembersByIds(guildId, lookupIds);
  const nameOf = (id: string) => known.find((m) => m.id === id)?.displayName;

  // Results for an older query must not be offered as matches for this one.
  const settled = query === search.trim() && !isFetching;
  const options = pastedId || !settled ? [] : (found ?? []);

  const select = (userId: string) => {
    onChange(userId);
    setOpen(false);
  };
  const selected = value ? (nameOf(value) ?? value) : anyLabel;

  return (
    <div className="flex w-full items-center gap-1 sm:w-48">
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (next) setSearch("");
        }}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={`${label}: ${selected}`}
            className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-sm border border-field-border bg-surface-lowest pointer-coarse:h-11 px-3 py-2 text-start text-sm text-text focus:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <Icon name="search" size={16} className="shrink-0 text-text-muted" />
            <span className="min-w-0 flex-1 truncate">{selected}</span>
            <Icon name="expand_more" size={16} className="shrink-0 text-text-muted" />
          </button>
        </PopoverTrigger>
        {/* Opaque: this opens over the case table, which would show through glass. */}
        <PopoverContent
          align="start"
          className="w-72 border border-border p-2"
          style={{ backgroundColor: "var(--color-surface-container)" }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const first = pastedId ?? options[0]?.id;
              if (first) select(first);
            }}
          >
            <Input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("common:actions.search")}
              aria-label={t("common:actions.search")}
            />
          </form>
          <div className="mt-2 max-h-64 overflow-y-auto" aria-live="polite">
            {pastedId && (
              <OptionButton onClick={() => select(pastedId)}>
                {nameOf(pastedId) ? (
                  <>
                    <bdi className="truncate">{nameOf(pastedId)}</bdi>
                    <span className="ms-auto font-mono text-xs text-text-muted">{pastedId}</span>
                  </>
                ) : (
                  t("filter.useId", { id: pastedId })
                )}
              </OptionButton>
            )}
            {options.map((member) => (
              <OptionButton key={member.id} onClick={() => select(member.id)}>
                <bdi className="truncate">{member.displayName}</bdi>
                <bdi className="ms-auto truncate text-xs text-text-muted">@{member.username}</bdi>
              </OptionButton>
            ))}
            {!pastedId && query !== "" && settled && isError && (
              <p className="px-2 py-2 text-sm text-danger">{t("filter.searchFailed")}</p>
            )}
            {!pastedId && query !== "" && settled && !isError && options.length === 0 && (
              <p className="px-2 pt-2 text-sm text-text">{t("common:empty.noResults")}</p>
            )}
            {!pastedId && search.trim() !== "" && !settled && (
              <p className="px-2 py-2 text-sm text-text-muted">{t("common:actions.loading")}</p>
            )}
            {!pastedId && options.length === 0 && (settled || search.trim() === "") && !isError && (
              <p className="px-2 py-2 text-sm text-text-muted">{t("filter.memberHint")}</p>
            )}
          </div>
        </PopoverContent>
      </Popover>
      {value && (
        <Button
          variant="ghost"
          size="icon"
          className="pointer-coarse:h-11 pointer-coarse:w-11"
          onClick={() => onChange("")}
          aria-label={t("common:form.removeItem", { label: selected })}
        >
          <Icon name="close" size={16} />
        </Button>
      )}
    </div>
  );
}

function OptionButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-2 rounded-sm px-2 py-2 text-start text-sm text-text hover:bg-surface-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {children}
    </button>
  );
}
