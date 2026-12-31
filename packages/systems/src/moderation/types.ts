export type ModAction = "ban" | "tempban" | "kick" | "timeout" | "softban" | "warn" | "note";

export interface ModCase {
  /** Database key. Never show this: it is shared by every server. */
  id: number;
  /** The case number staff see, counted per server. */
  number: number;
  guildId: string;
  targetId: string;
  moderatorId: string;
  action: ModAction;
  reason: string | null;
  duration: number | null;
  expiresAt: Date | null;
  active: boolean;
  createdAt: Date;
  /** Failed attempts to lift this tempban. */
  unbanAttempts: number;
  /** Earliest time of the next attempt, after a failure. */
  unbanRetryAt: Date | null;
  /** When the bot gave up lifting this tempban; the member is still banned. */
  unbanFailedAt: Date | null;
  unbanError: string | null;
}

/** A correction to a case's reason. */
export interface ModCaseEdit {
  id: number;
  editorId: string;
  previousReason: string | null;
  createdAt: Date;
}

export interface ModCaseWithEdits extends ModCase {
  /** Newest first. */
  edits: ModCaseEdit[];
}

export interface ModCaseFilters {
  targetId?: string;
  moderatorId?: string;
  action?: string;
  /** Inclusive. */
  from?: Date;
  /** Exclusive. */
  to?: Date;
  order?: "asc" | "desc";
  page?: number;
  limit?: number;
}

export interface UnbanFailure {
  error: string;
  /** When to try again, or null to give up and close the case. */
  retryAt: Date | null;
}

export interface ModCaseStats {
  total: number;
  activeTempbans: number;
  last24h: number;
}

export type DeleteModCaseResult = "deleted" | "not_found" | "active_tempban";

export interface ModGuildSettings {
  guildId: string;
  dmOnPunishment: boolean;
  modLogChannelId: string | null;
}

export interface CreateModCaseInput {
  guildId: string;
  targetId: string;
  moderatorId: string;
  action: ModAction;
  reason?: string;
  duration?: number;
  expiresAt?: Date;
}
