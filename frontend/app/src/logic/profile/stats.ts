import type { Metrics, MinutesOnline } from "@client";

/**
 * The user's stats, as the web's profile and the You tab show them. The message types' labels are
 * the library's i18n keys, the engagement labels the app's.
 */
export function statsProps(metrics: Metrics, minutes: MinutesOnline) {
    return {
        onlineMinutes: minutes.minutesOnlineThisMonth,
        onlineMinutesPrev: minutes.minutesOnlineLastMonth,
        messageMix: [
            { label: "ui.statsDonut.types.text", count: metrics.textMessages },
            { label: "ui.statsDonut.types.image", count: metrics.imageMessages },
            { label: "ui.statsDonut.types.video", count: metrics.videoMessages },
            { label: "ui.statsDonut.types.audio", count: metrics.audioMessages },
            { label: "ui.statsDonut.types.file", count: metrics.fileMessages },
            { label: "ui.statsDonut.types.gif", count: metrics.giphyMessages },
            { label: "ui.statsDonut.types.poll", count: metrics.polls },
            { label: "ui.statsDonut.types.crypto", count: metrics.cryptoMessages },
        ],
        engagement: [
            { label: "stats.reactions", count: metrics.reactions },
            { label: "stats.replies", count: metrics.replies },
            { label: "stats.pollVotes", count: metrics.pollVotes },
            { label: "stats.deletedMessages", count: metrics.deletedMessages },
        ],
        reported: metrics.reportedMessages,
    };
}
