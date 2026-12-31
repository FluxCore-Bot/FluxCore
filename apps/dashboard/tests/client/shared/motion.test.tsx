// @vitest-environment jsdom
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "../../../src/client/shared/components/ConfirmDialog";
import { DetailPanel } from "../../../src/client/shared/components/DetailPanel";
import { ListRow, OpenButton } from "../../../src/client/shared/components/ListTable";
import { PanelPresence, usePanelExit } from "../../../src/client/shared/components/PanelPresence";
import { Reveal } from "../../../src/client/shared/components/Reveal";
import { SaveBar } from "../../../src/client/shared/components/SaveBar";
import { Sheet } from "../../../src/client/shared/ui/sheet";

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("../../../src/client/shared/hooks/useMediaQuery", () => ({ useMediaQuery: () => false }));

const CLIENT = join(import.meta.dirname, "../../../src/client");

describe("PanelPresence", () => {
  let exited: (() => void) | null = null;
  function Panel({ name }: { name: string }) {
    exited = usePanelExit();
    return <p>{name}</p>;
  }

  it("keeps the panel until it says it is gone", () => {
    const { rerender } = render(<PanelPresence><Panel name="Rules" /></PanelPresence>);
    expect(exited).toBeNull();
    rerender(<PanelPresence>{false}</PanelPresence>);
    expect(screen.getByText("Rules")).toBeInTheDocument();
    act(() => exited?.());
    expect(screen.queryByText("Rules")).toBeNull();
  });

  it("shows the next panel when one opens while another leaves", () => {
    const { rerender } = render(<PanelPresence><Panel name="Rules" /></PanelPresence>);
    rerender(<PanelPresence>{false}</PanelPresence>);
    const late = exited;
    rerender(<PanelPresence><Panel name="Socials" /></PanelPresence>);
    act(() => late?.());
    expect(screen.getByText("Socials")).toBeInTheDocument();
    expect(exited).toBeNull();
  });

  it("lets a sheet close and then removes it", async () => {
    const sheet = <Sheet open modal title="Edit" onClose={() => {}}>Fields</Sheet>;
    const { rerender } = render(<PanelPresence>{sheet}</PanelPresence>);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    rerender(<PanelPresence>{null}</PanelPresence>);
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    rerender(<PanelPresence>{sheet}</PanelPresence>);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});

describe("going through items in the details panel", () => {
  const items = [{ id: 1 }, { id: 2 }, { id: 3 }];
  const panel = (id: number | undefined, list = items) => (
    <DetailPanel
      item={list.find((item) => item.id === id)}
      items={list}
      onOpen={() => {}}
      onClose={() => {}}
      title={(item) => `Case ${item.id}`}
    >
      {(item) => <p>Item {item.id}</p>}
    </DetailPanel>
  );
  const motion = (id: number) => screen.getByText(`Item ${id}`).parentElement?.className;

  it("brings the next item from below and the previous one from above", () => {
    const { rerender } = render(panel(2));
    expect(motion(2)).not.toContain("animate-in");
    rerender(panel(3));
    expect(motion(3)).toContain("slide-in-from-bottom");
    rerender(panel(1));
    expect(motion(1)).toContain("slide-in-from-top");
  });

  it("does not replay when the same item is loaded again", () => {
    const { rerender } = render(panel(2));
    rerender(panel(3));
    const before = screen.getByText("Item 3").parentElement;
    rerender(panel(3, [{ id: 1 }, { id: 2 }, { id: 3 }]));
    expect(screen.getByText("Item 3").parentElement).toBe(before);
  });

  it("does not move the item when the panel itself opens", () => {
    const { rerender } = render(panel(1));
    rerender(panel(undefined));
    rerender(panel(3));
    expect(motion(3)).not.toContain("animate-in");
  });
});

describe("the row of the open item", () => {
  it.each([
    [false, "smooth"],
    [true, "auto"],
  ])("comes into view (reduced motion: %s)", (reduced, behavior) => {
    const scrollIntoView = vi.fn<(options?: boolean | ScrollIntoViewOptions) => void>();
    Element.prototype.scrollIntoView = scrollIntoView;
    vi.stubGlobal("matchMedia", () => ({ matches: reduced }));
    const list = (open: boolean) => (
      <table>
        <tbody>
          <ListRow open={open} onOpen={() => {}}>
            <td>Row</td>
          </ListRow>
        </tbody>
      </table>
    );
    const { rerender } = render(list(false));
    expect(scrollIntoView).not.toHaveBeenCalled();
    rerender(list(true));
    expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: "nearest", behavior });
    vi.unstubAllGlobals();
  });
});

