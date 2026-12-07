/**
 * Prefer resubmitting an unpersisted draft over regenerating an older DB turn
 * when the provider request never reached the streaming phase.
 */
export function shouldResubmitFailedDraft(input: {
  lastFailedText: string | null | undefined;
  streamStarted: boolean;
}) {
  return Boolean(input.lastFailedText && !input.streamStarted);
}
