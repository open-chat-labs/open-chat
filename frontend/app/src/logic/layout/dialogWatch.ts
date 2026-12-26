import { openDialogs } from "@openchat/ui/src/lib/behaviours/modal";

/**
 * Calls `changed` with whether a dialog (a sheet or a menu, on native) is open: at once, then
 * whenever something comes or goes on the page, or becomes a dialog. Returns what stops it. An inert one doesn't count
 * (on a native screen that another has come over), nor one `ignore` leaves out. Watch only while
 * the answer matters: a busy chat changes the page all the time.
 */
export function watchDialogs(
    changed: (open: boolean) => void,
    ignore: (dialog: Element) => boolean = () => false,
): () => void {
    const inTheWay = (dialog: Element) => dialog.closest("[inert]") === null && !ignore(dialog);
    const check = () => changed(openDialogs().some(inTheWay));
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        // native's community switcher is always there, and a dialog only once it's pulled open
        attributeFilter: ["aria-modal", "inert"],
    });
    return () => observer.disconnect();
}
