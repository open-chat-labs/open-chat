/**
 * Whether an embedded channel's URL can be saved: a full https URL. The website frames only https
 * pages and the community canister refuses anything else, so the dialogs hold the rest back.
 */
export function embedUrlOk(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' && parsed.hostname.includes('.');
  } catch {
    return false;
  }
}
