// Getting about (#11170): what the old trees do with the browser's own controls. Legacy refs are
// under frontend/app/src.

export const rows = [
    {
        id: "navigation-browser-back",
        capability: "The browser's back closes the page open over the one its URL names",
        legacy: ["components_mobile/home/SlidingModals.svelte:227"],
        desktop: {
            difference: "dialogs and panels with no URL aren't in the browser's history",
            decided: "Julian 2026-12-17",
        },
        mobile: "the browser's back closes a sheet, then the screen under it, then leaves the page",
    },
];
