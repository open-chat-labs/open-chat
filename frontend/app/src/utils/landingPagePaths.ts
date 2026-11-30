// Its own module, with nothing imported, so main.ts can pick the App tree by it (utils/layout.ts)
// without loading urls.ts.

// oc.app paths that are public marketing / landing pages rather than in-app
// content. The markdown renderer rewrites oc.app links to relative urls (see
// utils/markdown.ts) so that links to chats/groups/users deep-link into the
// app. In the native app these landing-page links should instead open in an
// external browser tab. Every landing route in utils/routeTable.ts has its
// path here (routeTable.spec.ts checks).
const landingPagePaths = new Set([
    "home",
    "features",
    "roadmap",
    "blog",
    "whitepaper",
    "guidelines",
    "terms",
    "privacy",
    "faq",
    "diamond",
    "architecture",
    "csea-reporting",
]);

export function isLandingPagePath(pathname: string): boolean {
    const first = pathname.split("/").filter((s) => s.length > 0)[0];
    return first !== undefined && landingPagePaths.has(first.toLowerCase());
}
