/**
 * The longest term the group index's group and community searches (explore_groups,
 * explore_communities), a community's channel search (explore_channels) and the user index's bot
 * search (explore_bots) take: 20 bytes of UTF-8, their MAX_TERM_LENGTH measured with Rust's
 * `str::len`. A longer term is refused as TermTooLong, which the UIs showed as no matches (#10713).
 */
export const MAX_SEARCH_TERM_BYTES = 20;

const utf8 = new TextEncoder();

/**
 * The term as those searches send it: its first `MAX_SEARCH_TERM_BYTES`, cut between characters.
 * The backend matches the start of a name's words, so a long name typed in full still finds its
 * group by its start.
 */
export function searchTermToSend(term: string): string;
export function searchTermToSend(term: string | undefined): string | undefined;
export function searchTermToSend(term: string | undefined): string | undefined {
    if (term === undefined) return undefined;
    let size = 0;
    let end = 0;
    for (const char of term) {
        size += utf8.encode(char).length;
        if (size > MAX_SEARCH_TERM_BYTES) break;
        end += char.length;
    }
    return term.slice(0, end);
}
