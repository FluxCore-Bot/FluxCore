// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import i18next from "i18next";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

import { Button } from "../../../../src/client/shared/ui/button";
import { ColorPicker } from "../../../../src/client/shared/ui/color-picker";
import { DatePicker } from "../../../../src/client/shared/ui/date-picker";
import { Input } from "../../../../src/client/shared/ui/input";
import { formatDate, formatDateTime, formatNumber } from "../../../../src/client/shared/lib/format";

beforeAll(async () => {
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
  await i18next.init({ lng: "en", resources: {} });
});

describe("number fields", () => {
  function Field({ onChange, disabled }: { onChange?: (value: string) => void; disabled?: boolean }) {
    const [value, setValue] = useState("9");
    return (
      <Input
        type="number"
        aria-label="Days"
        min={0}
        max={10}
        disabled={disabled}
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          onChange?.(e.target.value);
        }}
      />
    );
  }
  const steppers = (container: HTMLElement) => container.querySelectorAll("button");

  it("steps with our buttons and stops at the limits", () => {
    const onChange = vi.fn();
    const { container } = render(<Field onChange={onChange} />);
    const [up, down] = steppers(container);
    fireEvent.click(up);
    expect(screen.getByRole("spinbutton", { name: "Days" })).toHaveValue(10);
    fireEvent.click(up);
    expect(screen.getByRole("spinbutton")).toHaveValue(10);
    fireEvent.click(down);
    expect(screen.getByRole("spinbutton")).toHaveValue(9);
    expect(onChange.mock.calls.map(([value]) => value)).toEqual(["10", "9"]);
  });

  it("cannot be stepped while disabled", () => {
    const { container } = render(<Field disabled />);
    for (const button of steppers(container)) expect(button).toBeDisabled();
  });
});

describe("DatePicker", () => {
  it("picks a day, and keeps days outside the limits out of reach", async () => {
    const onChange = vi.fn();
    render(<DatePicker label="From" value="2026-12-15" min="2026-12-10" max="2026-12-20" onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: "From Dec 15, 2026" }));
    expect(screen.getByRole("button", { name: "Wednesday, December 9, 2026" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Monday, December 21, 2026" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Friday, December 18, 2026" }));
    expect(onChange).toHaveBeenCalledWith("2026-12-18");
    expect(screen.queryByRole("grid")).not.toBeInTheDocument();
  });

  it("can be cleared once a day is chosen", async () => {
    const onChange = vi.fn();
    render(<DatePicker label="To" value="2026-12-15" onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: /^To / }));
    await userEvent.click(screen.getByRole("button", { name: "bulk.clear" }));
    expect(onChange).toHaveBeenCalledWith(undefined);
  });
});

describe("ColorPicker", () => {
  it("offers our color area, never the system's window", async () => {
    const onChange = vi.fn();
    const { container } = render(<ColorPicker aria-label="Color" value="#a3a6ff" onChange={onChange} />);
    expect(container.querySelector('input[type="color"]')).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Color" }));
    fireEvent.keyDown(screen.getByRole("slider", { name: "Hue" }), { key: "ArrowRight", keyCode: 39 });
    expect(onChange).toHaveBeenCalledWith(expect.stringMatching(/^#[0-9a-f]{6}$/));
  });

  it("still takes an exact value", () => {
    const onChange = vi.fn();
    render(<ColorPicker aria-label="Color" value="" onChange={onChange} />);
    fireEvent.change(screen.getByRole("textbox", { name: "Color" }), { target: { value: "#123456" } });
    expect(onChange).toHaveBeenCalledWith("#123456");
  });
});

it("explains a button in our tooltip instead of the browser's", async () => {
  render(<Button title="Send now" aria-label="Send" />);
  const button = screen.getByRole("button", { name: "Send" });
  expect(button).not.toHaveAttribute("title");
  await userEvent.tab();
  expect(await screen.findByRole("tooltip")).toHaveTextContent("Send now");
});

it("writes dates and numbers in the dashboard's language", async () => {
  await i18next.changeLanguage("de");
  expect(formatNumber(1234567)).toBe("1.234.567");
  expect(formatDate("2026-12-31T12:00:00Z")).toBe("31.12.2026");
  expect(formatDateTime("2026-12-31T12:00:00Z")).toMatch(/^31\.12\.2026, \d\d:\d\d$/);
  await i18next.changeLanguage("en");
  expect(formatNumber(1234567)).toBe("1,234,567");
});
