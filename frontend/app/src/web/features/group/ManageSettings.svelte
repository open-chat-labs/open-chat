<!-- Manage's settings pages (Overview or About, Gates, Rules, Permissions): one GroupSettingsDialog,
     embedded, on UpdateGroupState or UpdateCommunityState, as the old editors were. It stays
     mounted while the user moves between those pages, so they share one draft. The parts the
     viewer's role can't change are read-only, and someone who can't edit it gets its About page
     (`access`). A change that has to be confirmed (renaming a
     verified group, changing who can see it) asks first; declining keeps the edits to change, with
     nothing said. A picked photo or banner is cropped first (ImageCropDialog, as the profile's). -->
<script lang="ts">
    import {
        candidateGroupFromChat,
        chatSummariesListStore,
        cryptoLookup,
        defaultChatRules,
        favouritesStore,
        isDiamondStore,
        nervousSystemLookup,
        publish,
        roleAsText,
        selectedChatRulesStore,
        selectedCommunityRulesStore,
        selectedCommunitySummaryStore,
        type CommunitySummary,
        type Dimensions,
        type GroupChangeConfirmation,
        type Level,
        type MultiUserChat,
        type OpenChat,
        type ResourceKey,
    } from "@client";
    import GroupSettingsDialog, {
        type NameCheck,
    } from "@openchat/ui/src/features/components/GroupSettingsDialog.svelte";
    import { CANCELLED } from "@openchat/ui/src/lib/behaviours/optimistic.svelte";
    import type { GroupSettings } from "@openchat/ui/src/lib/types";
    import { i18nKey, interpolateNewUi, supportedLanguages } from "@i18n/i18n";
    import { muteChat } from "@src/logic/chats/muteChat";
    import { signInFirstOrCancel } from "@src/logic/auth/guestPass";
    import {
        MAX_NAME_LENGTH as MAX_COMMUNITY_NAME,
        MIN_NAME_LENGTH as MIN_COMMUNITY_NAME,
        UpdateCommunityState,
        type SaveCommunityOutcome,
    } from "@src/logic/groupOrCommunity/community.svelte";
    import {
        showsAddMembers,
        type ManageAccess,
    } from "@src/logic/groupOrCommunity/detailsPermissions";
    import { visibilityLabel } from "@src/logic/groupOrCommunity/visibility";
    import {
        MAX_NAME_LENGTH,
        MIN_NAME_LENGTH,
        UpdateGroupState,
        type SaveGroupOutcome,
    } from "@src/logic/groupOrCommunity/group.svelte";
    import { toastStore } from "@src/stores/toast";
    import {
        AVATAR_SIZE,
        BANNER_SIZE,
        cropImage,
        readImageFile,
        type CropArea,
        type CroppedImage,
    } from "@src/utils/imageCrop";
    import { getContext, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import { canAddGates } from "@src/logic/access/gateRules";
    import { gateAssets, gatesProblem, type GateLookups } from "../access/gates.adapter";
    import type { GroupSettingsTab } from "../app/dialogs";
    import ConfirmDialog from "../conversation/ConfirmDialog.svelte";
    import { exploreLanguageOptions } from "../explore/explore.adapter";
    import ImageCropDialog from "../profile/ImageCropDialog.svelte";
    import {
        candidateCommunityFromSettings,
        candidateFromSettings,
        communitySettings,
        defaultPermissionsValue,
        groupSettings,
    } from "./settings.adapter";

    interface Props {
        target: MultiUserChat | CommunitySummary;
        section: GroupSettingsTab;
        access: ManageAccess;
        onDirtyChange: (dirty: boolean) => void;
        onOpenRules: () => void;
        onClose: () => void;
    }

    let { target, section, access, onDirtyChange, onOpenRules, onClose }: Props = $props();

    const client = getContext<OpenChat>("client");

    const lookups = $derived({ tokens: $cryptoLookup, nervousSystems: $nervousSystemLookup });
    const assets = $derived(gateAssets(lookups));

    type SaveOutcome = SaveGroupOutcome | SaveCommunityOutcome;

    // The chat or community as it was when opened, in its own editor: a save is measured against
    // it, and a successful one moves it on
    type Editor = {
        level: Level;
        value: GroupSettings;
        nameLength: [min: number, max: number];
        isPublic: () => boolean;
        // saves the dialog's settings, with any images picked cropped
        save: (all: GroupSettings, images: Images) => Promise<SaveOutcome>;
        // the user's answer to the confirmation the last save asked for
        answer: (yes: boolean) => Promise<SaveOutcome>;
    };
    type Images = { avatar?: CroppedImage; banner?: CroppedImage };

    const content = (image: CroppedImage | undefined) =>
        image && { blobUrl: image.url, blobData: image.data, blobReference: undefined };

    function chatEditor(chat: MultiUserChat, lookups: GateLookups): Editor {
        const editor = new UpdateGroupState();
        editor.initialise(candidateGroupFromChat(chat, $selectedChatRulesStore));
        return {
            level: chat.level,
            value: groupSettings(editor.original, lookups),
            nameLength: [MIN_NAME_LENGTH, MAX_NAME_LENGTH],
            isPublic: () => editor.candidate.public,
            save: (all, images) => {
                const problem =
                    all.gates && gatesProblem(all.gates, editor.original.gateConfig, lookups);
                if (problem) return Promise.resolve({ kind: "failed", message: problem });
                editor.candidateGroup = candidateFromSettings(
                    all,
                    editor.original,
                    lookups,
                    content(images.avatar),
                );
                return editor.saveGroup(client);
            },
            answer: (yes) => editor.saveGroup(client, yes),
        };
    }

    function communityEditor(community: CommunitySummary, lookups: GateLookups): Editor {
        const editor = new UpdateCommunityState();
        editor.initialise(community, $selectedCommunityRulesStore ?? defaultChatRules("community"));
        const original = () => ({ community: editor.original, rules: editor.originalRules });
        return {
            level: "community",
            value: communitySettings(original(), lookups),
            nameLength: [MIN_COMMUNITY_NAME, MAX_COMMUNITY_NAME],
            isPublic: () => editor.candidate.public,
            save: (all, images) => {
                const problem =
                    all.gates && gatesProblem(all.gates, editor.original.gateConfig, lookups);
                if (problem) return Promise.resolve({ kind: "failed", message: problem });
                const { community, rules } = candidateCommunityFromSettings(
                    all,
                    original(),
                    lookups,
                    { avatar: content(images.avatar), banner: content(images.banner) },
                );
                editor.candidateCommunity = community;
                editor.rules = rules;
                return editor.saveCommunity(client);
            },
            answer: (yes) => editor.saveCommunity(client, yes),
        };
    }

    // the chat or community as it was when Manage opened
    const editor: Editor = untrack(() =>
        target.kind === "community"
            ? communityEditor(target, lookups)
            : chatEditor(target, lookups),
    );
    const addMembers = $derived(
        target.kind !== "community" && showsAddMembers(target, $selectedCommunitySummaryStore),
    );
    // who can see a group's history from before they joined is set when it's made (groupChanges
    // has no field for it)
    const readOnlySections = $derived(
        access.kind === "edit" ? [...access.readOnly, "history" as const] : [],
    );

    // ── confirming a change ──

    let confirming = $state<
        { confirmation: GroupChangeConfirmation; answer: (yes: boolean) => void } | undefined
    >();

    function confirm(confirmation: GroupChangeConfirmation): Promise<boolean> {
        return new Promise((resolve) => {
            confirming = {
                confirmation,
                answer: (yes) => {
                    confirming = undefined;
                    resolve(yes);
                },
            };
        });
    }

    const confirmText = $derived.by((): ResourceKey | undefined => {
        if (confirming === undefined) return undefined;
        return confirming.confirmation === "verified_name"
            ? i18nKey("verified.nameChangeWarning", undefined, editor.level, true)
            : i18nKey(
                  `confirmMakeGroup${editor.isPublic() ? "Public" : "Private"}`,
                  undefined,
                  editor.level,
                  true,
              );
    });

    // ── saving ──

    // ── pictures ──

    // a community's language is one of the app's, by the app's code, as Create offers them
    const languages = exploreLanguageOptions(supportedLanguages);
    const permissionDefaults = $derived(defaultPermissionsValue(target.level));

    // what the user picked, cropped, by the file the dialog was handed for it
    const croppedImages = new WeakMap<File, CroppedImage>();

    let cropping = $state<
        | { source: string; size: Dimensions; round: boolean; done: (area?: CropArea) => void }
        | undefined
    >();

    function askCrop(source: string, size: Dimensions, round: boolean): Promise<CropArea | undefined> {
        return new Promise((resolve) => {
            cropping = {
                source,
                size,
                round,
                done: (area) => {
                    cropping = undefined;
                    resolve(area);
                },
            };
        });
    }

    // GroupSettingsDialog's crop step: the picked image cropped where the user chooses, as a file
    // for the dialog to show; null when they give up or it can't be read (said in a toast)
    async function cropPicked(file: File, kind: "avatar" | "cover"): Promise<File | null> {
        const size = kind === "avatar" ? AVATAR_SIZE : BANNER_SIZE;
        try {
            const source = await readImageFile(file);
            const area = await askCrop(source, size, kind === "avatar");
            if (area === undefined) return null;
            const image = await cropImage(source, area, size);
            if (image === undefined) throw new Error("the cropped image couldn't be encoded");
            const cropped = new File([new Uint8Array(image.data)], `${kind}.png`, {
                type: "image/png",
            });
            croppedImages.set(cropped, image);
            return cropped;
        } catch (err) {
            // as the profile's photo says it (not an image after all, or one the canvas can't encode)
            console.warn("Unable to crop the picked image", err);
            toastStore.showFailureToast(i18nKey("avatarUpdateFailed"));
            return null;
        }
    }

    // the cropped image for a file the dialog hands back (only ever one cropPicked made)
    function picture(file: File | null | undefined): CroppedImage | undefined {
        if (!file) return undefined;
        const image = croppedImages.get(file);
        if (image === undefined) throw new Error("a picked image that wasn't cropped");
        return image;
    }

    // the editor's limits, which the dialog shows as an invalid name
    function checkName(name: string): Promise<NameCheck> {
        const [min, max] = editor.nameLength;
        return Promise.resolve(name.length >= min && name.length <= max ? "ok" : "invalid");
    }

    // The dialog keeps the edits and says it couldn't save when this rejects (with nothing said for
    // CANCELLED: a confirm declined)
    async function save(all: GroupSettings) {
        const images = { avatar: picture(all.info.avatarFile), banner: picture(all.info.coverFile) };

        let outcome = await editor.save(all, images);
        while (outcome.kind === "needs_confirmation") {
            outcome = await editor.answer(await confirm(outcome.confirmation));
        }
        switch (outcome.kind) {
            case "success":
            case "unchanged":
                return;
            case "failed":
                toastStore.showFailureToast(outcome.message);
                throw new Error("not saved");
            case "declined":
                throw CANCELLED;
            default:
                // details the editor wouldn't send
                throw new Error(outcome.kind);
        }
    }

    // ── the About page ──

    // rules switched off aren't in force, so the About page doesn't count them
    const aboutValue = $derived(
        editor.value.rules.enabled
            ? editor.value
            : { ...editor.value, rules: { enabled: false, text: "" } },
    );

    // a community is muted when every one of its channels is (as the old community menu had it)
    const muted = $derived(
        target.kind === "community"
            ? $chatSummariesListStore.every((c) => c.membership.notificationsMuted)
            : target.membership.notificationsMuted,
    );

    const aboutMeta = $derived(
        `${interpolateNewUi($_, visibilityLabel(target))} · ${$_("memberCount", { values: { count: target.memberCount } })}`,
    );

    // a community mutes all its channels, which can't be undone from here (as in the old menus)
    // a guest is asked to sign in instead (logic/auth/guestPass): the About page rolls the change
    // back, saying nothing (a change given up: CANCELLED)

    async function mute(mute: "forever" | null) {
        signInFirstOrCancel(client);
        if (target.kind === "community") {
            if (mute === null || !(await client.muteAllChannels(target.id, false))) {
                throw new Error("can't unmute every channel");
            }
            return;
        }
        const failed = await muteChat(client, target.id, mute !== null, undefined, $_);
        if (failed !== undefined) throw new Error("not muted");
    }

    async function favourite(on: boolean) {
        if (target.kind === "community") return;
        signInFirstOrCancel(client);
        const done = await (on
            ? client.addToFavourites(target.id)
            : client.removeFromFavourites(target.id));
        if (!done) throw new Error("not saved");
    }
</script>

{#if access.kind === "edit"}
    <GroupSettingsDialog
        value={editor.value}
        noun={target.level}
        embedded
        {section}
        isDiamond={$isDiamondStore}
        canEditGates={canAddGates($isDiamondStore, false, target.level)}
        onUpgrade={() => publish("upgrade")}
        {...assets}
        {readOnlySections}
        {addMembers}
        {permissionDefaults}
        {languages}
        cropImage={cropPicked}
        {checkName}
        onSave={save}
        {onDirtyChange}
        {onClose}
    />
{:else}
    <GroupSettingsDialog
        value={aboutValue}
        noun={target.level}
        embedded
        readOnly
        {section}
        {addMembers}
        {permissionDefaults}
        {aboutMeta}
        roleLabel={$_(roleAsText(target.membership.role))}
        isMuted={muted}
        isFavourite={target.kind !== "community" && $favouritesStore.has(target.id)}
        onMuteChange={mute}
        onFavouriteChange={target.kind === "community" ? undefined : favourite}
        {onOpenRules}
        {onClose}
    />
{/if}

{#if confirming !== undefined && confirmText !== undefined}
    {@const answer = confirming.answer}
    <!-- TODO(design): GroupSettingsDialog has no confirm step for a verified rename or a change of
         who can see the chat -->
    <ConfirmDialog
        title={$_("areYouSure")}
        message={interpolateNewUi($_, confirmText)}
        confirmLabel={$_("yesPlease")}
        cancelLabel={$_("noThanks")}
        onConfirm={() => answer(true)}
        onClose={() => answer(false)} />
{/if}

{#if cropping !== undefined}
    {@const done = cropping.done}
    <ImageCropDialog
        source={cropping.source}
        size={cropping.size}
        round={cropping.round}
        onCrop={(area) => done(area)}
        onClose={() => done()} />
{/if}
