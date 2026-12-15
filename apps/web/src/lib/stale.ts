/**
 * Optimistic-concurrency helpers for builder edits.
 *
 * Every step form renders the `updatedAt` it read. A save carries that stamp
 * back, and the action refuses a form whose stamp no longer matches the row.
 * `updateStep` goes further and uses the stamp as a compare-and-swap condition
 * on the write itself, so two simultaneous saves cannot both win.
 *
 * These live here rather than inside the action module so the check that the
 * verify script exercises is the check the action runs, not a lookalike.
 */

/** The `updatedAt` a form rendered, or undefined when it carried none. */
export function expectedStamp(raw: string): Date | undefined {
  if (!raw) {
    return undefined;
  }

  const parsed = new Date(raw);

  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

/**
 * True when the form was rendered from an older version of the row. A missing
 * stamp is treated as "no expectation" so a POST without the field (a forged
 * request, or an old bookmark) still gets the normal authorization path. A
 * malformed stamp is stale rather than ignored: it cannot have come from this
 * UI, and treating it as current would bypass the guard.
 */
export function stepIsStale(
  step: { updatedAt: Date },
  raw: string,
): boolean {
  if (!raw) {
    return false;
  }

  const expected = expectedStamp(raw);

  return expected === undefined || step.updatedAt.getTime() !== expected.getTime();
}
