import { useEffect, useState } from "react";
import { useCars } from "@/data/cars";
import { needsAttention } from "@/features/mileage/mileage-summary";
import { useGarageAttention } from "@/features/mileage/use-garage-attention";

/** Whether this phone can show a number on the app icon, and whether it may. */
export type BadgeSupport = "unsupported" | "ask" | "on" | "denied";

export function badgeSupport(): BadgeSupport {
  if (!("setAppBadge" in navigator) || typeof Notification === "undefined") return "unsupported";
  if (Notification.permission === "granted") return "on";
  return Notification.permission === "denied" ? "denied" : "ask";
}

const ALLOWED_EVENT = "garage:badge-allowed";

/** Asks for the permission iPhones require before an app may badge its icon. */
export async function allowBadge(): Promise<BadgeSupport> {
  if (badgeSupport() === "unsupported") return "unsupported";
  await Notification.requestPermission();
  const support = badgeSupport();
  if (support === "on") window.dispatchEvent(new Event(ALLOWED_EVENT)); // so the badge shows right away
  return support;
}

/**
 * Shows on the app icon how many cars need a mileage reading or a service
 * (iPhone home-screen apps since iOS 16.4, once allowed in Settings). It is set
 * while the app is open and stays after it is closed. It counts less than the
 * home lists on purpose: payments coming up and ideas for modifications are no reason to badge the icon.
 */
export function useAttentionBadge(): void {
  const attention = useGarageAttention(useCars());
  const count = attention ? [...attention.values()].filter(needsAttention).length : undefined;
  const [allowed, setAllowed] = useState(() => badgeSupport() === "on");
  useEffect(() => {
    const onAllowed = () => setAllowed(true);
    window.addEventListener(ALLOWED_EVENT, onAllowed);
    return () => window.removeEventListener(ALLOWED_EVENT, onAllowed);
  }, []);
  useEffect(() => {
    if (count === undefined || !allowed) return;
    const update = count > 0 ? navigator.setAppBadge(count) : navigator.clearAppBadge();
    update.catch(() => {}); // not allowed after all: the in-app reminders still show
  }, [count, allowed]);
}
