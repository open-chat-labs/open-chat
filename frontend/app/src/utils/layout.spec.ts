import {
    interfaceChoiceOf,
    interfaceSwitchOffered,
    isWebsitePage,
    layoutOverrideOf,
    layoutSwitchAt,
    loadsAnotherTree,
    selectLayout,
    siteSwitchOffered,
    type LayoutInputs,
} from "./layout";

// A desktop browser at 1200px with no flags; each test changes what it's about
function inputs(overrides: Partial<LayoutInputs>): LayoutInputs {
    return {
        mobileLayoutFlag: undefined,
        webLayoutFlag: undefined,
        nativeLayoutFlag: undefined,
        width: 1200,
        coarsePointer: false,
        canHover: true,
        nativeApp: false,
        override: undefined,
        interfaceChoice: "new",
        websitePage: false,
        ...overrides,
    };
}

// The old signature's four inputs, for the cases from before the native layout
function legacy(
    mobileLayoutFlag: string | undefined,
    webLayoutFlag: string | undefined,
    isMobileWidth: boolean,
    nativeApp: boolean,
) {
    return selectLayout(
        inputs({ mobileLayoutFlag, webLayoutFlag, width: isMobileWidth ? 400 : 1200, nativeApp }),
    );
}

describe("selectLayout without the native flag", () => {
    test("v2 flag on a narrow viewport selects the mobile app", () => {
        expect(legacy("v2", undefined, true, false)).toBe("v2");
    });
    test("v2 flag on a wide viewport selects the desktop app", () => {
        expect(legacy("v2", undefined, false, false)).toBe("v1");
    });
    test("v1 flag always selects the desktop app", () => {
        expect(legacy("v1", undefined, true, false)).toBe("v1");
        expect(legacy("v1", undefined, false, false)).toBe("v1");
    });
    test("missing flags select the desktop app", () => {
        expect(legacy(undefined, undefined, true, false)).toBe("v1");
        expect(legacy(undefined, undefined, false, false)).toBe("v1");
    });
    test("v3 web flag on a wide viewport selects the new web app", () => {
        expect(legacy(undefined, "v3", false, false)).toBe("v3");
        expect(legacy("v2", "v3", false, false)).toBe("v3");
    });
    test("v3 web flag on a narrow viewport keeps the existing apps", () => {
        expect(legacy(undefined, "v3", true, false)).toBe("v1");
        expect(legacy("v2", "v3", true, false)).toBe("v2");
    });
    test("v3 web flag in a native app keeps the existing apps", () => {
        expect(legacy(undefined, "v3", false, true)).toBe("v1");
        expect(legacy("v2", "v3", false, true)).toBe("v1");
        expect(legacy("v2", "v3", true, true)).toBe("v2");
    });
    test("any other web flag value is ignored", () => {
        expect(legacy(undefined, "v4", false, false)).toBe("v1");
    });
    test("ignores the pointer and the stored override", () => {
        const phone = { width: 400, coarsePointer: true, canHover: false };
        expect(selectLayout(inputs({ ...phone, mobileLayoutFlag: "v2" }))).toBe("v2");
        expect(
            selectLayout(inputs({ ...phone, override: "desktop", mobileLayoutFlag: "v2" })),
        ).toBe("v2");
        expect(selectLayout(inputs({ override: "mobile", webLayoutFlag: "v3" }))).toBe("v3");
    });
    test("any other native flag value is ignored", () => {
        expect(selectLayout(inputs({ nativeLayoutFlag: "v3", nativeApp: true }))).toBe("v1");
    });
});

