// @vitest-environment jsdom
import { useState } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  createBrowserHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

import { useDiscardPrompt } from "../../../../src/client/shared/hooks/useDiscardPrompt";

const closed = vi.fn();

function Editor() {
  const [text, setText] = useState("");
  const { guard, prompt } = useDiscardPrompt(text !== "");
  return (
    <>
      {prompt}
      <input aria-label="text" value={text} onChange={(e) => setText(e.target.value)} />
      <button type="button" onClick={() => guard(closed)}>
        close
      </button>
    </>
  );
}

async function open() {
  const root = createRootRoute({
    component: () => (
      <>
        <Link to="/other">other</Link>
        <Outlet />
      </>
    ),
  });
  const router = createRouter({
    routeTree: root.addChildren([
      createRoute({ getParentRoute: () => root, path: "/", component: Editor }),
      createRoute({ getParentRoute: () => root, path: "/other", component: () => <p>other page</p> }),
    ]),
    history: createBrowserHistory(),
  });
  render(<RouterProvider router={router} />);
  await screen.findByLabelText("text");
  return router;
}

const type = () => fireEvent.change(screen.getByLabelText("text"), { target: { value: "draft" } });
const reload = () => {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState(null, "", "/");
});

it("stays out of the way when nothing changed", async () => {
  await open();
  expect(reload()).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "close" }));
  expect(closed).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("link", { name: "other" }));
  expect(await screen.findByText("other page")).toBeInTheDocument();
});

it("asks before leaving the page, and keeps the edits when told to", async () => {
  const router = await open();
  type();
  expect(reload()).toBe(true);

  fireEvent.click(screen.getByRole("link", { name: "other" }));
  await screen.findByRole("dialog", { name: "rules:editor.discardChangesTitle" });
  fireEvent.click(screen.getByRole("button", { name: "actions.cancel" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(router.state.location.pathname).toBe("/");
  expect(screen.getByLabelText("text")).toHaveValue("draft");

  fireEvent.click(screen.getByRole("link", { name: "other" }));
  fireEvent.click(await screen.findByRole("button", { name: "rules:editor.discardChanges" }));
  expect(await screen.findByText("other page")).toBeInTheDocument();
});

it("does not ask when only the filter in the address changes", async () => {
  const router = await open();
  type();
  await act(() => router.navigate({ to: "/", search: { page: 2 } as never }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.getByLabelText("text")).toHaveValue("draft");
});

it("asks before closing something that holds edits", async () => {
  await open();
  type();
  fireEvent.click(screen.getByRole("button", { name: "close" }));
  expect(closed).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "rules:editor.discardChanges" }));
  expect(closed).toHaveBeenCalledTimes(1);
});
