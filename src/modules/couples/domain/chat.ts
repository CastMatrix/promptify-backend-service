export const CHAT_RULES = {
  maxBodyLength: 4000,
  /** Messages stay editable for fifteen minutes after sending. */
  editWindowMs: 15 * 60_000,
  historyDefaultLimit: 50,
  historyMaxLimit: 100,
  /** Push previews stop here so a long message never floods a lock screen. */
  pushPreviewLength: 120,
} as const;

export interface ConversationRecord {
  id: string;
  homeId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ChatMessageRecord {
  id: string;
  conversationId: string;
  senderId: string;
  /** Client-generated idempotency key; null for messages sent without one. */
  clientId: string | null;
  body: string;
  /** Stamped when the partner phone was live at send time. */
  deliveredAt: Date | null;
  editedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MessageCursor {
  createdAt: Date;
  id: string;
}

/** Trims and bounds a message body. Returns null when nothing usable remains. */
export function normalizeChatBody(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > CHAT_RULES.maxBodyLength) {
    return null;
  }
  return trimmed;
}

export function truncatePreview(body: string): string {
  if (body.length <= CHAT_RULES.pushPreviewLength) {
    return body;
  }
  return `${body.slice(0, CHAT_RULES.pushPreviewLength - 1)}…`;
}