describe("selectLayout with the native flag", () => {
    const native = { nativeLayoutFlag: "v4" };
    const phone = { ...native, width: 390, coarsePointer: true, canHover: false };
    const tablet = { ...native, coarsePointer: true, canHover: false };

    test("the apps always get the native tree", () => {
        for (const width of [390, 800, 1400]) {
            expect(selectLayout(inputs({ ...native, nativeApp: true, width })), `${width}`).toBe(
                "v4",
            );
        }
        expect(selectLayout(inputs({ ...native, nativeApp: true, override: "desktop" }))).toBe(
            "v4",
        );
    });

    test("a phone's browser gets the native tree", () => {
        expect(selectLayout(inputs(phone))).toBe("v4");
        // whatever the build's other flags say
        expect(
            selectLayout(inputs({ ...phone, mobileLayoutFlag: "v2", webLayoutFlag: "v3" })),
        ).toBe("v4");
    });

    test("a narrow viewport that isn't a desktop pointer's gets the native tree", () => {
        // a phone that says it can hover
        expect(selectLayout(inputs({ ...native, width: 390, coarsePointer: true }))).toBe("v4");
        // no pointer at all
        expect(selectLayout(inputs({ ...native, width: 390, canHover: false }))).toBe("v4");
    });

    test("a narrow desktop window stays on the desktop site", () => {
        expect(selectLayout(inputs({ ...native, width: 600 }))).toBe("v1");
        expect(selectLayout(inputs({ ...native, width: 600, webLayoutFlag: "v3" }))).toBe("v3");
    });

    test("a tablet gets the native tree in portrait and the desktop site in landscape", () => {
        expect(selectLayout(inputs({ ...tablet, width: 820 }))).toBe("v4");
        expect(selectLayout(inputs({ ...tablet, width: 1023 }))).toBe("v4");
        expect(selectLayout(inputs({ ...tablet, width: 1024, webLayoutFlag: "v3" }))).toBe("v3");
    });

    test("a desktop browser gets the desktop site: the new web UI in a build with it", () => {
        expect(selectLayout(inputs(native))).toBe("v1");
        expect(selectLayout(inputs({ ...native, webLayoutFlag: "v3" }))).toBe("v3");
    });

    test("the stored override beats the automatic rule in a browser", () => {
        const portrait = { ...tablet, width: 820, override: "desktop" as const };
        expect(selectLayout(inputs(portrait))).toBe("v1");
        expect(selectLayout(inputs({ ...portrait, webLayoutFlag: "v3" }))).toBe("v3");
        expect(selectLayout(inputs({ ...native, override: "mobile" }))).toBe("v4");
    });

    // invariant 3 (#10833): the desktop site has no narrow layout, so on a phone its "Switch to
    // mobile site" is out of reach; a phone that stored "desktop" keeps the native tree
    test("a phone's stored desktop override is ignored", () => {
        expect(selectLayout(inputs({ ...phone, override: "desktop", webLayoutFlag: "v3" }))).toBe(
            "v4",
        );
    });
});

