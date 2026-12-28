import { DOMPurifyDefault } from "@src/utils/domPurify";
import { describe, expect, test, vi } from "vitest";
import {
    escapeHtml,
    escapeMarkdown,
    extractMentionedUserGroupIds,
    extractMentionedUserIds,
    renderMarkdown,
    replaceUserGroupIds,
    replaceUserIds,
    sameMentionedUserGroups,
    sameMentionedUsers,
    type MentionedUser,
    type MentionedUserGroup,
    type RenderMarkdownInput,
} from "./markdownRender";

const noop = () => {};

const users: MentionedUser[] = [
    { id: "abc-1", userId: "abc-1", username: "alice" },
    { id: "def-2", userId: "def-2", username: `bob "the" <builder> & 'co'` },
];
const groups: MentionedUserGroup[] = [
    { id: 7, groupId: 7, name: "admins" },
    { id: 8, groupId: 8, name: `mods <b>"x"</b> & 'y'` },
];

function input(text: string, extra: Partial<RenderMarkdownInput> = {}): RenderMarkdownInput {
    return {
        text,
        inline: true,
        oneLine: false,
        suppressLinks: false,
        users,
        userGroups: groups,
        tokens: [],
        ...extra,
    };
}

describe("escapeMarkdown", () => {
    function shown(text: string): string {
        const div = document.createElement("div");
        div.innerHTML = renderMarkdown(input(text, { oneLine: true, suppressLinks: true }), noop);
        return div.textContent ?? "";
    }

    test("shows a name as it is, with nothing in it read as markdown, a mention or HTML", () => {
        for (const name of [
            "*bold* _it_ ~~gone~~ `code`",
            "[link](https://x.com) # not a heading",
            "<b>hi</b> & 'co' \\ back",
            "||spoiler|| @everyone @UserGroup(7) @UserId(abc-1) !emoji(abc) $ICP",
        ]) {
            expect(shown(escapeMarkdown(name))).toBe(name);
        }
    });

    test("leaves the text after it to markdown", () => {
        const div = document.createElement("div");
        div.innerHTML = renderMarkdown(input(`${escapeMarkdown("*ann*")}: **hi**`), noop);
        expect(div.querySelector("strong")?.textContent).toBe("hi");
        expect(div.textContent).toBe("*ann*: hi");
    });

    test("leaves letters, digits, spaces and other scripts alone", () => {
        expect(escapeMarkdown("Ann Lee 2 Ñandú 东京")).toBe("Ann Lee 2 Ñandú 东京");
    });
});

describe("escapeHtml", () => {
    test("escapes & < > \" '", () => {
        expect(escapeHtml(`a & b < c > d "e" 'f'`)).toBe(
            `a &amp; b &lt; c &gt; d &quot;e&quot; &#39;f&#39;`,
        );
    });

    test("matches the DOM serialiser for & < > in text position", () => {
        const div = document.createElement("div");
        for (const s of ["a & b", "<x>", "a<b>c&d", "plain_name-1"]) {
            div.textContent = s;
            expect(escapeHtml(s)).toBe(div.innerHTML);
        }
    });

    test("leaves plain text untouched", () => {
        expect(escapeHtml("alice_bob-1")).toBe("alice_bob-1");
    });

    test("escapes every occurrence", () => {
        expect(escapeHtml("<<>>&&")).toBe("&lt;&lt;&gt;&gt;&amp;&amp;");
    });

    test("is idempotent on already escaped text only via double escaping", () => {
        expect(escapeHtml("&amp;")).toBe("&amp;amp;");
    });
});

describe("mention extraction", () => {
    test("no mentions -> empty", () => {
        expect(extractMentionedUserIds("hello @everyone")).toEqual([]);
        expect(extractMentionedUserGroupIds("hello @UserId(abc)")).toEqual([]);
    });

    test("unique ids in order of first appearance", () => {
        expect(extractMentionedUserIds("@UserId(b-1) hi @UserId(a-2) @UserId(b-1)")).toEqual([
            "b-1",
            "a-2",
        ]);
        expect(extractMentionedUserGroupIds("@UserGroup(9) @UserGroup(3) @UserGroup(9)")).toEqual([
            9, 3,
        ]);
    });

    test("does not leave the shared global regex in a stale state", () => {
        // the regexes are /g; matchAll must not depend on lastIndex
        expect(extractMentionedUserIds("@UserId(x)")).toEqual(["x"]);
        expect(extractMentionedUserIds("@UserId(x)")).toEqual(["x"]);
    });
});

