import { useCallback, useRef, useState } from "react";

const CLOSE_ANIMATION_MS = 280;
const TAP_SHIELD_MS = 450;

/**
 * For a sheet that is shown by mounting it: `open` starts true, and `close()`
 * plays the slide-out before telling the parent to unmount it.
 */
export function useSheet(onClosed: () => void) {
  const [open, setOpen] = useState(true);
  const closing = useRef(false);
  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    setOpen(false);
    shieldTaps();
    setTimeout(onClosed, CLOSE_ANIMATION_MS);
  }, [onClosed]);
  return { open, close };
}

/**
 * An invisible cover over the whole screen for a moment, so the second tap of a
 * double tap does not land on what it was not meant for: whatever is underneath
 * a closing sheet, or the row an opening one slides under the thumb.
 */
export function shieldTaps() {
  const shield = document.createElement("div");
  shield.dataset.tapShield = "";
  // an open sheet turns taps off for the rest of the page, this cover included unless it says otherwise
  shield.style.cssText = "position:fixed;inset:0;z-index:60;pointer-events:auto";
  document.body.appendChild(shield);
  setTimeout(() => shield.remove(), TAP_SHIELD_MS);
}

/** Whether a tap landed on that cover: a sheet must not take it for a tap outside and close. */
export function isTapShield(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && target.dataset.tapShield !== undefined;
}