// #10718 invariant 1: the native tree has no screen for the website's own pages, so a phone's
// browser loads them from the desktop site, which shows them at any width
describe("the website's own pages", () => {
    const phone = {
        nativeLayoutFlag: "v4",
        webLayoutFlag: "v3",
        width: 390,
        coarsePointer: true,
        canHover: false,
    };

    test("are the desktop site's in a phone's browser, and the native tree's in the apps", () => {
        expect(selectLayout(inputs({ ...phone, websitePage: true }))).toBe("v3");
        expect(selectLayout(inputs({ ...phone, websitePage: true, override: "mobile" }))).toBe(
            "v3",
        );
        expect(selectLayout(inputs({ ...phone, websitePage: true, nativeApp: true }))).toBe("v4");
    });

    // #10718 invariant 2: Landing's sign-in goes on into the app, which is the native tree there
    test("take a page load to reach from the app in a phone's browser, and to leave", () => {
        const app = { layout: "v4" as const, inputs: inputs(phone) };
        expect(loadsAnotherTree(app, "/home", true)).toBe(true);
        expect(loadsAnotherTree(app, "/terms", true)).toBe(true);
        expect(loadsAnotherTree(app, "/community/abc", true)).toBe(false);

        const landing = { layout: "v3" as const, inputs: inputs({ ...phone, websitePage: true }) };
        expect(loadsAnotherTree(landing, "/", true)).toBe(true);
        expect(loadsAnotherTree(landing, "/privacy", true)).toBe(false);
    });

    test("#11247 invariants 1, 3 and 5: '/' is one signed out, but not signed in or in the apps", () => {
        const at = (signedIn: boolean, on: Partial<LayoutInputs> = {}) =>
            selectLayout(inputs({ ...phone, ...on, websitePage: isWebsitePage("/", signedIn) }));
        expect(at(false)).toBe("v3");
        expect(at(true)).toBe("v4");
        expect(at(false, { nativeApp: true })).toBe("v4");
        // a link to a chat opened signed out is the app's
        expect(isWebsitePage("/group/abc", false)).toBe(false);
    });

    // the start that finds its session has expired, and the home page someone signs in on. Each
    // loads the other tree, which mustn't send them back
    test("#11247 invariants 4 and 6: '/' takes one page load once who's signed in changes", () => {
        const app = { layout: "v4" as const, inputs: inputs(phone) };
        const home = { layout: "v3" as const, inputs: inputs({ ...phone, websitePage: true }) };
        expect(loadsAnotherTree(app, "/", false)).toBe(true);
        expect(loadsAnotherTree(home, "/", false)).toBe(false);
        expect(loadsAnotherTree(home, "/", true)).toBe(true);
        expect(loadsAnotherTree(app, "/", true)).toBe(false);
    });

    test("never take a page load on a desktop or in the apps", () => {
        const desktop = {
            layout: "v3" as const,
            inputs: inputs({ ...phone, width: 1200, coarsePointer: false, canHover: true }),
        };
        expect(loadsAnotherTree(desktop, "/", false)).toBe(false);
        expect(loadsAnotherTree(desktop, "/", true)).toBe(false);
        expect(loadsAnotherTree(desktop, "/home", true)).toBe(false);

        const app = { layout: "v4" as const, inputs: inputs({ ...phone, nativeApp: true }) };
        expect(loadsAnotherTree(app, "/home", true)).toBe(false);
        expect(loadsAnotherTree(app, "/", false)).toBe(false);
    });
});

describe("the stored layout override", () => {
    test("is the one picked", () => {
        expect(layoutOverrideOf("mobile")).toBe("mobile");
        expect(layoutOverrideOf("desktop")).toBe("desktop");
    });

    test("is none for nothing stored or anything else", () => {
        expect(layoutOverrideOf(null)).toBeUndefined();
        expect(layoutOverrideOf(undefined)).toBeUndefined();
        expect(layoutOverrideOf("tablet")).toBeUndefined();
    });
});

