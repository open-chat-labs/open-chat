// Links the font stylesheet of the App tree main.ts mounts. The startup script in the production
// index.html has usually asked for it already, going by its own guess at the tree; when that guess
// was wrong, or there is no startup script (the dev server), this still gets the mounted tree its
// fonts.
//
// The startup script's link is for print until it has loaded (rollup.extras.mjs), and is still the
// one found here. The link added here needs no such care: by now there is no script left for it
// to hold back.
export function linkFonts(href: string): void {
    const linked = [...document.head.querySelectorAll<HTMLLinkElement>("link[rel=stylesheet]")];
    if (linked.some((link) => link.href === href)) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    document.head.appendChild(link);
}
