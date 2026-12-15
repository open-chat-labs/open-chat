import type { Metrics } from "@client";
import { statsProps } from "./stats";

test("the user's stats", () => {
    const metrics = { textMessages: 10, reactions: 3, reportedMessages: 1 } as Metrics;
    const stats = statsProps(metrics, {
        minutesOnlineThisMonth: 30,
        minutesOnlineLastMonth: 20,
    });
    expect(stats.onlineMinutes).toBe(30);
    expect(stats.onlineMinutesPrev).toBe(20);
    expect(stats.messageMix[0]).toEqual({ label: "ui.statsDonut.types.text", count: 10 });
    expect(stats.engagement[0]).toEqual({ label: "stats.reactions", count: 3 });
    expect(stats.reported).toBe(1);
});
