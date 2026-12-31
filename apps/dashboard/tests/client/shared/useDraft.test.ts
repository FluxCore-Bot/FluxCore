// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useDraft } from "../../../src/client/shared/hooks/useDraft";

describe("useDraft", () => {
  const start = (saved: { a: number; b: string } | undefined) =>
    renderHook(({ value }) => useDraft(value), { initialProps: { value: saved } });

  it("waits for the saved values, then follows them", () => {
    const { result, rerender } = start(undefined);
    expect(result.current).toMatchObject({ draft: undefined, dirty: false });
    rerender({ value: { a: 1, b: "x" } });
    expect(result.current).toMatchObject({ draft: { a: 1, b: "x" }, dirty: false });
  });

  it("keeps edits when a refresh finds the same values", () => {
    const { result, rerender } = start({ a: 1, b: "x" });
    act(() => result.current.set({ a: 2 }));
    rerender({ value: { a: 1, b: "x" } });
    expect(result.current).toMatchObject({ draft: { a: 2, b: "x" }, dirty: true });
  });

  it("is clean again once the edits are saved or taken back", () => {
    const { result, rerender } = start({ a: 1, b: "x" });
    act(() => result.current.set({ a: 2 }));
    rerender({ value: { a: 2, b: "x" } });
    expect(result.current.dirty).toBe(false);
    act(() => result.current.set({ b: "y" }));
    act(() => result.current.reset());
    expect(result.current).toMatchObject({ draft: { a: 2, b: "x" }, dirty: false });
  });
});
