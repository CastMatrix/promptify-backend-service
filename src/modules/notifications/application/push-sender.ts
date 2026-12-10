export interface PushMessage {
  title: string;
  body: string;
  data: Record<string, string>;
}

export interface PushSendResult {
  /** Tokens the provider reported as unregistered. They are removed from the registry. */
  invalidTokens: string[];
}

export interface PushSender {
  readonly enabled: boolean;
  send(tokens: readonly string[], message: PushMessage): Promise<PushSendResult>;
}
