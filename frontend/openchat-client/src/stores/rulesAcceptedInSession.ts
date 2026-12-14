import { noRulesAccepted, type RulesAcceptedInSession } from "../utils/rulesAccepted";
import { writable } from "../utils/stores";

/**
 * The versions of the rules the user has accepted in this session, which a send carries while the
 * chat's membership doesn't say they're accepted yet (`rulesAcceptedEarlier`, #10899). Forgotten on
 * leaving or joining again, and on logout.
 */
export const rulesAcceptedInSessionStore = writable<RulesAcceptedInSession>(noRulesAccepted());
