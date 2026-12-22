import type { ChatSummary, NervousSystemDetails, OpenChat } from "@client";
import { disableMakeProposalFeature } from "@src/utils/features";

/**
 * The nervous system a proposal can be made to from this chat, or none where Make proposal isn't
 * offered: only a proposals group (or channel) the user is in, whose nervous system takes proposals,
 * and never in an app store build, which takes no crypto payments (`disabled`).
 */
export function makeProposalTo(
    client: Pick<OpenChat, "isChatReadOnly" | "tryGetNervousSystem">,
    chat: ChatSummary,
    disabled: boolean = disableMakeProposalFeature,
): NervousSystemDetails | undefined {
    if (disabled || chat.kind === "direct_chat") return undefined;
    if (chat.subtype?.kind !== "governance_proposals") return undefined;
    if (client.isChatReadOnly(chat.id)) return undefined;
    const nervousSystem = client.tryGetNervousSystem(chat.subtype.governanceCanisterId);
    return nervousSystem?.submittingProposalsEnabled ? nervousSystem : undefined;
}