describe("same* comparators", () => {
    test("equal by value", () => {
        expect(
            sameMentionedUsers(
                users,
                users.map((u) => ({ ...u })),
            ),
        ).toBe(true);
        expect(
            sameMentionedUserGroups(
                groups,
                groups.map((g) => ({ ...g })),
            ),
        ).toBe(true);
    });
    test("differ on name, length or order", () => {
        expect(sameMentionedUsers(users, [users[0], { ...users[1], username: "z" }])).toBe(false);
        expect(sameMentionedUsers(users, [users[0]])).toBe(false);
        expect(sameMentionedUsers(users, [users[1], users[0]])).toBe(false);
        expect(sameMentionedUserGroups(groups, [groups[0], { ...groups[1], name: "z" }])).toBe(
            false,
        );
    });
});

describe("replaceUserIds / replaceUserGroupIds", () => {
    test("unknown user mention is left as-is", () => {
        expect(replaceUserIds("hi @UserId(zzz)", users, false)).toBe("hi @UserId(zzz)");
    });

    test("known user becomes profile-link with escaped text", () => {
        expect(replaceUserIds("hi @UserId(abc-1)", users, true)).toBe(
            `hi <profile-link text="alice" user-id="abc-1" suppress-links="true"></profile-link>`,
        );
    });

    test("unknown user group becomes @unknown_user_group", () => {
        const warn = vi.spyOn(console, "warn").mockImplementation(noop);
        expect(replaceUserGroupIds("@UserGroup(99)", groups)).toBe("**@unknown_user_group**");
        warn.mockRestore();
    });

    test("known user group becomes bold link", () => {
        expect(replaceUserGroupIds("@UserGroup(7)", groups)).toBe("**[@admins](?usergroup=7)**");
    });
});

describe("renderMarkdown (full parse + sanitise pipeline)", () => {
    test("plain markdown, inline", () => {
        expect(renderMarkdown(input("**bold** _it_"), noop)).toBe(
            "<strong>bold</strong> <em>it</em>",
        );
    });

    test("block mode wraps in <p>", () => {
        expect(renderMarkdown(input("hello", { inline: false }), noop)).toBe("<p>hello</p>\n");
    });

    test("oneLine collapses <br>", () => {
        expect(renderMarkdown(input("a\nb", { oneLine: true }), noop)).toBe("a\nb");
        expect(renderMarkdown(input("a\nb"), noop)).toBe("a<br>b");
    });

    test("raw html in the source is neutralised", () => {
        const out = renderMarkdown(input(`<img src=x onerror=alert(1)> @UserId(abc-1)`), noop);
        const div = document.createElement("div");
        div.innerHTML = out;
        // shown as the text it is (the old UI's way), never an element
        expect(div.querySelector("img, [onerror]")).toBeNull();
        expect(div.textContent).toContain("<img src=x onerror=alert(1)>");
        expect(out).toContain(`<profile-link`);
    });

    // Pins the exact sanitised HTML for a mention-bearing message so that any
    // change to the pre-sanitise string builder (e.g. the escaper) is visible.
    test("snapshot: mention-bearing message (plain names)", () => {
        const out = renderMarkdown(
            input("hey @UserId(abc-1) see @UserGroup(7) @everyone", {
                users: [users[0]],
                userGroups: [groups[0]],
            }),
            noop,
        );
        expect(out).toMatchInlineSnapshot(
            `"hey <profile-link text="alice" user-id="abc-1" suppress-links="false"></profile-link> see <strong><a href="?usergroup=7">@admins</a></strong> <strong><a href="?everyone">@everyone</a></strong>"`,
        );
    });

    // Names containing quotes: with the div-based escaper the unescaped `"`
    // terminated the text attribute early and the parser dropped the
    // remainder (text="bob"). With quotes escaped the whole name survives as
    // the attribute value. Real usernames cannot contain these characters so
    // this only affects pathological input. Angle brackets are legal inside an
    // attribute value so the serialiser emits them literally.
    test("snapshot: mention-bearing message (names with quotes/angles/ampersands)", () => {
        const out = renderMarkdown(input("hey @UserId(def-2) see @UserGroup(8)"), noop);
        expect(out).toMatchInlineSnapshot(
            `"hey <profile-link text="bob &quot;the&quot; <builder> &amp; 'co'" user-id="def-2" suppress-links="false"></profile-link> see <strong><a href="?usergroup=8">@mods &lt;b&gt;"x"&lt;/b&gt; &amp; 'y'</a></strong>"`,
        );
    });

    test("snapshot: spoilers and custom emoji", () => {
        expect(renderMarkdown(input("||secret|| !emoji(abc)"), noop)).toMatchInlineSnapshot(
            `"<spoiler-span>secret</spoiler-span> <custom-emoji data-id="abc"></custom-emoji>"`,
        );
    });

    test("a mention is rendered for the users given, each time", () => {
        const a = renderMarkdown(input("@UserId(abc-1)"), noop);
        const b = renderMarkdown(input("@UserId(abc-1)", { users: [] }), noop);
        expect(a).toContain("profile-link");
        expect(b).toBe("@UserId(abc-1)");
    });
});

