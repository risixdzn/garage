/**
 * Keeps the CSS variable --keyboard set to how much of the screen the on-screen
 * keyboard covers, so a form can leave room to scroll its last fields and the
 * Save button above it.
 */
export function trackKeyboardInset(): void {
  const viewport = window.visualViewport;
  if (!viewport) return;
  const update = () => {
    const covered = Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop));
    document.documentElement.style.setProperty("--keyboard", covered + "px");
  };
  viewport.addEventListener("resize", update);
  viewport.addEventListener("scroll", update);
}
