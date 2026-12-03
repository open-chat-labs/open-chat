import { i18nKey, OPENCHAT_BOT_USER_ID, reminderTime, type OpenChat } from "@client";
import {
    reminderAt,
    reminderConfirmationRoute,
    reminderSetText,
    reminderSubject,
    setMessageReminder,
    type ReminderTimeFormat,
} from "./reminderSet";

const format: ReminderTimeFormat = {
    time: (d) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`,
    date: (d) => `${d.getDate()}/${d.getMonth() + 1}`,
};

// local times, so the day boundaries are the device's
const at = (day: number, hours: number, minutes = 0) =>
    new Date(2026, 10, day, hours, minutes).getTime();

describe("reminderSetText", () => {
    const now = at(19, 14, 12);

    test("later today says today and the time", () => {
        expect(reminderSetText(at(19, 14, 32), now, format)).toEqual(
            i18nKey("reminders.setToday", { time: "14:32" }),
        );
    });

    test("just before midnight is still today", () => {
        expect(reminderSetText(at(19, 23, 59), now, format)).toEqual(
            i18nKey("reminders.setToday", { time: "23:59" }),
        );
    });

    test("the next calendar day says tomorrow, even less than a day away", () => {
        expect(reminderSetText(at(20, 9), now, format)).toEqual(
            i18nKey("reminders.setTomorrow", { time: "9:00" }),
        );
        expect(reminderSetText(at(20, 0, 5), at(19, 23, 50), format)).toEqual(
            i18nKey("reminders.setTomorrow", { time: "0:05" }),
        );
    });

    test("after tomorrow says the date and the time", () => {
        expect(reminderSetText(at(23, 9), now, format)).toEqual(
            i18nKey("reminders.setOn", { date: "23/11", time: "9:00" }),
        );
    });

    test("across a month's end", () => {
        expect(reminderSetText(new Date(2026, 11, 1, 9).getTime(), at(30, 20), format)).toEqual(
            i18nKey("reminders.setTomorrow", { time: "9:00" }),
        );
    });

    test("a time on an earlier day than now (set across midnight) says today, not a date", () => {
        expect(reminderSetText(at(19, 23, 59), at(20, 0, 1), format)).toEqual(
            i18nKey("reminders.setToday", { time: "23:59" }),
        );
    });
});

describe("reminderConfirmationRoute", () => {
    const dm = `/chats/user/${OPENCHAT_BOT_USER_ID}`;

    test("opens the bot's DM at its latest message, not its first unread", () => {
        expect(reminderConfirmationRoute({ latestMessage: { event: { messageIndex: 41 } } })).toBe(
            `${dm}/41`,
        );
    });

    test("opens the DM as a chat while it has no message, or isn't in the chat list yet", () => {
        expect(reminderConfirmationRoute({})).toBe(dm);
        expect(reminderConfirmationRoute(undefined)).toBe(dm);
    });
});

describe("reminderAt", () => {
    const now = new Date(2026, 10, 19, 14, 12).getTime();

    test("a preset goes off at its time from now", () => {
        expect(reminderAt("oneHour", "", now)).toBe(reminderTime("oneHour", now));
        expect(reminderAt("tomorrow", "2026-11-30T10:00", now)).toBe(reminderTime("tomorrow", now));
    });

    test("a custom time is the field's, in local time, and none until it's given", () => {
        // a zone that isn't UTC, so reading the field as UTC would fail here as well as on CI
        const zone = process.env.TZ;
        process.env.TZ = "America/New_York";
        try {
            expect(reminderAt("custom", "2026-11-24T09:30", now)).toBe(
                Date.UTC(2026, 10, 24, 14, 30),
            );
        } finally {
            if (zone === undefined) delete process.env.TZ;
            else process.env.TZ = zone;
        }
        expect(reminderAt("custom", "", now)).toBeUndefined();
        expect(reminderAt("custom", "not a time", now)).toBeUndefined();
    });
});

/** Invariant: a reminder is set for exactly the message and the time picked (#10836). */
describe("setMessageReminder", () => {
    function client(set = true) {
        const setMessageReminder = vi.fn(async () => set);
        return {
            client: { setMessageReminder } as Pick<OpenChat, "setMessageReminder">,
            setMessageReminder,
        };
    }

    const group = { kind: "group_chat", groupId: "g" } as const;
    const at = new Date(2026, 10, 24, 9, 30).getTime();

    test("a reminder is set for exactly the message and time picked: its chat, thread, event index and time", async () => {
        const c = client();
        await setMessageReminder(
            c.client,
            { chatId: group, threadRootMessageIndex: 7, eventIndex: 42 },
            at,
            "  call back  ",
        );
        expect(c.setMessageReminder).toHaveBeenCalledWith(group, 42, at, "call back", 7);
    });

    test("a message in the chat itself has no thread, and a blank note is none", async () => {
        const c = client();
        await setMessageReminder(c.client, { chatId: group, eventIndex: 3 }, at, "   ");
        expect(c.setMessageReminder).toHaveBeenCalledWith(group, 3, at, undefined, undefined);
    });

    test("the message is its event index, not its message index", () => {
        const evt = { index: 42, event: { messageIndex: 9 } };
        expect(reminderSubject({ chatId: group, threadRootMessageIndex: 7 }, evt)).toEqual({
            chatId: group,
            threadRootMessageIndex: 7,
            eventIndex: 42,
        });
    });

    test("says whether it was set", async () => {
        expect(
            await setMessageReminder(
                client(false).client,
                { chatId: group, eventIndex: 3 },
                at,
                "",
            ),
        ).toBe(false);
    });
});