describe("renderMarkdown, text rendered before", () => {
    // no mentions or cashtags, so nothing but the text and the flags decides the html
    function plain(text: string, extra: Partial<RenderMarkdownInput> = {}): RenderMarkdownInput {
        return input(text, { users: [], userGroups: [], ...extra });
    }

    function countSanitising(): { count: () => number; restore: () => void } {
        const spy = vi.spyOn(DOMPurifyDefault, "sanitize");
        return { count: () => spy.mock.calls.length, restore: () => spy.mockRestore() };
    }

    test("is parsed and sanitised once, and gives the same html", () => {
        const sanitising = countSanitising();

        const first = renderMarkdown(plain("once **only**"), noop);
        const second = renderMarkdown(plain("once **only**"), noop);

        expect(sanitising.count()).toBe(1);
        expect(second).toBe(first);
        expect(second).toBe("once <strong>only</strong>");
        sanitising.restore();
    });

    test("is rendered again for each way of rendering it", () => {
        expect(renderMarkdown(plain("each\nway"), noop)).toBe("each<br>way");
        expect(renderMarkdown(plain("each\nway", { oneLine: true }), noop)).toBe("each\nway");
        expect(renderMarkdown(plain("each\nway", { inline: false }), noop)).toBe(
            "<p>each<br>way</p>\n",
        );
    });

    // a name can change between two renders, so html with a name in it is never kept
    test("is rendered again when it mentions someone, with their name as it is now", () => {
        const sanitising = countSanitising();
        const mention = (username: string) =>
            plain("hi @UserId(abc-1)", { users: [{ id: "abc-1", userId: "abc-1", username }] });

        expect(renderMarkdown(mention("alice"), noop)).toContain(`text="alice"`);
        expect(renderMarkdown(mention("alicia"), noop)).toContain(`text="alicia"`);
        expect(renderMarkdown(mention("alicia"), noop)).toContain(`text="alicia"`);

        expect(sanitising.count()).toBe(3);
        sanitising.restore();
    });

    // The one order in which html kept from before could be stale: text is kept as it was rendered
    // with nobody to fill in, and must not be given again once there is somebody
    test("that mentions someone the app hadn't got is rendered with them once they've come", () => {
        const text = "hi @UserId(late-1)";

        expect(renderMarkdown(plain(text), noop)).toBe(text);
        expect(renderMarkdown(plain(text), noop)).toBe(text);
        const html = renderMarkdown(
            plain(text, { users: [{ id: "late-1", userId: "late-1", username: "late" }] }),
            noop,
        );

        expect(html).toContain("profile-link");
        expect(html).toContain(`text="late"`);
    });

    test("is rendered again after a render that failed", () => {
        const logError = vi.fn();
        const spy = vi.spyOn(DOMPurifyDefault, "sanitize").mockImplementationOnce(() => {
            throw new Error("refusing to sanitize");
        });

        expect(renderMarkdown(plain("fails _once_"), logError)).toBe("unsafe");
        expect(renderMarkdown(plain("fails _once_"), logError)).toBe("fails <em>once</em>");

        expect(logError).toHaveBeenCalledTimes(1);
        spy.mockRestore();
    });

    test("is forgotten, least recently used first, once more than a million characters are kept", () => {
        const long = (n: number) => `${n} `.padEnd(50_000, "x");
        const sanitising = countSanitising();
        renderMarkdown(plain(long(0)), noop);
        renderMarkdown(plain(long(1)), noop);
        // ten more, each about 100,000 characters of text and html, with the first used in between
        for (let n = 2; n < 12; n++) {
            renderMarkdown(plain(long(n)), noop);
            renderMarkdown(plain(long(0)), noop);
        }
        // Twelve texts, each rendered once. Forgotten oldest first, whenever it was last used,
        // the first would have been forgotten in the loop and rendered a second time by it.
        expect(sanitising.count()).toBe(12);

        renderMarkdown(plain(long(0)), noop);
        expect(sanitising.count()).toBe(12);
        renderMarkdown(plain(long(1)), noop);
        expect(sanitising.count()).toBe(13);
        sanitising.restore();
    });
});

describe("links", () => {
    // The native app's origin is never oc.app, so an absolute oc.app link would leave the app for
    // the browser: it has to render as a path the app's router can follow, whichever tree renders it.
    test("a link to OpenChat itself renders as an in-app path; others stay absolute", () => {
        const div = document.createElement("div");
        div.innerHTML = renderMarkdown(
            input("https://oc.app/community/abc/channel/1 and https://example.com/x"),
            noop,
        );
        const hrefs = [...div.querySelectorAll("a")].map((a) => a.getAttribute("href"));
        expect(hrefs).toEqual(["/community/abc/channel/1", "https://example.com/x"]);
    });
});
