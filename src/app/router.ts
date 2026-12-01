import { useEffect, useState } from "react";

// Screens: the garage (#/); one car, a tab at a time: its summary (#/car/12), its
// modifications (#/car/12/mods), its mileage (#/car/12/mileage) and its photos
// (#/car/12/photos); the expenses of every car (#/expenses) or of one
// (#/expenses/12), a sub-tab at a time (#/expenses/records, #/expenses/12/recurring…);
// and settings (#/settings).
// The address bar hash is the only navigation state, so the phone's back
// gesture just works.

/** The tabs of a car; the first is the one its plain address opens. */
export const CAR_TABS = ["summary", "mods", "mileage", "photos"] as const;
export type CarTab = (typeof CAR_TABS)[number];

/** The sub-tabs of the expenses; the first is the one their plain address opens. */
export const EXPENSES_TABS = ["overview", "records", "recurring", "estimates"] as const;
export type ExpensesTab = (typeof EXPENSES_TABS)[number];

export type Route =
  | { screen: "garage" }
  | { screen: "car"; carId: number; tab: CarTab }
  | { screen: "expenses"; carId?: number; tab: ExpensesTab }
  | { screen: "settings" };

export const paths = {
  garage: "#/",
  car: (carId: number) => `#/car/${carId}`,
  carMods: (carId: number) => `#/car/${carId}/mods`,
  mileage: (carId: number) => `#/car/${carId}/mileage`,
  carPhotos: (carId: number) => `#/car/${carId}/photos`,
  /** Every car's expenses, or one car's, on one of the sub-tabs (the overview when not said). */
  expenses: (carId?: number, tab: ExpensesTab = "overview") =>
    ["#/expenses", ...(carId === undefined ? [] : [carId]), ...(tab === "overview" ? [] : [tab])].join("/"),
  settings: "#/settings",
};

/** The address of one of a car's tabs. */
export function carTabPath(carId: number, tab: CarTab): string {
  if (tab === "mods") return paths.carMods(carId);
  if (tab === "mileage") return paths.mileage(carId);
  if (tab === "photos") return paths.carPhotos(carId);
  return paths.car(carId);
}

export function parseRoute(hash: string): Route {
  const car = /^#\/car\/(\d+)(?:\/([a-z]+))?$/.exec(hash);
  if (car) {
    // the first tab has no word of its own; an unknown word after the car is no address at all (the same goes for the expenses)
    const tab = car[2] === undefined ? "summary" : CAR_TABS.slice(1).find((each) => each === car[2]);
    if (tab) return { screen: "car", carId: Number(car[1]), tab };
  }
  const expenses = /^#\/expenses(?:\/(\d+))?(?:\/([a-z]+))?$/.exec(hash);
  if (expenses) {
    const tab = expenses[2] === undefined ? "overview" : EXPENSES_TABS.slice(1).find((each) => each === expenses[2]);
    if (tab) return expenses[1] ? { screen: "expenses", carId: Number(expenses[1]), tab } : { screen: "expenses", tab };
  }
  if (hash === paths.settings) return { screen: "settings" };
  return { screen: "garage" };
}

export function useRoute(): Route {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const onChange = () => setHash(location.hash);
    addEventListener("hashchange", onChange);
    return () => removeEventListener("hashchange", onChange);
  }, []);
  return parseRoute(hash);
}

export function goTo(path: string): void {
  location.hash = path;
}

/** Goes to `path` in place of the current address: for moving between tabs, so that back leaves them instead of walking through them. */
export function switchTo(path: string): void {
  location.replace(path);
}