describe("the classic interface (#11530)", () => {
    const newUis = { webLayoutFlag: "v3", nativeLayoutFlag: "v4" };
    const phone = { width: 390, coarsePointer: true, canHover: false };
    // what each device loads, and what a build without the new UIs gives it. A website build has
    // OC_MOBILE_LAYOUT=v1; the apps, and the over-the-air zips they take, have v2
    const devices: [string, Partial<LayoutInputs>, "v1" | "v2"][] = [
        ["a desktop browser", { mobileLayoutFlag: "v1" }, "v1"],
        ["a phone's browser", { mobileLayoutFlag: "v1", ...phone }, "v1"],
        ["a phone's app", { mobileLayoutFlag: "v2", ...phone, nativeApp: true }, "v2"],
        ["a tablet's app", { mobileLayoutFlag: "v2", ...phone, width: 820, nativeApp: true }, "v1"],
    ];

    test("invariant 1: is what a build without the new UIs gives the same device and URL", () => {
        for (const [device, on, old] of devices) {
            for (const websitePage of [false, true]) {
                // the site override is the new UIs' own, so it counts for nothing
                for (const override of [undefined, "mobile", "desktop"] as const) {
                    const loaded = inputs({ ...on, websitePage, override });
                    expect(selectLayout(loaded), device).toBe(old);
                    expect(
                        selectLayout({ ...loaded, ...newUis, interfaceChoice: "classic" }),
                        device,
                    ).toBe(old);
                }
            }
        }
    });

    test("invariant 2: each interface offers the other, on every device", () => {
        for (const [device, on] of devices) {
            for (const websitePage of [false, true]) {
                const fresh = inputs({ ...on, ...newUis, websitePage });
                const classic = { ...fresh, interfaceChoice: "classic" as const };
                expect(
                    interfaceSwitchOffered({ layout: selectLayout(fresh), inputs: fresh }),
                    device,
                ).toBe("classic");
                expect(
                    interfaceSwitchOffered({ layout: selectLayout(classic), inputs: classic }),
                    device,
                ).toBe("new");
            }
        }
    });

    test("invariant 3: a build without the new UIs ignores the choice and offers neither", () => {
        for (const [device, on, old] of devices) {
            for (const interfaceChoice of ["classic", "new"] as const) {
                const loaded = inputs({ ...on, interfaceChoice });
                expect(selectLayout(loaded), device).toBe(old);
                expect(interfaceSwitchOffered({ layout: old, inputs: loaded }), device).toBe(
                    undefined,
                );
            }
        }
    });

    test("invariant 4: nothing stored, or anything but a choice, is the new interface", () => {
        for (const stored of [null, undefined, "", "v1", "Classic", "new"]) {
            expect(interfaceChoiceOf(stored), `${stored}`).toBe("new");
        }
        expect(interfaceChoiceOf("classic")).toBe("classic");
    });

    test("offers no other layout: not on resizing, and not the desktop or mobile site", () => {
        const loaded = inputs({ ...newUis, mobileLayoutFlag: "v2", interfaceChoice: "classic" });
        expect(layoutSwitchAt({ layout: "v1", inputs: loaded }, 600)).toBeUndefined();
        expect(siteSwitchOffered({ layout: "v1", inputs: loaded })).toBeUndefined();
    });
});

describe("the site settings offer to switch to", () => {
    const native = { nativeLayoutFlag: "v4", webLayoutFlag: "v3" };
    const phone = { ...native, width: 400, coarsePointer: true, canHover: false };
    const tablet = { ...phone, width: 820 };

    test("a tablet's browser on the native tree is offered the desktop site, a phone's isn't", () => {
        expect(siteSwitchOffered({ layout: "v4", inputs: inputs(tablet) })).toBe("desktop");
        expect(siteSwitchOffered({ layout: "v4", inputs: inputs(phone) })).toBeUndefined();
    });

    test("the desktop site is offered the mobile one, from a website page too", () => {
        const loaded = { layout: "v3" as const, inputs: inputs({ ...native, websitePage: true }) };
        expect(siteSwitchOffered(loaded)).toBe("mobile");
    });

    test("nothing is offered in the apps, or without the native tree", () => {
        const app = { layout: "v4" as const, inputs: inputs({ ...phone, nativeApp: true }) };
        expect(siteSwitchOffered(app)).toBeUndefined();
        const web = { layout: "v3" as const, inputs: inputs({ webLayoutFlag: "v3" }) };
        expect(siteSwitchOffered(web)).toBeUndefined();
        // invariant 2 (#10833): a switch is offered only when the tree it lands on offers the
        // switch back; the old desktop tree (v1, a build without the new web UI) has none
        const noWebUi = { ...tablet, webLayoutFlag: undefined };
        expect(siteSwitchOffered({ layout: "v4", inputs: inputs(noWebUi) })).toBeUndefined();
    });
});

