import { MOD_STATUSES, type ModStatus, type StepDates } from "./mod";

const stepIndex = (step: ModStatus) => MOD_STATUSES.indexOf(step);

/** Whether a modification at `status` has gone through `step`. */
export const reached = (step: ModStatus, status: ModStatus) => stepIndex(step) <= stepIndex(status);

/** The step after `status`, or undefined once installed. */
export const nextStatus = (status: ModStatus): ModStatus | undefined => MOD_STATUSES[stepIndex(status) + 1];

/** Only the dates of steps reached at `status`, without empty ones. */
export function prune(dates: StepDates, status: ModStatus): StepDates {
  const kept: StepDates = {};
  for (const step of MOD_STATUSES) {
    const day = dates[step];
    if (day && reached(step, status)) kept[step] = day;
  }
  return kept;
}

/**
 * The timeline after a modification moves to `status` on `day`: the new step
 * is stamped with `day` unless it already has a date, earlier steps keep
 * theirs, and steps that are no longer reached lose theirs.
 */
export function moveTo(dates: StepDates, status: ModStatus, day: string): StepDates {
  const moved = prune(dates, status);
  if (!moved[status]) moved[status] = day;
  return moved;
}
