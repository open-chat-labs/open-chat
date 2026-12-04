import { expect, test } from "vitest";
import { OFFERED_MUTE_SPANS } from "./muteChat";

// #10822 invariant 2: no mute choice names a length the client doesn't keep. The client's mute
// keeps no length (toggleMuteNotifications), so only "until I turn it back on" is offered
test("no mute choice names a length the client doesn't keep", () => {
    expect(OFFERED_MUTE_SPANS.filter((span) => span !== "always")).toEqual([]);
});