describe("what a reload would switch to", () => {
    // a desktop browser loaded at `width` in a build with the new web UI and the old mobile UI
    function loaded(width: number, overrides: Partial<LayoutInputs> = {}) {
        const startInputs = inputs({
            mobileLayoutFlag: "v2",
            webLayoutFlag: "v3",
            width,
            ...overrides,
        });
        return { layout: selectLayout(startInputs), inputs: startInputs };
    }

    test("the web UI narrowed below 768px: the phone layout", () => {
        const web = loaded(1400);
        expect(web.layout).toBe("v3");
        expect(layoutSwitchAt(web, 767)).toBe("phone");
        expect(layoutSwitchAt(web, 600)).toBe("phone");
    });

    test("the web UI at 768px or more: nothing", () => {
        const web = loaded(1400);
        for (const width of [768, 820, 1000, 2000]) {
            expect(layoutSwitchAt(web, width), `${width}`).toBeUndefined();
        }
        // loaded below the shell's minimum width, which scrolls sideways
        expect(layoutSwitchAt(loaded(820), 1400)).toBeUndefined();
    });

    test("the old mobile UI widened to 768px or more: the desktop layout", () => {
        const mobile = loaded(600);
        expect(mobile.layout).toBe("v2");
        expect(layoutSwitchAt(mobile, 767)).toBeUndefined();
        expect(layoutSwitchAt(mobile, 768)).toBe("desktop");
        expect(layoutSwitchAt(mobile, 1400)).toBe("desktop");
    });

    test("the old desktop UI on a narrow window, where a build has no v2: the desktop layout", () => {
        const narrow = loaded(600, { mobileLayoutFlag: "v1" });
        expect(narrow.layout).toBe("v1");
        expect(layoutSwitchAt(narrow, 1400)).toBe("desktop");
        expect(layoutSwitchAt(narrow, 700)).toBeUndefined();
    });

    test("never between the old trees, in a build without the new ones", () => {
        const old = (width: number) => loaded(width, { webLayoutFlag: undefined });
        expect(old(1400).layout).toBe("v1");
        expect(layoutSwitchAt(old(1400), 600)).toBeUndefined();
        expect(layoutSwitchAt(old(600), 1400)).toBeUndefined();
    });

    test("never in the native apps", () => {
        const app = (width: number, flags: Partial<LayoutInputs> = {}) =>
            loaded(width, { nativeApp: true, ...flags });
        expect(layoutSwitchAt(app(600), 1400)).toBeUndefined();
        expect(layoutSwitchAt(app(1400), 600)).toBeUndefined();
        expect(layoutSwitchAt(app(600, { nativeLayoutFlag: "v4" }), 1400)).toBeUndefined();
    });

    test("never when a phone is turned: a phone in landscape isn't offered the desktop layout", () => {
        const phone = { coarsePointer: true, canHover: false };
        // a build with the new web UI and the old mobile UI: portrait gets v2, landscape would get v3
        const portrait = loaded(390, phone);
        expect(portrait.layout).toBe("v2");
        expect(selectLayout({ ...portrait.inputs, width: 844 })).toBe("v3");
        expect(layoutSwitchAt(portrait, 844)).toBeUndefined();
        // and back
        expect(layoutSwitchAt(loaded(844, phone), 390)).toBeUndefined();
        // a phone that says it can hover
        const hovers = { coarsePointer: true, canHover: true };
        expect(layoutSwitchAt(loaded(390, hovers), 844)).toBeUndefined();
        // with the native tree in the build too
        const native = { ...phone, nativeLayoutFlag: "v4" };
        expect(layoutSwitchAt(loaded(390, native), 844)).toBeUndefined();
        expect(
            layoutSwitchAt(loaded(390, { ...hovers, nativeLayoutFlag: "v4" }), 844),
        ).toBeUndefined();
    });

    test("never when a tablet is turned either", () => {
        const tablet = { nativeLayoutFlag: "v4", coarsePointer: true, canHover: false };
        expect(layoutSwitchAt(loaded(820, tablet), 1180)).toBeUndefined();
        expect(layoutSwitchAt(loaded(1180, tablet), 820)).toBeUndefined();
    });

    test("never on a desktop window in a build with the native tree: it stays on the desktop site", () => {
        const native = { nativeLayoutFlag: "v4" };
        expect(layoutSwitchAt(loaded(1400, native), 600)).toBeUndefined();
        expect(layoutSwitchAt(loaded(600, native), 1400)).toBeUndefined();
    });
});
