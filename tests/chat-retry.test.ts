import { describe, expect, it } from "vitest";

import { shouldResubmitFailedDraft } from "@/features/chat/retry";

describe("shouldResubmitFailedDraft", () => {
  it("resubmits when a draft failed before streaming started", () => {
    expect(
      shouldResubmitFailedDraft({
        lastFailedText: "What is the refund window?",
        streamStarted: false,
      }),
    ).toBe(true);
  });

  it("regenerates when streaming already started", () => {
    expect(
      shouldResubmitFailedDraft({
        lastFailedText: "What is the refund window?",
        streamStarted: true,
      }),
    ).toBe(false);
  });

  it("does not resubmit without a failed draft", () => {
    expect(
      shouldResubmitFailedDraft({
        lastFailedText: null,
        streamStarted: false,
      }),
    ).toBe(false);
  });
});
