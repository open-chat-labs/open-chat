<!-- The user's profile and settings (?profile), ProfileDialog over the page (8c, #10129): the
     profile (name, username and bio, saved as the old UI's forms save them, app/src/logic/profile),
     stats, CHIT, chats & calls, communities, sign-in methods, appearance, storage, bots, linking a
     device, deleting the account, inviting, About and log out; Diamond opens ?diamond. What the
     dialog has that the app doesn't is in #10824, #10987 and #11005. -->
<script lang="ts">
    import {
        achievementList,
        achievements,
        achievementsStore,
        allUsersStore,
        anonUserStore,
        AuthProvider,
        askForNotificationPermission,
        buildUserBackgroundUrl,
        chitStateStore,
        currentStreak,
        currentUserIdStore,
        currentUserProfileStore,
        fontScaleStore,
        generateRecoveryPhrase,
        hideMessagesFromDirectBlocked,
        minutesOnlineStore,
        ModerationFlags,
        moderationFlagsEnabledStore,
        notificationStatus,
        offensiveEnabledStore,
        adultEnabledStore,
        underReviewEnabledStore,
        OpenChat,
        passkeyPromptDismissed,
        setSoftDisabled,
        suspendedUserStore,
        userMetricsStore,
        type ModerationFlag,
        PremiumItem,
        premiumItemsStore,
        selectedAuthProviderStore,
        signInLastUsed,
        toDayString,
        type LinkedAuthenticationPrincipal,
        type ResourceKey,
        referralLink,
        sortedCommunitiesStore,
        storageStore,
        type BotClientConfigData,
        type ExternalAchievement,
    } from "@client";
    import ProfileDialog, {
        type ChatSettings,
        type ChitSettingsPatch,
        type ProfileSection,
        type SigninMethod,
    } from "@openchat/ui/src/features/components/ProfileDialog.svelte";
    import {
        fontScaleFor,
        fontSizeOf,
        isFontSize,
        themePrefOf,
    } from "@src/logic/profile/appearance";
    import { ProfileForm } from "@src/logic/profile/profileForm.svelte";
    import {
        switchInterface,
        switchSite,
        useInterfaceSwitch,
        useSiteSwitch,
    } from "@src/logic/layout/siteSwitch";
    import {
        chitPopup,
        convertEmoticons,
        dclickReply,
        disableChit,
        enterSend,
        hideChitIcon,
        lowBandwidth,
        videoCameraOn,
        videoMicOn,
        videoSpeakerView,
    } from "@src/stores/settings";
    import { now500 } from "@src/stores/time";
    import { Ringtone, selectedRingtone } from "@src/stores/video";
    import { blobUrlPattern } from "@src/utils/openchatClient";
    import { themeType } from "@theme/themes";
    import { getContext, onDestroy, onMount, untrack } from "svelte";
    import { SvelteMap } from "svelte/reactivity";
    import { _, locale } from "svelte-i18n";
    import { accentOf, accentStore } from "@theme/accent";
    import type { DialogProps, LinkedDialog } from "../app/dialogs";
    import { canGoBack, goBack, openFromDialog } from "../app/linkedDialogs.svelte";
    import { calendarDay } from "@src/logic/chit/claimDays";
    import {
        changedChatSettings,
        chatSettingsProps,
        profileProps,
        ringtoneKeyOf,
        type AppChatSettings,
        botConfigProps,
        communitiesProps,
        linkCodeProps,
        signinMethodsProps,
        storageProps,
    } from "./profile.adapter";
    import { saveCommunityName } from "@src/logic/profile/communityName";
    import { profileAvatarUrl } from "@src/logic/profile/profileAvatar";
    import { notificationSwitch, setNotifications } from "@src/logic/profile/notifications";
    import { ownAccountAccess } from "@src/logic/profile/ownAccountAccess";
    import { achievementsCount } from "@src/logic/chit/achievements";
    import { loadExternalAchievements, type Loaded } from "@src/logic/chit/externalAchievements";
    import { REFERRAL_REWARDS } from "@src/logic/chit/referralRewards";
    // what the dialog's sign-in steps reject with to cancel quietly
    import { CANCELLED } from "@openchat/ui/src/lib/behaviours/optimistic.svelte";
    import { deleteAccount } from "@src/logic/auth/deleteAccount";
    import { clearCacheAndRestart } from "@src/utils/clearCache";
    import SignInAgainDialog from "../auth/SignInAgainDialog.svelte";
    import { SignInAgain, type SignedIn } from "../auth/signInAgain.svelte";
    import ConfirmDialog from "../conversation/ConfirmDialog.svelte";
    import {
        IdentityLinking,
        linkedAs,
        linkingPrincipal,
        newPasskeyForLinking,
        sessionProvider,
        signInWithAuthClient,
        type LinkingIdentity,
        type LinkOutcome,
    } from "@src/logic/auth/identityLinking.svelte";
    import {
        forgetRecoveryEmail,
        hasOneSignInMethod,
        RecoveryEmailLinking,
        type RecoveryEmailStage,
        recoveryEmailToConfirm,
    } from "@src/logic/auth/recoveryEmail.svelte";
    import { linkingRecoveryPhrase, recoveryPhraseAction } from "@src/logic/auth/recoveryPhrase";
    import { unlinkOnceSignedInAgain } from "@src/logic/auth/unlinkSignInMethod";
    import { shareLink } from "@src/utils/share";
    import { METRICS_URL, WEB_ABOUT_PAGES } from "@src/logic/profile/aboutPages";
    import { statsProps } from "@src/logic/profile/stats";
    import { websiteVersion } from "@src/utils/openchatClient";
    import {
        i18nKey,
        interpolateNewUi,
        languageMenu,
        menuLocale,
    } from "@src/i18n/i18n";
    import { toastStore } from "@src/stores/toast";
    import { readImageFile, type CropArea } from "@src/utils/imageCrop";
    import {
        PROFILE_IMAGE_FAILURES,
        PROFILE_IMAGE_SIZES,
        ProfileImages,
        type ProfileImage,
    } from "@src/logic/profile/profileImages.svelte";
    import ImageCropDialog from "./ImageCropDialog.svelte";
    import InviteQrCode from "./InviteQrCode.svelte";
    import PremiumItemDialog from "./PremiumItemDialog.svelte";

    let { dialog, onClose, dialogs }: DialogProps<Extract<LinkedDialog, { kind: "profile" }>> =
        $props();

    const client = getContext<OpenChat>("client");
    const translate = (key: ResourceKey) => interpolateNewUi($_, key);

    // "Switch to mobile site", in a build with the native tree
    const mobileSite = useSiteSwitch() === "mobile";
    const classicInterface = useInterfaceSwitch() === "classic";

    // Tokens sent to a user id are lost, so warn before copying it: the copy waiting on that answer
    let copyUserId: (() => void) | undefined = $state(undefined);

    // the sections built so far (ProfileDialog shows only these)
    const SECTIONS: ProfileSection[] = [
        "profile",
        "stats",
        "chit",
        "diamond",
        "chats",
        "communities",
        "appearance",
        "signin",
        "storage",
        "bots",
        "device",
        "delete",
        "invite",
        "about",
    ];

    const userId = $derived($currentUserIdStore);
    const user = $derived($allUsersStore.get(userId) ?? client.nullUser("unknown"));
    const profile = $derived($currentUserProfileStore);

    // a suspended user can't change the profile, but can still link a way to sign in and delete
    // the account, as logic/profile/ownAccountAccess decides
    const access = $derived(ownAccountAccess($anonUserStore, $suspendedUserStore));
    const readOnly = $derived(!access.editProfile);
    // username, display name and bio (app/src/logic/profile), saved as the client keeps them
    const form = new ProfileForm(
        client,
        () => $currentUserProfileStore,
        () => readOnly,
    );
    onDestroy(() => form.destroy());
    // as it may have changed on another device since sign-in
    onMount(() => client.refreshCurrentUserProfile());

    // the avatar and profile background being changed, previewed while they upload
    const images = new ProfileImages(client);

    const header = $derived(
        profileProps(
            userId,
            user,
            profile,
            // the user's own CHIT, kept up to date as they claim, unlike their summary
            {
                streak: currentStreak($chitStateStore, $now500),
                balance: $chitStateStore.chitBalance,
            },
            {
                avatarUrl:
                    images.preview.avatar ??
                    profileAvatarUrl(blobUrlPattern, userId, profile.avatarId),
                coverUrl:
                    images.preview.cover ??
                    buildUserBackgroundUrl(blobUrlPattern, userId, profile.backgroundId),
            },
        ),
    );

    // why a username typed can't be one, as it's typed: isUsernameValid's rules (logic/profile)
    function handleProblem(handle: string): string | undefined {
        const problem = form.username.problem(handle);
        return problem && translate(problem);
    }

    // why the one being typed can't be used, once the backend has said (UsernameCheck)
    const handleError = $derived(form.username.reason && translate(form.username.reason));

    // whether a username is free; a check that couldn't be made is a failure to save, and a name
    // the backend says can't be one says so, not "taken"
    async function checkHandle(handle: string): Promise<boolean> {
        if (await form.username.checkNow(handle)) return true;
        switch (form.username.status) {
            case "taken":
                return false;
            case "check_failed":
                throw new Error("username check failed");
            default:
                throw failure(i18nKey("register.usernameInvalid"));
        }
    }

    // the dialog saves one field at a time; the username it was given was checked (checkHandle)
    async function save(fields: { name: string; handle: string; about: string }) {
        // a username checked for an edit given up isn't saved with another field
        if (form.username.value !== fields.handle) await form.username.checkNow(fields.handle);
        form.displayName = fields.name;
        form.bio = fields.about;
        const outcome = await form.save();
        if (outcome.kind === "saved") return;
        if (outcome.kind === "failed") throw failure(outcome.reason);
        // turned down by the backend (its reason under the field), or not sent (the username's)
        const { username, displayName, bio } = form.errors;
        const reason =
            outcome.kind === "rejected" ? (username ?? displayName ?? bio) : form.usernameError;
        throw reason === undefined
            ? new Error(`profile not saved: ${outcome.kind}`)
            : failure(i18nKey(reason));
    }

    const stats = $derived(statsProps($userMetricsStore, $minutesOnlineStore));
    // the engagement labels are the app's own strings, translated here
    const engagement = $derived(stats.engagement.map((e) => ({ ...e, label: $_(e.label) })));

    const storedChatSettings: AppChatSettings = $derived({
        enterSend: $enterSend,
        convertEmoticons: $convertEmoticons,
        doubleClickReply: $dclickReply,
        notificationsGranted: $notificationStatus === "granted",
        lowBandwidth: $lowBandwidth,
        hideBlocked: $hideMessagesFromDirectBlocked,
        cameraOn: $videoCameraOn,
        micOn: $videoMicOn,
        speakerView: $videoSpeakerView,
        offensive: $offensiveEnabledStore,
        adult: $adultEnabledStore,
        underReview: $underReviewEnabledStore,
        ringtone: $selectedRingtone,
    });
    const chatSettings = $derived(chatSettingsProps(storedChatSettings));
    // this browser's notifications: a switch, blocked by the browser (only its settings can allow
    // them again), or none here at all (logic/profile/notifications)
    const notifications = $derived(notificationSwitch($notificationStatus));
    const chatAvailability = $derived(
        notifications.kind === "unsupported"
            ? { notifications: "hidden" as const }
            : notifications.kind === "blocked"
              ? { notifications: "disabled" as const }
              : {},
    );
    // the settings the library has no translation of, in the app's locale
    const chatText = $derived({
        emoticons: { title: $_("emoticonsToEmoji"), hint: $_("emoticonsToEmojiHint") },
        ...(notifications.kind === "blocked" && {
            notifications: {
                title: $_("native.you.notifications.title"),
                hint: $_("native.you.notifications.blocked"),
            },
        }),
    });

    function toggleModerationFlag(flag: ModerationFlag): Promise<unknown> {
        return client.setModerationFlags($moderationFlagsEnabledStore ^ flag);
    }

    // as the old UI: asking turns them on, off only stops showing them here (logic/profile)
    function switchNotifications(on: boolean): Promise<void> {
        return setNotifications(on, $notificationStatus, {
            ask: askForNotificationPermission,
            softDisable: setSoftDisabled,
        });
    }

    // the dialog sends its settings for a change of one, and shows the change until this settles
    async function changeChatSettings(next: ChatSettings): Promise<void> {
        const pending: Promise<unknown>[] = [];
        for (const key of changedChatSettings(storedChatSettings, next)) {
            switch (key) {
                case "enterSends":
                    enterSend.set(next.enterSends);
                    break;
                case "emoticons":
                    convertEmoticons.set(next.emoticons);
                    break;
                case "doubleClick":
                    dclickReply.set(next.doubleClick);
                    break;
                case "notifications":
                    pending.push(switchNotifications(next.notifications));
                    break;
                case "lowBandwidth":
                    lowBandwidth.set(next.lowBandwidth);
                    break;
                case "hideBlocked":
                    hideMessagesFromDirectBlocked.set(next.hideBlocked);
                    break;
                case "cameraOn":
                    videoCameraOn.set(next.cameraOn);
                    break;
                case "micOn":
                    videoMicOn.set(next.micOn);
                    break;
                case "activeSpeaker":
                    videoSpeakerView.set(next.activeSpeaker);
                    break;
                case "offensive":
                    pending.push(toggleModerationFlag(ModerationFlags.Offensive));
                    break;
                case "adult":
                    pending.push(toggleModerationFlag(ModerationFlags.Adult));
                    break;
                case "underReview":
                    pending.push(toggleModerationFlag(ModerationFlags.UnderReview));
                    break;
                case "ringtone":
                    selectedRingtone.set(ringtoneKeyOf(next.ringtone));
                    break;
            }
        }
        await Promise.allSettled(pending);
    }

    function previewRingtone(tone: ChatSettings["ringtone"]): () => void {
        const ringtone = new Ringtone(ringtoneKeyOf(tone), tone);
        ringtone.toggle();
        return () => ringtone.stop();
    }

    function changeAppearance(patch: { theme?: string; accent?: string; font?: string }) {
        if (patch.theme !== undefined) themeType.set(themePrefOf(patch.theme));
        if (patch.accent !== undefined) accentStore.set(accentOf(patch.accent));
        if (patch.font !== undefined && isFontSize(patch.font)) {
            fontScaleStore.set(fontScaleFor(patch.font, $fontScaleStore));
        }
    }

    // ---- communities ----
    const communities = $derived(communitiesProps($sortedCommunitiesStore));

    // the dialog shows the name until this settles, and goes back to the saved one if it throws
    async function setCommunityName(communityId: string, name: string | null): Promise<void> {
        const result = await saveCommunityName(client, communityId, name);
        if (result.kind === "rejected") throw failure(i18nKey(result.message));
        if (result.kind !== "saved") throw new Error(`community name not saved: ${result.kind}`);
    }

    // ---- storage, bots, invite, about ----
    const storage = $derived(storageProps($storageStore));

    // loaded the first time its section shows, as the old UI loaded it on asking; a failure is
    // tried again the next time
    let botConfig = $state<BotClientConfigData>();
    let loadingBotConfig = false;

    async function sectionShown(section: ProfileSection) {
        if (section === "signin") refreshSigninMethods();
        if (section === "chit" && external === undefined) void loadExternal();
        if (section !== "bots" || botConfig !== undefined || loadingBotConfig) return;
        loadingBotConfig = true;
        try {
            botConfig = await client.getBotConfig();
        } catch (err) {
            // the bot configuration rows stay hidden
            console.warn("Unable to load the bot configuration", err);
        } finally {
            loadingBotConfig = false;
        }
    }
    const bots = $derived(botConfig && botConfigProps(botConfig));

    const INVITE_REWARDS = [
        { label: "ui.profileDialog.invite.rewardDiamond", amount: REFERRAL_REWARDS.diamond },
        {
            label: "ui.profileDialog.invite.rewardLifetime",
            amount: REFERRAL_REWARDS.lifetimeDiamond,
        },
    ];
    const inviteLink = $derived(referralLink(client.canonicalOrigin(), userId));

    // when the account was made, in the user's locale, as the dialog would show its `joined` (which
    // is the calendar's day for it)
    const memberSince = $derived(toDayString(new Date(header.joined), $locale ?? "en"));

    // ---- CHIT: the ways to earn (?chit=earn), how many are left counted as the CHIT dialog counts
    // them, with the partners' loaded the first time the section shows ----
    let external = $state<Loaded<ExternalAchievement[]>>();

    async function loadExternal() {
        try {
            external = await loadExternalAchievements(client);
        } catch (err) {
            // counted without them
            console.warn("Unable to load the partners' achievements", err);
        }
    }

    const achievementsLeft = $derived(
        achievementsCount(
            achievementList(
                achievements,
                $achievementsStore,
                external?.value ?? [],
                external?.at ?? Date.now(),
            ),
        ).left,
    );

    // ---- CHIT: its settings (the old UI's, in this browser) ----
    function changeChit(patch: ChitSettingsPatch) {
        if (patch.enabled !== undefined) disableChit.set(!patch.enabled);
        if (patch.notify !== undefined) chitPopup.set(patch.notify);
        if (patch.hideAfterClaim !== undefined) hideChitIcon.set(patch.hideAfterClaim);
    }

    // ---- sign-in methods, linking a device, deleting the account ----
    // the identities linked to the account, loaded each time their section shows
    let linked = $state<LinkedAuthenticationPrincipal[]>([]);
    // methods linked here before the list had them, shown under an id of their own: the identity
    // canister gives a passkey a principal that can't be known from the sign-in. Once the list has
    // one, it keeps that id (so the dialog doesn't list it twice), and unlinking it goes to its
    // principal
    const unlisted = new SvelteMap<string, LinkingIdentity>();
    const signinMethods = $derived(
        signinMethodsProps(
            linked,
            methodName,
            (lastUsed) => translate(signInLastUsed(lastUsed, $locale ?? "en")),
        ).map((m) => ({
            ...m,
            id: idOf(m.id),
        })),
    );

    const phraseAction = $derived(recoveryPhraseAction(linked));

    function methodName(type: SigninMethod["type"]): string {
        return $_(
            type === "phrase"
                ? "ui.recoveryPhrase.name"
                : `ui.profileDialog.signin.${type}`,
        );
    }

    function idOf(principal: string): string {
        for (const [id, identity] of unlisted) {
            if (linkedAs(linked, identity)?.principal === principal) return id;
        }
        return principal;
    }

    // only the latest load counts: an earlier one answering late would put back an older list
    let signinMethodsRun = 0;

    async function refreshSigninMethods() {
        const run = ++signinMethodsRun;
        try {
            const principals = await client.getAuthenticationPrincipals();
            if (run === signinMethodsRun) linked = principals;
        } catch (err) {
            console.warn("Unable to load the sign-in methods", err);
        }
    }

    // unlinking asks the user to sign in again first, under the old UI's warning (UnlinkAccounts),
    // as v3 mobile's Account page does (logic/auth/unlinkSignInMethod). The dialog shows the method
    // gone until this settles, and back if it throws: with a message, or quietly once the user
    // has given up signing in (CANCELLED)
    async function unlinkMethod(id: string): Promise<void> {
        const identity = unlisted.get(id);
        if (identity !== undefined) await refreshSigninMethods();
        const principal = identity === undefined ? id : linkedAs(linked, identity)?.principal;
        if (principal === undefined) throw new Error("the method isn't listed yet");
        const provider = signinMethods.find((m) => m.id === id)?.title ?? "";
        const warning = $_("identity.linkedAccounts.unlinkAdvice", { values: { provider } });
        const outcome = await unlinkOnceSignedInAgain(client, principal, (signedIn) =>
            signInAgain(warning, signedIn),
        );
        if (outcome.kind === "given_up") throw CANCELLED;
        if (outcome.kind === "failed") throw failure(outcome.reason);
        unlisted.delete(id);
        await refreshSigninMethods();
    }

    async function requestLinkCode(): Promise<{ code: string; expiresAt: number }> {
        const code = await client.createAccountLinkingCode();
        if (code === undefined) throw new Error("no device-link code");
        return linkCodeProps(code);
    }

    // linking a passkey or II (logic/auth/identityLinking), as the old UI's LinkAccounts: sign in
    // with the new method, then again the way this session signed in (only that way is offered),
    // then link the two. A rejection says why, for the dialog to show; giving up on confirming
    // cancels quietly.
    async function linkMethod(type: "passkey" | "ii"): Promise<SigninMethod> {
        const initiator = await newSignIn(type);
        if (initiator === undefined) throw failure(i18nKey("identity.failure.loginInitiator"));
        const flow = new IdentityLinking(client);
        await flow.signedIn(initiator);
        let outcome: LinkOutcome | undefined;
        let linking: Promise<LinkOutcome> | undefined;
        let givenUp = false;
        const current = sessionProvider(linked, selectedAuthProviderStore.value);
        try {
            await signInAgain(
                $_("identity.signIn_approver"),
                async (approver) => {
                    await flow.signedIn(approver);
                    // not this session's sign-in: the user can try again
                    if (flow.stage.kind !== "ready_to_link") return flow.error;
                    // given up while that was checked: the step is cancelled, so nothing's linked
                    if (givenUp) return;
                    linking = flow.link();
                    outcome = await linking;
                },
                current,
            );
        } catch {
            // given up: quietly, unless the link had started by then; that goes on regardless, so
            // its outcome is seen through (link never rejects)
            givenUp = true;
            if (linking === undefined) throw CANCELLED;
            outcome = await linking;
        }
        if (outcome?.kind !== "linked") {
            throw failure(outcome?.reason ?? i18nKey("identity.failure.link"));
        }
        return linkedMethod(outcome.initiator, type);
    }

    // linking a new recovery phrase, once the user has signed in again the way this session did; it
    // takes the place of one the account has (logic/auth/recoveryPhrase). Giving up cancels
    // quietly, unless the link had started by then: that goes on regardless, so it's seen through.
    async function linkPhrase(phrase: string): Promise<SigninMethod> {
        const { initiator, confirm } = await linkingRecoveryPhrase(client, phrase);
        let confirming: Promise<ResourceKey | undefined> | undefined;
        let givenUp = false;
        // given up before anything was linked
        let stopped = false;
        try {
            await signInAgain(
                $_("ui.recoveryPhrase.confirm"),
                (approver) => (confirming = confirm(approver, () => (stopped = givenUp))),
                sessionProvider(linked, selectedAuthProviderStore.value),
            );
        } catch {
            givenUp = true;
            if (confirming === undefined) throw CANCELLED;
            const reason = await confirming;
            if (stopped) throw CANCELLED;
            if (reason !== undefined) {
                // it may be linked, with the old one still to go
                await refreshSigninMethods();
                throw failure(reason);
            }
        }
        return linkedMethod(initiator, "phrase");
    }

    // the method just linked, as the dialog lists it. It's linked whatever happens here: if the
    // reloaded list doesn't have it (yet), it's shown from the sign-in, under an id of its own
    // (unlisted), until the list has it
    async function linkedMethod(
        initiator: LinkingIdentity,
        type: SigninMethod["type"],
    ): Promise<SigninMethod> {
        await refreshSigninMethods();
        const entry = linkedAs(linked, initiator);
        const listed = entry && signinMethods.find((m) => m.id === idOf(entry.principal));
        if (listed !== undefined) return listed;
        const id = linkingPrincipal(initiator);
        unlisted.set(id, initiator);
        return { type, id, title: methodName(type) };
    }

    // the email being added: the address typed when signing up on this device, to start with, and
    // the emailed link being waited on, with the dialog's `onSent` for the code its page asks for
    let emailToConfirm = $state(recoveryEmailToConfirm($currentUserIdStore));
    let emailLink = $state<{ flow: RecoveryEmailLinking; onSent: (code: string) => void }>();
    $effect(() => {
        const link = emailLink;
        const stage = link?.flow.stage;
        if (link !== undefined && stage?.kind === "sent") untrack(() => link.onSent(stage.code));
    });

    // adding an email (logic/auth/recoveryEmail): a link is emailed to it and waited on; once it's
    // followed, a session signed in with a passkey links it there and then. Any other is left
    // to confirm: the user signs in again the way this session did, which links it. Cancel in the
    // dialog (`signal`) gives it up at any point before that, quietly.
    async function linkEmail(
        email: string,
        onSent: (code: string) => void,
        signal: AbortSignal,
    ): Promise<SigninMethod> {
        // linked, or found to be another account's: either way it's no longer offered
        const settled = () => {
            forgetRecoveryEmail(userId);
            emailToConfirm = undefined;
        };
        const flow = new RecoveryEmailLinking(client, settled, settled);
        const current = sessionProvider(linked, selectedAuthProviderStore.value);
        let confirming: Promise<boolean> | undefined;
        let asking: SigningInAgain | undefined;
        signal.addEventListener("abort", () => {
            flow.cancel();
            // the sign-in asked for to confirm it, unless something else's has taken its place
            if (confirming === undefined && asking !== undefined && signingInAgain === asking) {
                asking.giveUp();
            }
        });
        emailLink = { flow, onSent };
        try {
            await flow.send(email);
            if (signal.aborted) throw CANCELLED;
            // (the stage as it is now: send has moved it on)
            const followed = flow.stage as RecoveryEmailStage;
            if (followed.kind !== "confirm" && followed.kind !== "linked") {
                throw failure(flow.error ?? i18nKey("loginDialog.failedToSendEmail"));
            }
            let confirmed = followed.kind === "linked";
            if (!confirmed) {
                try {
                    const signedIn = signInAgain(
                        $_("identity.recoveryEmail.followed"),
                        async (approver) => {
                            if (signal.aborted) return;
                            confirming = flow.confirm(approver);
                            confirmed = await confirming;
                            // not this session's sign-in: the user can try again
                            if (!confirmed && flow.stage.kind === "confirm") return flow.error;
                        },
                        current,
                    );
                    asking = signingInAgain;
                    await signedIn;
                } catch {
                    // given up: quietly, unless the link had started by then; that goes on regardless,
                    // so its outcome is seen through (confirm never rejects)
                    if (confirming === undefined) throw CANCELLED;
                    confirmed = await confirming;
                }
            }
            if (!confirmed) throw failure(flow.error ?? i18nKey("identity.failure.link"));
        } catch (err) {
            flow.cancel();
            throw err;
        } finally {
            if (emailLink?.flow === flow) emailLink = undefined;
        }
        // (the stage as it is now: the checks above saw it before it was confirmed)
        const after = flow.stage as RecoveryEmailStage;
        if (after.kind !== "linked") throw failure(i18nKey("identity.failure.link"));
        return linkedMethod(after.initiator, "email");
    }

    // the new method's sign-in, undefined when it didn't go through; a dismissed passkey prompt
    // is the user giving the step up (CANCELLED), back to the form with nothing said
    async function newSignIn(type: "passkey" | "ii"): Promise<LinkingIdentity | undefined> {
        if (type === "ii") return signInWithAuthClient(client, AuthProvider.II);
        try {
            return await newPasskeyForLinking(client, profile.username);
        } catch (err) {
            if (passkeyPromptDismissed(err)) throw CANCELLED;
            console.warn("Unable to create a passkey to link", err);
        }
    }

    // what the dialog's host calls reject with to say why (AuthFailure)
    function failure(reason: ResourceKey): { reason: string } {
        return { reason: translate(reason) };
    }

    // deleting asks the user to sign in again (SignInAgain), then deletes with that sign-in
    // (logic/auth/deleteAccount); the client logs out once it's gone. The dialog's promise settles
    // when that's done, or rejects if they give up signing in.
    function deleteAccountAfterSignIn(): Promise<void> {
        return signInAgain($_("danger.reauth"), async (outcome) =>
            (await deleteAccount(client, outcome))
                ? undefined
                : i18nKey("danger.deleteAccountFailed"),
        );
    }

    // asking the user to sign in again (SignInAgainDialog), only with `only` when given; `signedIn`
    // is what it's for and may say why that then failed. Settles once that's done, or rejects if
    // they give up.
    type SigningInAgain = {
        signIn: SignInAgain;
        reason: string;
        only?: AuthProvider;
        giveUp: () => void;
    };
    let signingInAgain = $state<SigningInAgain>();

    function signInAgain(reason: string, signedIn: SignedIn, only?: AuthProvider): Promise<void> {
        // one at a time: one still open (linking, when deleting starts) is given up, so its
        // promise settles and its attempts stop
        signingInAgain?.giveUp();
        return new Promise((resolve, reject) => {
            const signIn = new SignInAgain(
                client,
                translate,
                async (outcome) => {
                    const failure = await signedIn(outcome);
                    if (failure !== undefined) return failure;
                    if (signingInAgain?.signIn === signIn) signingInAgain = undefined;
                    resolve();
                },
                only !== undefined,
            );
            signingInAgain = {
                signIn,
                reason,
                only,
                giveUp: () => {
                    signIn.dispose();
                    if (signingInAgain?.signIn === signIn) signingInAgain = undefined;
                    reject(new Error("Signing in again given up"));
                },
            };
        });
    }
    onDestroy(() => signingInAgain?.giveUp());

    // ---- the avatar and the profile background (logic/profile/profileImages) ----
    type ImageEdit =
        | { kind: "none" }
        // the profile background is a premium item, paid for with CHIT before its first use
        | { kind: "paying" }
        | { kind: "cropping"; target: ProfileImage; source: string };

    let imageEdit = $state<ImageEdit>({ kind: "none" });
    let fileInput = $state<HTMLInputElement>();
    let picking: ProfileImage = "avatar";

    function pick(target: ProfileImage) {
        if (images.uploading[target]) return;
        picking = target;
        fileInput?.click();
    }

    function editCover() {
        if ($premiumItemsStore.has(PremiumItem.CustomProfileBackground)) pick("cover");
        else imageEdit = { kind: "paying" };
    }

    async function picked(e: { currentTarget: HTMLInputElement }) {
        const file = e.currentTarget.files?.[0];
        e.currentTarget.value = "";
        if (file === undefined) return;
        const target = picking;
        try {
            imageEdit = { kind: "cropping", target, source: await readImageFile(file) };
        } catch (err) {
            console.warn("Unable to read the picked image", err);
            toastStore.showFailureToast(i18nKey(PROFILE_IMAGE_FAILURES[target]));
        }
    }

    async function cropped(area: CropArea) {
        if (imageEdit.kind !== "cropping") return;
        const { target, source } = imageEdit;
        // its Apply waits while the same image uploads (ImageCropDialog's busy), so nothing's lost
        if (images.uploading[target]) return;
        imageEdit = { kind: "none" };
        const outcome = await images.save(target, source, area);
        if (outcome.kind === "failed") toastStore.showFailureToast(i18nKey(outcome.reason));
    }

    // opened from another dialog (the CHIT dialog's settings): its back arrow returns to it
    const back = $derived(canGoBack() ? goBack : undefined);

    // the Profile section's Language row (not spread: see below)
    const language = $derived(languageMenu($menuLocale));
</script>

<!-- each prop on its own: a spread that changes (the streak's clock) would take the dialog back to
     its first section -->
<ProfileDialog
    userId={header.userId}
    handle={header.handle}
    name={header.name}
    about={header.about}
    joined={calendarDay(header.joined)}
    {memberSince}
    streak={header.streak}
    balance={header.balance}
    chitEarned={$chitStateStore.totalChitEarned}
    isDiamond={header.isDiamond}
    isVerified={header.isVerified}
    avatar={header.avatar}
    cover={header.cover}
    sections={SECTIONS}
    section={dialog.section}
    chitEnabled={!$disableChit}
    chitNotify={$chitPopup}
    chitHideAfterClaim={$hideChitIcon}
    onChitHistory={readOnly || $disableChit
        ? undefined
        : () => openFromDialog({ kind: "claim_history" })}
    onEarn={readOnly || $disableChit ? undefined : () => openFromDialog({ kind: "achievements" })}
    {achievementsLeft}
    onCopyUserId={(copy) => (copyUserId = copy)}
    puzzleSetting={false}
    onChitSettings={changeChit}
    onlineMinutes={stats.onlineMinutes}
    onlineMinutesPrev={stats.onlineMinutesPrev}
    messageMix={stats.messageMix}
    {engagement}
    reported={stats.reported}
    {chatSettings}
    {chatText}
    {chatAvailability}
    themePref={themePrefOf($themeType)}
    accentPref={$accentStore}
    fontSize={fontSizeOf($fontScaleStore)}
    languages={language.languages}
    language={language.language}
    onLanguage={language.onLanguage}
    siteSwitchText={mobileSite
        ? {
              title: $_("layoutSwitch.toMobileSite"),
              hint: $_("layoutSwitch.toMobileSiteHelp"),
              action: $_("layoutSwitch.reload"),
          }
        : undefined}
    onSiteSwitch={mobileSite ? () => switchSite("mobile") : undefined}
    interfaceSwitchText={classicInterface
        ? {
              title: $_("layoutSwitch.toClassic"),
              hint: $_("layoutSwitch.toClassicHelp"),
              action: $_("layoutSwitch.reload"),
          }
        : undefined}
    onInterfaceSwitch={classicInterface ? () => switchInterface("classic") : undefined}
    {onClose}
    onBack={back}
    onDiamond={() => openFromDialog({ kind: "diamond" })}
    onSave={save}
    fieldsReadOnly={readOnly}
    {checkHandle}
    {handleProblem}
    onHandleInput={(handle) => form.username.set(handle)}
    {handleError}
    onLogout={() => client.logout()}
    onChatSettings={changeChatSettings}
    onPreviewRingtone={previewRingtone}
    onAppearance={changeAppearance}
    communities={communities.communities}
    communityNames={communities.communityNames}
    onCommunityName={readOnly ? undefined : setCommunityName}
    storageUsedMB={storage.storageUsedMB}
    storageLimitMB={storage.storageLimitMB}
    onClearCache={() => clearCacheAndRestart(client)}
    icHost={bots?.icHost}
    storageIndex={bots?.storageIndex}
    publicKey={bots?.publicKey}
    onRegisterBot={readOnly
        ? undefined
        : () => dialogs.open({ kind: "bot_builder", mode: "register" })}
    {inviteLink}
    inviteRewards={INVITE_REWARDS}
    onShareApp={shareLink}
    aboutBaseUrl={client.canonicalOrigin()}
    aboutPages={WEB_ABOUT_PAGES}
    metricsUrl={METRICS_URL}
    platform="Web"
    version={websiteVersion}
    onPhotoEdit={readOnly ? undefined : () => pick("avatar")}
    onCoverEdit={readOnly ? undefined : editCover}
    onSectionChange={sectionShown}
    {signinMethods}
    onLinkMethod={access.manageAccount ? linkMethod : undefined}
    onLinkPhrase={access.manageAccount && phraseAction !== undefined ? linkPhrase : undefined}
    newPhrase={generateRecoveryPhrase}
    onLinkEmail={access.manageAccount ? linkEmail : undefined}
    emailToLink={emailToConfirm}
    oneSigninMethod={hasOneSignInMethod(linked)}
    onUnlinkMethod={unlinkMethod}
    onRequestLinkCode={client.accountLinkingCodeEnabled() ? requestLinkCode : undefined}
    onDeleteAccount={access.manageAccount ? deleteAccountAfterSignIn : undefined}>
    {#snippet qrCode(link: string)}
        <InviteQrCode {link} />
    {/snippet}
</ProfileDialog>

<input
    hidden
    type="file"
    accept=".jpg, .jpeg, .png, .gif, .svg"
    onchange={picked}
    bind:this={fileInput} />

{#if imageEdit.kind === "paying"}
    <PremiumItemDialog
        item={PremiumItem.CustomProfileBackground}
        balance={$chitStateStore.chitBalance}
        useLabel="chooseImage"
        onUse={() => {
            imageEdit = { kind: "none" };
            pick("cover");
        }}
        onClose={() => (imageEdit = { kind: "none" })} />
{:else if imageEdit.kind === "cropping"}
    <ImageCropDialog
        source={imageEdit.source}
        size={PROFILE_IMAGE_SIZES[imageEdit.target]}
        round={imageEdit.target === "avatar"}
        busy={images.uploading[imageEdit.target]}
        onCrop={cropped}
        onClose={() => (imageEdit = { kind: "none" })} />
{/if}

{#if signingInAgain !== undefined}
    <SignInAgainDialog
        flow={signingInAgain.signIn}
        reason={signingInAgain.reason}
        only={signingInAgain.only}
        onClose={() => signingInAgain?.giveUp()} />
{/if}

{#if copyUserId !== undefined}
    <ConfirmDialog
        title={$_("userIdCopyWarning.title")}
        message={$_("userIdCopyWarning.message")}
        confirmLabel={$_("userIdCopyWarning.confirm")}
        onConfirm={() => {
            copyUserId?.();
            copyUserId = undefined;
        }}
        onClose={() => (copyUserId = undefined)} />
{/if}