describe("closing the details panel", () => {
  it("returns to the row it ended on, not the one it began with", async () => {
    const items = [{ id: 1 }, { id: 2 }];
    const page = (openId: number | undefined) => (
      <>
        {items.map(({ id }) => (
          <OpenButton key={id} open={id === openId} onOpen={() => {}}>{`#${id}`}</OpenButton>
        ))}
        <DetailPanel
          item={items.find((item) => item.id === openId)}
          items={items}
          onOpen={() => {}}
          onClose={() => {}}
          title={(item) => `Case ${item.id}`}
        >
          {(item) => <p>Item {item.id}</p>}
        </DetailPanel>
      </>
    );
    const { rerender } = render(page(undefined));
    screen.getByRole("button", { name: "#1" }).focus();
    rerender(page(1));
    rerender(page(2));
    rerender(page(undefined));
    await vi.waitFor(() => expect(screen.getByRole("button", { name: "#2" })).toHaveFocus());
  });
});

describe("ConfirmDialog", () => {
  it("keeps its text while it closes, and asks about the next thing after that", () => {
    // jsdom runs no animations, so hold the dialog open the way an exit animation does.
    const real = window.getComputedStyle.bind(window);
    const style = vi.spyOn(window, "getComputedStyle").mockImplementation((element, pseudo) => {
      const computed = real(element, pseudo);
      const leaving = element.getAttribute("data-state") === "closed";
      return new Proxy(computed, {
        get: (target, key) => (key === "animationName" ? (leaving ? "exit" : "enter") : Reflect.get(target, key)),
      });
    });
    const dialog = (name: string | null) => (
      <ConfirmDialog
        open={name !== null}
        onOpenChange={() => {}}
        title={name ? `Delete: ${name}` : ""}
        description="Sure?"
        onConfirm={() => {}}
      />
    );
    const { rerender } = render(dialog("rules"));
    rerender(dialog(null));
    expect(screen.getByText("Delete: rules")).toBeInTheDocument();
    rerender(dialog("socials"));
    expect(screen.getByText("Delete: socials")).toBeInTheDocument();
    style.mockRestore();
  });
});

describe("Reveal", () => {
  it("moves only when it was switched on, not when the page opens", () => {
    const { rerender } = render(<Reveal when>Options</Reveal>);
    expect(screen.getByText("Options")).not.toHaveClass("animate-in");
    rerender(<Reveal when={false}>Options</Reveal>);
    expect(screen.queryByText("Options")).toBeNull();
    rerender(<Reveal when>Options</Reveal>);
    expect(screen.getByText("Options")).toHaveClass("animate-in");
  });
});

describe("SaveBar", () => {
  it("is there only while something changed", () => {
    const bar = (dirty: boolean) => <SaveBar dirty={dirty} saving={false} onDiscard={() => {}} />;
    const { rerender } = render(bar(false));
    expect(screen.queryByRole("button")).toBeNull();
    rerender(bar(true));
    expect(screen.getAllByRole("button")).toHaveLength(2);
    rerender(bar(false));
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("motion rules", () => {
  const sources = readdirSync(CLIENT, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".tsx"))
    .map((file) => ({ file, text: readFileSync(join(CLIENT, file), "utf8") }));
  const using = (pattern: RegExp) => sources.filter(({ text }) => pattern.test(text)).map(({ file }) => file);

  it("names the properties in every transition", () => {
    expect(using(/transition-all/)).toEqual([]);
  });

  it("opens dialogs in place", () => {
    // Offsets that cancelled out centring in Tailwind 3 throw the dialog across the screen in 4.
    expect(using(/slide-(in-from|out-to)-(left|right|top|bottom)-(1\/2|\[)/)).toEqual([]);
  });

  it("gives every panel that slides in a way to slide out", () => {
    const editors = sources.filter(({ text }) => /<EditorPanel\b/.test(text)).map(({ file }) => file.split("/").at(-1)?.replace(".tsx", ""));
    expect(editors.length).toBeGreaterThan(0);
    for (const editor of editors) {
      for (const { file, text } of sources.filter((source) => source.text.includes(`<${editor}\n`) || source.text.includes(`<${editor} `))) {
        expect(text, file).toMatch(new RegExp(`<PanelPresence>\\s*\\{\\w+ && \\(?\\s*<${editor}\\b`));
      }
    }
  });
});
