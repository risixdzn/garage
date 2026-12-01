import { useEffect, useRef, useState } from "react";

/**
 * For a list that can get long: how many of its `total` items to draw. It
 * starts with one page and adds a page whenever the marker placed after the
 * list comes near the screen, so a car with hundreds of modifications opens as
 * fast as one with ten. Starts over when `startOver` changes (another filter,
 * another order).
 */
export function useGrowingList(total: number, startOver: unknown, page = 30) {
  const [shown, setShown] = useState({ count: page, since: startOver });
  if (shown.since !== startOver) setShown({ count: page, since: startOver });
  const marker = useRef<HTMLDivElement>(null);
  const more = shown.count < total;

  useEffect(() => {
    const node = marker.current;
    if (!node || !more) return;
    // watched anew after each page: if the marker is still in reach, the next page follows at once
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setShown((current) => ({ ...current, count: current.count + page }));
      },
      { rootMargin: "800px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [more, shown.count, page]);

  return { count: shown.count, more, marker };
}
