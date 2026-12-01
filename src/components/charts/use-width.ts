import { useEffect, useState } from "react";

/** The width of an element in CSS pixels, kept up to date as it resizes; 0 until it has been measured. Give `ref` to the element. */
export function useWidth<T extends Element>() {
  const [element, setElement] = useState<T | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return { ref: setElement, width };
}
