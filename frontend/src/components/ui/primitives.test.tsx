import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { APPEARANCE_KEY } from "../../lib/appearance";
import { MAX_NOTICES, NOTICE_MS, notify, useNotifications } from "../../state/notifications";
import { AppearanceSwitch } from "./AppearanceSwitch";
import { Breadcrumbs } from "./Breadcrumbs";
import { IconButton } from "./Button";
import { Dialog } from "./Dialog";
import { Field, TextInput } from "./Field";
import { Menu } from "./Menu";
import { Tabs } from "./Tabs";
import { Toaster } from "./Toaster";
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

describe("Menu with choices and a header", () => {
  function setup(onPaper = vi.fn()) {
    render(
      <Menu
        label="Account"
        header={<p>player@example.com</p>}
        items={[
          { id: "settings", label: "Settings", onSelect: vi.fn() },
          { id: "graphite", label: "Graphite", group: "Appearance", checked: true, onSelect: vi.fn() },
          { id: "paper", label: "Paper", group: "Appearance", checked: false, onSelect: onPaper },
          { id: "sign-out", label: "Sign out", onSelect: vi.fn() },
        ]}
      />,
    );
    return screen.getByRole("button", { name: "Account" });
  }

  it("groups the choices under their label, marks the current one, and reads the header as the description", async () => {
    const onPaper = vi.fn();
    await userEvent.click(setup(onPaper));
    const menu = screen.getByRole("menu", { name: "Account" });
    expect(menu).toHaveAccessibleDescription("player@example.com");
    const group = within(menu).getByRole("group", { name: "Appearance" });
    expect(within(group).getByRole("menuitemradio", { name: "Graphite" })).toHaveAttribute("aria-checked", "true");
    expect(within(group).getByRole("menuitemradio", { name: "Paper" })).toHaveAttribute("aria-checked", "false");
    expect(within(menu).getAllByRole("separator")).toHaveLength(2);
    await userEvent.click(within(group).getByRole("menuitemradio", { name: "Paper" }));
    expect(onPaper).toHaveBeenCalledTimes(1);
  });

  it("moves through the items of every group with the arrow keys", async () => {
    const trigger = setup();
    trigger.focus();
    await userEvent.keyboard("{ArrowDown}{ArrowDown}");
    expect(screen.getByRole("menuitemradio", { name: "Graphite" })).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "Sign out" })).toHaveFocus();
  });
});

describe("Breadcrumbs", () => {
  it("links every level but the current page, which it marks", () => {
    render(
      <MemoryRouter>
        <Breadcrumbs
          items={[
            { label: "Games", to: "/dashboard" },
            { label: "Morphy vs Duke Karl", to: "/x" },
          ]}
        />
      </MemoryRouter>,
    );
    const nav = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(nav).getByRole("link", { name: "Games" })).toHaveAttribute("href", "/dashboard");
    // The last crumb is the page itself: no link, even when one is given.
    expect(within(nav).queryByRole("link", { name: "Morphy vs Duke Karl" })).toBeNull();
    const current = within(nav).getByText("Morphy vs Duke Karl");
    expect(current).toHaveAttribute("aria-current", "page");
    expect(current).toHaveAttribute("title", "Morphy vs Duke Karl");
    expect(within(nav).getAllByRole("listitem")).toHaveLength(2);
  });
});

describe("notifications", () => {
  afterEach(() => {
    act(() => useNotifications.getState().clear());
    vi.useRealTimers();
  });

  it("keeps the newest few and shows a repeated message once", () => {
    notify("success", "One");
    notify("success", "One");
    expect(useNotifications.getState().notices).toHaveLength(1);
    for (const text of ["Two", "Three", "Four"]) notify("info", text);
    expect(useNotifications.getState().notices.map((n) => n.message)).toEqual(["Two", "Three", "Four"]);
    expect(useNotifications.getState().notices).toHaveLength(MAX_NOTICES);
  });

  it("announces errors assertively and the rest politely, in regions that exist before any notice", () => {
    render(<Toaster />);
    const region = screen.getByRole("region", { name: "Notifications" });
    const alert = within(region).getByRole("alert");
    const status = within(region).getByRole("status");
    expect(alert).toBeEmptyDOMElement();
    expect(status).toBeEmptyDOMElement();
    act(() => {
      notify("success", "Game deleted.");
      notify("error", "Could not save.");
    });
    expect(status).toHaveTextContent("Game deleted.");
    expect(alert).toHaveTextContent("Could not save.");
  });

  it("leaves after its time, unless the pointer rests on it", () => {
    vi.useFakeTimers();
    render(<Toaster />);
    act(() => {
      notify("success", "Saved.");
    });
    const notice = screen.getByText("Saved.").parentElement as HTMLElement;
    act(() => {
      notice.dispatchEvent(new PointerEvent("pointerover", { bubbles: true }));
    });
    // React's onPointerEnter listens for pointerover at the root.
    act(() => vi.advanceTimersByTime(NOTICE_MS.success * 2));
    expect(screen.getByText("Saved.")).toBeInTheDocument();
    act(() => {
      notice.dispatchEvent(new PointerEvent("pointerout", { bubbles: true, relatedTarget: document.body }));
    });
    act(() => vi.advanceTimersByTime(NOTICE_MS.success + 10));
    expect(screen.queryByText("Saved.")).toBeNull();
  });

  it("can be dismissed with its button", async () => {
    render(<Toaster />);
    act(() => {
      notify("error", "Could not save.");
    });
    await userEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByText("Could not save.")).toBeNull();
  });
});
