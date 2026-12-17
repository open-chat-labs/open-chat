// A list's row is worked out again whenever anything it's built from changes (a message in another chat, a user
// loading), and mostly comes out as it was. Its component reads its props off the row, so a new object makes it redo
// everything it shows though nothing in it changed: a row that comes out the same has to stay the object it was.

/** Whether two objects have the same fields, each the same (`===`). */
export function sameFields<T extends object>(a: T, b: T): boolean {
  const keys = Object.keys(a) as (keyof T)[];
  return keys.length === Object.keys(b).length && keys.every((key) => key in b && a[key] === b[key]);
}

/**
 * A function to pass each of a list's rows through, with its id, as it's worked out: one with the fields it had comes
 * back as the object it was. For rows of plain values: a function or an array made with the row is a new one each
 * time, so the row would never be the same.
 */
export function keepSame<T extends object>(): (id: string, next: T) => T {
  const kept = new Map<string, T>();
  return (id, next) => {
    const was = kept.get(id);
    if (was !== undefined && sameFields(was, next)) return was;
    kept.set(id, next);
    return next;
  };
}
