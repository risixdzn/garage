/**
 * The car a quick add is for: the one in view; with none in view, the one
 * chosen earlier, or the first. Undefined in an empty garage.
 */
export function targetCar<T extends { id: number }>(
  cars: readonly T[],
  inView: number | undefined,
  chosen: number | undefined,
): T | undefined {
  const withId = (id: number | undefined) => cars.find((car) => car.id === id);
  return withId(inView) || withId(chosen) || cars[0];
}

/** Whether the menu asks which car: when there are several and none of them is in view. */
export function asksForCar(cars: readonly { id: number }[], inView: number | undefined): boolean {
  return cars.length > 1 && !cars.some((car) => car.id === inView);
}
