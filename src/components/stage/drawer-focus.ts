// The contents of a drawer can change while it is open, e.g. when a file
// finishes loading. Always find the current ends of the tab order on demand.
function tabStops(panel: HTMLElement) {
  const controls = panel.querySelectorAll<HTMLElement>(
    'button, input, select, textarea, summary, audio[controls], a[href], [tabindex]',
  );
  return [...controls].filter(element => element.tabIndex >= 0 && !element.matches(":disabled")
    && !element.closest("[inert], [hidden]") && element.getClientRects().length
    && getComputedStyle(element).visibility === "visible");
}

export function bindDrawerFocus(panel: HTMLElement, fallback: HTMLElement | null, onEscape?: () => void) {
  const previous = document.activeElement;
  const focusFirst = () => tabStops(panel)[0]?.focus({ preventScroll: true });
  focusFirst();

  // Backstage, band portraits and replay can open a native modal over World
  // Tour. Let the browser manage that dialog and its return focus.
  const covered = () => !panel.isConnected || !!document.querySelector("dialog[open]");
  const contain = (event: FocusEvent) => {
    if (event.target instanceof HTMLElement && !panel.contains(event.target) && !covered()) focusFirst();
  };
  const trap = (event: KeyboardEvent) => {
    if (event.key !== "Tab" && !(event.key === "Escape" && onEscape)) return;
    if (event.defaultPrevented || event.isComposing || covered()) return;
    if (event.key === "Escape" && onEscape) {
      event.preventDefault();
      event.stopPropagation();
      onEscape();
      return;
    }
    const items = tabStops(panel);
    const first = items[0], last = items.at(-1);
    if (!panel.contains(document.activeElement) || document.activeElement === (event.shiftKey ? first : last)) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  };
  document.addEventListener("focusin", contain);
  document.addEventListener("keydown", trap);
  return () => {
    document.removeEventListener("focusin", contain);
    document.removeEventListener("keydown", trap);
    // Finder results can disappear as their destination opens.
    const target = previous instanceof HTMLElement && previous !== document.body
      && previous.isConnected && previous.getClientRects().length && !previous.matches(":disabled") ? previous : fallback;
    target?.focus({ preventScroll: true });
  };
}
