// A long list in sections, rendered a page at a time (ChatListPanel: hundreds of chats, of which a dozen are in view).

/** A section as far as the pages go: its first rows, and how many it has in all. */
export type PagedSection<T, L extends string = string> = { label: L; rows: T[]; total: number };

/** The first `limit` rows across the sections, in order. A section past the limit is left out. */
export function pageSections<T, L extends string = string>(sections: readonly { label: L; rows: readonly T[] }[], limit: number): PagedSection<T, L>[] {
  let left = limit;
  return sections.flatMap(({ label, rows: all }) => {
    const rows = all.slice(0, left);
    left -= rows.length;
    return rows.length === 0 ? [] : [{ label, rows, total: all.length }];
  });
}
