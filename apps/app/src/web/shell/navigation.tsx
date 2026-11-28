// spec/app/nav.md, "Story: Move around"
import { createContext, use, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { flushSync } from "react-dom";
import { Button } from "@repo/ui";

export type OpenPath = (path: string) => void;

export const NavigationContext = createContext<OpenPath | null>(null);

export function useOpenPath() {
  const openPath = use(NavigationContext);
  if (!openPath) throw new Error("navigation actions render inside App");
  return openPath;
}

export function useNavDisclosure({ contain = false, closeKey }: { contain?: boolean; closeKey?: string } = {}) {
  const [open, setOpen] = useState(false);
  const [seenKey, setSeenKey] = useState(closeKey);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);
  if (closeKey !== seenKey) {
    setSeenKey(closeKey);
    if (open) setOpen(false);
  }

  function close() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  function toggle(trigger: HTMLButtonElement) {
    triggerRef.current = trigger;
    if (open) {
      close();
      return;
    }
    if (!contain) {
      setOpen(true);
      return;
    }
    // eslint-disable-next-line @eslint-react/dom-no-flush-sync -- focus must enter the menu within this activation; the panel is display:none until the open state commits, so the commit has to land first
    flushSync(() => setOpen(true));
    const panel = panelRef.current;
    (panel?.querySelector<HTMLAnchorElement>("[aria-current='page']") ?? panel?.querySelector<HTMLAnchorElement>("nav a"))?.focus();
  }

  function onKeyDown(event: KeyboardEvent) {
    if (!open) return;
    if (event.key === "Escape") {
      close();
      return;
    }
    const panel = panelRef.current;
    if (!contain || event.key !== "Tab" || !panel) return;
    const focusable = panel.querySelectorAll<HTMLElement>("a[href], button:not([disabled])");
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) return;
    const inside = panel.contains(document.activeElement);
    if (event.shiftKey && (!inside || document.activeElement === first)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (!inside || document.activeElement === last)) {
      event.preventDefault();
      first.focus();
    }
  }

  return { open, setOpen, close, toggle, triggerRef, panelRef, onKeyDown };
}

export function MobileMenuButton({
  open,
  controls,
  label,
  buttonRef,
  onClick,
}: {
  open: boolean;
  controls: string;
  label: string;
  buttonRef?: RefObject<HTMLButtonElement | null>;
  onClick: (button: HTMLButtonElement) => void;
}) {
  return (
    <Button
      variant="outline"
      size="icon"
      ref={buttonRef}
      data-menu-button
      aria-expanded={open}
      aria-controls={controls}
      aria-label={(open ? "Close " : "Open ") + label}
      onClick={(event) => onClick(event.currentTarget)}
    >
      <span data-menu-glyph aria-hidden="true">
        <span />
      </span>
    </Button>
  );
}
