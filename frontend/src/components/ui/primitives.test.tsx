import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { APPEARANCE_KEY } from "../../lib/appearance";
import { AppearanceSwitch } from "./AppearanceSwitch";
import { IconButton } from "./Button";
import { Dialog } from "./Dialog";
import { Field, TextInput } from "./Field";
import { Menu } from "./Menu";
import { Tabs } from "./Tabs";
import { Tooltip } from "./Tooltip";

describe("Menu", () => {
  function setup() {
    const onRename = vi.fn();
    const onDelete = vi.fn();
    render(
      <Menu
        label="Game actions"
        items={[
          { id: "rename", label: "Rename", onSelect: onRename },
          { id: "archive", label: "Archive", onSelect: vi.fn(), disabled: true },
          { id: "delete", label: "Delete", onSelect: onDelete, danger: true },
        ]}
      />,
    );
    return { trigger: screen.getByRole("button", { name: "Game actions" }), onRename, onDelete };
  }

  it("opens on the first item with ArrowDown and on the last with ArrowUp", async () => {
    const { trigger } = setup();
    expect(trigger).toHaveAttribute("aria-haspopup", "menu");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    trigger.focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("menuitem", { name: "Rename" })).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    await userEvent.keyboard("{ArrowUp}");
    expect(screen.getByRole("menuitem", { name: "Delete" })).toHaveFocus();
  });

  it("moves with the arrow keys, skips disabled items and wraps", async () => {
    const { trigger } = setup();
    trigger.focus();
    await userEvent.keyboard("{ArrowDown}{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "Delete" })).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "Rename" })).toHaveFocus();
    await userEvent.keyboard("{End}");
    expect(screen.getByRole("menuitem", { name: "Delete" })).toHaveFocus();
    await userEvent.keyboard("{Home}");
    expect(screen.getByRole("menuitem", { name: "Rename" })).toHaveFocus();
  });

  it("closes with Escape and gives focus back to the button", async () => {
    const { trigger } = setup();
    trigger.focus();
    await userEvent.keyboard("{ArrowDown}{Escape}");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveFocus();
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("runs the chosen action and closes", async () => {
    const { trigger, onDelete } = setup();
    await userEvent.click(trigger);
    await userEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
    expect(onDelete).toHaveBeenCalledOnce();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("closes on a click outside", async () => {
    const { trigger } = setup();
    await userEvent.click(trigger);
    await userEvent.click(document.body);
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });
});

describe("Tabs", () => {
  function Example() {
    const [value, setValue] = useState<"a" | "b" | "c">("a");
    return (
      <Tabs
        label="Sections"
        value={value}
        onChange={setValue}
        items={[
          { value: "a", label: "Overview" },
          { value: "b", label: "Openings", count: 3 },
          { value: "c", label: "Phases" },
        ]}
      >
        <p>Panel {value}</p>
      </Tabs>
    );
  }

  it("keeps only the selected tab in the Tab order and labels the panel with it", () => {
    render(<Example />);
    const selected = screen.getByRole("tab", { selected: true });
    expect(selected).toHaveTextContent("Overview");
    expect(selected).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("tab", { name: /Openings/ })).toHaveAttribute("tabindex", "-1");
    expect(screen.getByRole("tabpanel")).toHaveAccessibleName("Overview");
  });

  it("selects with the arrow keys, Home and End, wrapping at the ends", async () => {
    render(<Example />);
    screen.getByRole("tab", { selected: true }).focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { selected: true })).toHaveTextContent("Openings");
    expect(screen.getByRole("tab", { selected: true })).toHaveFocus();
    expect(screen.getByText("Panel b")).toBeInTheDocument();
    await userEvent.keyboard("{End}");
    expect(screen.getByRole("tab", { selected: true })).toHaveTextContent("Phases");
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { selected: true })).toHaveTextContent("Overview");
    await userEvent.keyboard("{ArrowLeft}");
    expect(screen.getByRole("tab", { selected: true })).toHaveTextContent("Phases");
  });
});

describe("Tooltip", () => {
  it("shows at once on keyboard focus and hides on Escape", async () => {
    render(
      <Tooltip content="Flip board">
        <button type="button">Flip</button>
      </Tooltip>,
    );
    await userEvent.tab();
    const tip = screen.getByRole("tooltip", { hidden: true });
    expect(tip).toBeVisible();
    expect(screen.getByRole("button", { name: "Flip" })).toHaveAccessibleDescription("Flip board");
    await userEvent.keyboard("{Escape}");
    expect(tip).not.toBeVisible();
  });

  it("names an icon button without describing it twice", () => {
    render(<IconButton label="Flip board" icon={<span aria-hidden>↕</span>} />);
    const button = screen.getByRole("button", { name: "Flip board" });
    expect(button).not.toHaveAttribute("aria-describedby");
  });
});

describe("Dialog", () => {
  function Example({ onClose }: { onClose?: () => void }) {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          Delete game
        </button>
        <Dialog
          open={open}
          onClose={() => {
            onClose?.();
            setOpen(false);
          }}
          title="Delete this game?"
          description="This cannot be undone."
        />
      </>
    );
  }

  it("is labelled and described, and closes from its close button", async () => {
    const onClose = vi.fn();
    render(<Example onClose={onClose} />);
    await userEvent.click(screen.getByRole("button", { name: "Delete game" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("open");
    expect(dialog).toHaveAccessibleName("Delete this game?");
    expect(dialog).toHaveAccessibleDescription("This cannot be undone.");
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("closes on Escape (the cancel event) and returns focus to what opened it", async () => {
    render(<Example />);
    const opener = screen.getByRole("button", { name: "Delete game" });
    await userEvent.click(opener);
    screen.getByRole("dialog").dispatchEvent(new Event("cancel", { cancelable: true }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(opener).toHaveFocus();
  });
});

describe("Field", () => {
  it("ties the label and the hint to the control", () => {
    render(
      <Field label="Display name" hint="Shown on shared games.">
        {(c) => <TextInput {...c} />}
      </Field>,
    );
    const input = screen.getByLabelText("Display name");
    expect(input).toHaveAccessibleDescription("Shown on shared games.");
    expect(input).not.toHaveAttribute("aria-invalid");
  });

  it("replaces the hint with the error and marks the control invalid", () => {
    render(
      <Field label="Email" hint="We never share it." error="Enter an email address.">
        {(c) => <TextInput {...c} />}
      </Field>,
    );
    const input = screen.getByLabelText("Email");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Enter an email address.");
    expect(screen.queryByText("We never share it.")).toBeNull();
  });
});

describe("AppearanceSwitch", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.setAttribute("data-theme", "graphite");
  });

  it("applies and stores the chosen appearance", async () => {
    render(<AppearanceSwitch />);
    const group = screen.getByRole("radiogroup", { name: "Appearance" });
    expect(group).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Graphite" })).toBeChecked();
    await userEvent.click(screen.getByRole("radio", { name: "Paper" }));
    expect(document.documentElement.dataset.theme).toBe("paper");
    expect(localStorage.getItem(APPEARANCE_KEY)).toBe("paper");
    expect(screen.getByRole("radio", { name: "Paper" })).toBeChecked();
  });

  it("keeps accessible names when it shows icons only", () => {
    render(<AppearanceSwitch compact />);
    for (const name of ["Graphite", "Paper", "System"]) expect(screen.getByRole("radio", { name })).toBeInTheDocument();
  });
});
