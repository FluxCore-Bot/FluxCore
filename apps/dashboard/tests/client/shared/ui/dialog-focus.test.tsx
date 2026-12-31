// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Dialog, DialogContent, DialogTitle } from "../../../../src/client/shared/ui/dialog";

function Example() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>first</button>
      <button onClick={() => setOpen(true)}>second</button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>Dialog</DialogTitle>
          <button>inside</button>
        </DialogContent>
      </Dialog>
    </>
  );
}

describe("DialogContent", () => {
  it("returns focus to whichever button opened it, without a DialogTrigger", async () => {
    render(<Example />);
    for (const name of ["second", "first"]) {
      const opener = screen.getByRole("button", { name });
      await userEvent.click(opener);
      await screen.findByRole("dialog");
      await userEvent.keyboard("{Escape}");
      await waitFor(() => expect(opener).toHaveFocus());
    }
  });
});
