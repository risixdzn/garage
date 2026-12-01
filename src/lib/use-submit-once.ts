import { useCallback, useRef, useState } from "react";

/**
 * For a form that closes once saved: `submit(save)` runs `save` only the first
 * time, however fast Save is tapped again. If saving fails, it can be tried again.
 */
export function useSubmitOnce() {
  const [submitting, setSubmitting] = useState(false);
  const started = useRef(false);
  const submit = useCallback(async (save: () => Promise<void>) => {
    if (started.current) return;
    started.current = true;
    setSubmitting(true);
    try {
      await save();
    } catch (error) {
      started.current = false;
      setSubmitting(false);
      throw error;
    }
  }, []);
  return { submitting, submit };
}
