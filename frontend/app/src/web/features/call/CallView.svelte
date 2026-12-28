<!-- The call going on, as CallPanel over the session's media (logic/video/callMedia): in the middle
     column under the chat's header, or over the whole window in full screen (CallHost), as the
     design's §7. The user's own microphone, camera and screen share go through the active call
     (stores/video), and the chevrons on Mute and Camera pick the microphone, speaker and camera,
     used again at the next call's start (callMedia) (TODO(design): the web design has no device choice; the native output menu's pattern).
     With speaker view switched on, whoever is talking is large (logic/video/speakerView).
     Minimise goes back to the chat's messages, the call still up; Leave hangs up. In a broadcast a
     viewer without presence asks to speak (callSend), and the host lets them or not from cards,
     and sends a speaker back to the audience from their tile (canDemote) (TODO(design): the
     minimal controls). -->
<script lang="ts">
    import { AVATAR_GRADIENTS } from "@openchat/ui/src/lib/components/Avatar.svelte";
    import { allUsersStore, type OpenChat } from "@client";
    import CallPanel from "@openchat/ui/src/features/components/CallPanel.svelte";
    import { callPeople, callSend } from "@src/logic/video/callPeople";
    import type { CallSession } from "@src/logic/video/callSession.svelte";
    import { videoSpeakerView } from "@src/stores/settings";
    import { activeVideoCall, camera, microphone, sharing } from "@src/stores/video";
    import { getContext } from "svelte";
    import { callFace } from "@src/logic/video/callPeople";
    import { largePerson } from "@src/logic/video/speakerView";
    import {
        answerSpeakRequest,
        demoteSpeaker,
        speakRequestCards,
    } from "@src/logic/video/speakRequests";

    let {
        session,
        title,
        started,
    }: { session: CallSession; title: string; started: number | undefined } = $props();

    const client = getContext<OpenChat>("client");

    const face = $derived(callFace(client, $allUsersStore, AVATAR_GRADIENTS));
    const view = $derived(
        callPeople(
            session.media.participants,
            session.media.activeSpeaker,
            face,
            session.media.streamOf,
            $activeVideoCall?.callType,
        ),
    );
    const voice = $derived($activeVideoCall?.callType === "audio");
    const large = $derived(
        largePerson(
            session.media.participants,
            $activeVideoCall?.callType,
            $videoSpeakerView,
            session.media.floor,
        ),
    );

    // a broadcast's viewer can't send until the host lets them (callSend)
    const send = $derived(
        callSend($activeVideoCall, session.media.participants.local, session.askedToSpeak),
    );
    const requests = $derived($activeVideoCall?.accessRequests ?? []);
    const requestCards = $derived(speakRequestCards(requests, $allUsersStore, face));
</script>

<CallPanel
    {title}
    people={view.people}
    self={view.self}
    {large}
    media={voice ? "voice" : "video"}
    full={$activeVideoCall?.view === "fullscreen"}
    muted={!$microphone}
    camera={$camera}
    sharing={$sharing}
    screenStream={view.self?.screenStream ?? null}
    start={started}
    onToggleMute={() => activeVideoCall.toggleMicrophone()}
    onToggleCamera={voice
        ? undefined
        : (on) => {
              activeVideoCall.setCamera(on);
          }}
    onToggleShare={voice ? undefined : (on) => activeVideoCall.setSharing(on)}
    onToggleFull={(full) => activeVideoCall.setView(full ? "fullscreen" : "default")}
    onMinimise={() => activeVideoCall.setView("minimised")}
    onLeave={() => session.hangup()}
    devices={session.media.devices}
    onSelectDevice={(kind, id) => void session.media.selectDevice(kind, id)}
    speak={send === "send" ? undefined : send}
    onAskToSpeak={() => session.askToSpeak()}
    requests={requestCards}
    onApprove={(id) => answerSpeakRequest(requests, id, true)}
    onReject={(id) => answerSpeakRequest(requests, id, false)}
    onDemote={(id) => demoteSpeaker(session.media.participants, id)} />
