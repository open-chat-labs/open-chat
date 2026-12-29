<!-- A new channel in the selected community, or an embedded one (CreateGroupDialog, channel mode):
     the client's blank channel with everything the dialog sets (candidateFromCreate, as an edit is
     made), created through UpdateGroupState as the old flows did, then opened. A private community's
     members picked are added, and people from outside it invited; a public one's members can only be
     invited (addsMembersDirectly). -->
<script lang="ts">
    import {
        allUsersStore,
        channelVisibilityProblem,
        chatListScopeStore,
        currentUserIdStore,
        cryptoLookup,
        isDiamondStore,
        nervousSystemLookup,
        publish,
        ROLE_MEMBER,
        routeForChatIdentifier,
        selectedCommunityMembersStore,
        selectedCommunitySummaryStore,
        type OpenChat,
        type UserSummary,
    } from "@client";
    import CreateGroupDialog, {
        type CreateGroupPerson,
        type NameCheck,
    } from "@openchat/ui/src/features/components/CreateGroupDialog.svelte";
    import type { CreateGroupResult } from "@openchat/ui/src/lib/types";
    import {
        MAX_NAME_LENGTH,
        MIN_NAME_LENGTH,
        UpdateGroupState,
    } from "@src/logic/groupOrCommunity/group.svelte";
    import {
        addsMembersDirectly,
        searchForNewChannel,
    } from "@src/logic/members/memberManagement.svelte";
    import { toastStore } from "@src/stores/toast";
    import { AVATAR_SIZE, cropCentred } from "@src/utils/imageCrop";
    import { navigateAfterTick } from "@src/utils/navigation";
    import { getContext } from "svelte";
    import { gateAssets } from "../access/gates.adapter";
    import type { DialogProps, LocalDialog } from "../app/dialogs";
    import { invitePerson } from "./group.adapter";
    import {
        candidateFromCreate,
        createGatesProblem,
        defaultPermissionsValue,
    } from "./settings.adapter";

    let { dialog, onClose }: DialogProps<Extract<LocalDialog, { kind: "new_channel" }>> = $props();

    const client = getContext<OpenChat>("client");

    const community = $derived(
        $selectedCommunitySummaryStore?.id.communityId === dialog.communityId.communityId
            ? $selectedCommunitySummaryStore
            : undefined,
    );

    const lookups = $derived({ tokens: $cryptoLookup, nervousSystems: $nervousSystemLookup });
    const assets = $derived(gateAssets(lookups));

    const person = (user: UserSummary): CreateGroupPerson => {
        const p = invitePerson(user);
        return { userId: p.id, name: p.name, handle: p.handle, color: p.color };
    };

    const canAddMembers = $derived(community !== undefined && addsMembersDirectly(community));

    // the community's members held, other than you, to add (or invite); anyone on OpenChat can be searched
    // for to invite
    const people = $derived(
        [...$selectedCommunityMembersStore.keys()].flatMap((id) => {
            const user = $allUsersStore.get(id);
            return user === undefined || id === $currentUserIdStore ? [] : [person(user)];
        }),
    );

    async function search(query: string, scope: "members" | "invite") {
        if (community === undefined) return [];
        return (await searchForNewChannel(client, community, scope, query)).map(person);
    }

    // the dialog arms on any name; a name is 3 to 40, as the old editors had it
    function checkName(name: string): Promise<NameCheck> {
        const n = name.trim().length;
        return Promise.resolve(n >= MIN_NAME_LENGTH && n <= MAX_NAME_LENGTH ? "ok" : "invalid");
    }

    // the dialog keeps the form and says it failed when this rejects
    async function create(result: CreateGroupResult) {
        // the community's permissions decide who may make a public or a private channel
        const problem =
            (community && channelVisibilityProblem(community, result.isPublic)) ??
            createGatesProblem(result, lookups);
        if (problem) {
            toastStore.showFailureToast(problem);
            throw new Error("not created");
        }
        const blank = client.createCandidateGroup("channel", result.embedded);
        if (blank === undefined) throw new Error("not in a community");
        const avatar = result.avatarFile
            ? await cropCentred(result.avatarFile, AVATAR_SIZE)
            : undefined;
        const editor = new UpdateGroupState();
        editor.initialise(blank);
        editor.candidateGroup = candidateFromCreate(
            result,
            blank,
            lookups,
            avatar && { blobUrl: avatar.url, blobData: avatar.data, blobReference: undefined },
        );
        // community members picked join straight away; people from outside it are invited
        editor.membersToAdd = result.members;
        editor.candidateMembers = result.invites.flatMap((id) => {
            const user = $allUsersStore.get(id);
            return user === undefined ? [] : [{ role: ROLE_MEMBER, user }];
        });
        const outcome = await editor.saveGroup(client);
        switch (outcome.kind) {
            case "created_without_invites":
                toastStore.showFailureToast(outcome.message);
                openChannel(outcome.chatId);
                return;
            case "created":
                openChannel(outcome.chatId);
                return;
            case "failed":
                toastStore.showFailureToast(outcome.message);
                throw new Error("not created");
            default:
                throw new Error(outcome.kind);
        }
    }

    function openChannel(chatId: Parameters<typeof routeForChatIdentifier>[1]) {
        // the new channel is in the chat list by the next tick
        void navigateAfterTick(() => routeForChatIdentifier($chatListScopeStore.kind, chatId));
    }
</script>

{#if community !== undefined}
    <CreateGroupDialog
        kind={dialog.embedded ? "embedded" : "channel"}
        communityName={community.name}
        {people}
        invitePeople={canAddMembers ? undefined : people}
        {canAddMembers}
        onSearchPeople={search}
        isDiamond={$isDiamondStore}
        onUpgrade={() => publish("upgrade")}
        {...assets}
        groupDefaults={defaultPermissionsValue("channel")}
        {checkName}
        onCreate={create}
        onCancel={onClose}
    />
{/if}
