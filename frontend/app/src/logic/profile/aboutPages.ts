// The website's About pages the app has (Learn's, and the guidelines), which the web's profile and
// the You tab link to. The web's profile also links to the metrics page, which is on another site
// (WEB_ABOUT_PAGES); the You tab doesn't (Julian, 2026-12-22).
export const ABOUT_PAGES = [
    "features",
    "roadmap",
    "architecture",
    "whitepaper",
    "faq",
    "blog",
    "guidelines",
];

export const WEB_ABOUT_PAGES = [...ABOUT_PAGES, "metrics"];

/** OpenChat's metrics, as the old main menu links to them. */
export const METRICS_URL = "https://tokenterminal.com/terminal/projects/openchat";
