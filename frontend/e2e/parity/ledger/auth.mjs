// Signing up and signing in (#10550 phase 3): every way into an account, making the account after
// signing in some other way, and the steps around them. The signed-in side has rows in the profile
// ledger: the sign-in methods listed (profile-signin-methods), linking and unlinking one
// (profile-signin-link), a code for another device (profile-link-device), Discord / Telegram
// (profile-bridged), deleting the account (profile-delete-account) and signing out
// (profile-sign-out); signing in again for a forgotten PIN is wallet-pin-forgot, and a credential
// gate's Internet Identity is gate-join-credential. Legacy refs are under frontend/app/src.

const SIGN_UP_AND_IN =
    "a new user signs up with a passkey and signs back in with it on another device";
const II =
    "someone new signs up with Internet Identity, and signs back in with it on another device @desktop-only";

const LANGUAGE =
    "a language picked in the sign-in dialog keeps what was typed, and is the app's once signed up";
const WALK_AWAY =
    "a sign-up left part way signs nobody in, and its passkey goes on to make the account later";
const GUEST =
    "a guest looks around, is offered only the way in a link names, and signs in for a page that needs it";
const ETH =
    "someone new signs up with an Ethereum wallet, signs back in with it on another device, and deletes the account with it @desktop-only";
const SOL =
    "someone new signs up with a Solana wallet, signs back in with it on another device, and deletes the account with it @desktop-only";

const both = (entry) => ({ desktop: entry, mobile: entry });

export const rows = [
    // ── passkeys ──
    {
        id: "auth-passkey-signup",
        capability:
            "Create an account: pick a username, and the account is made with a new passkey",
        legacy: [
            "components/onboard/ModeSelection.svelte:24",
            "components/onboard/SignUp.svelte:64",
            "components_mobile/onboard/OnboardModal.svelte:169",
            "components_mobile/onboard/SignUp.svelte:70",
        ],
        ...both(SIGN_UP_AND_IN),
    },
    {
        id: "auth-passkey-signin",
        capability: "Sign in with a passkey, on another device too, reaching the same account",
        legacy: [
            "components/onboard/SignIn.svelte:95",
            "components_mobile/onboard/OnboardModal.svelte:56",
        ],
        ...both(SIGN_UP_AND_IN),
    },
    {
        id: "auth-passkey-no-account",
        capability: "Signing in with a passkey that has no account goes on to making the account",
        legacy: [
            "components/home/Home.svelte:689",
            "components_mobile/onboard/OnboardModal.svelte:60",
        ],
        desktop: {
            untested:
                "fault: at / signing in with a passkey that has no account signs out and reloads, without offering to create one",
        },
        mobile: WALK_AWAY,
    },

    // ── the sign-up form ──
    {
        id: "auth-signup-email",
        capability: "Give a recovery email when signing up, or leave it out",
        legacy: [
            "components/onboard/SignUp.svelte:160",
            "components_mobile/onboard/SignUp.svelte:147",
        ],
        ...both(
            "someone who gives a recovery email when signing up is asked to confirm it afterwards",
        ),
    },
    {
        id: "auth-signup-referrer",
        capability: "Name who referred you when signing up, searching for them",
        legacy: [
            "components/onboard/SignUp.svelte:175",
            "components_mobile/onboard/SignUp.svelte:160",
        ],
        ...both(WALK_AWAY),
    },
    {
        id: "auth-signup-referral-link",
        capability:
            "Signing up from someone's referral link names them as the referrer, and the account is theirs to count",
        legacy: [
            "components/onboard/SignUp.svelte:99",
            "components_mobile/onboard/SignUp.svelte:101",
        ],
        ...both({
            untested:
                "fault: a referral link's code is never stored, so sign-up doesn't name the referrer",
        }),
    },
    {
        id: "auth-signup-referral-refused",
        capability:
            "A referral code the backend turns down: told so, and signing up goes on without it",
        legacy: [
            "components/onboard/SignUp.svelte:137",
            "components_mobile/onboard/SignUp.svelte:126",
        ],
        desktop: {
            difference: "sign-up says why, and the next try goes ahead without the code",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "sign-up says why, drops the code and lets you continue",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "auth-signup-terms",
        capability: "Agree to the terms before the account is made, with the terms a click away",
        legacy: [
            "components/onboard/SignUp.svelte:186",
            "components_mobile/onboard/SignUp.svelte:176",
        ],
        desktop: {
            difference: "a line says that creating an account means agreeing",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference:
                "a line says that continuing means agreeing, and the terms open in the browser",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "auth-signup-walk-away",
        capability:
            "Walking away part way through signing up leaves nobody signed in, not an identity without an account",
        legacy: [
            "components/onboard/OnboardModal.svelte:30",
            "components/onboard/OnboardModal.svelte:98",
        ],
        ...both(WALK_AWAY),
    },

    // ── other ways to sign in ──
    {
        id: "auth-ii",
        capability: "Sign in with Internet Identity, in its own window",
        legacy: [
            "components/onboard/SignIn.svelte:107",
            "components/home/profile/ChooseSignInOption.svelte:93",
        ],
        desktop: II,
        mobile: { missing: "#11015" },
    },
    {
        id: "auth-nfid",
        capability: "Sign in with NFID (legacy), sign-in only, in its own window",
        legacy: [
            "components/home/profile/ChooseSignInOption.svelte:35",
            "components/onboard/SignIn.svelte:107",
        ],
        desktop: {
            byHand: "NFID is an outside service, and a local build has no working URL for it",
        },
        mobile: { missing: "#11015" },
    },
    {
        id: "auth-eth",
        capability:
            "Sign in with an Ethereum wallet, picking the wallet, by signing the SIWE message",
        legacy: ["components/onboard/SignIn.svelte:131", "components/home/SigninWithEth.svelte:29"],
        desktop: ETH,
        mobile: { missing: "#11015" },
    },
    {
        id: "auth-sol",
        capability: "Sign in with a Solana wallet, picking the wallet, by signing the SIWS message",
        legacy: ["components/onboard/SignIn.svelte:137", "components/home/SigninWithSol.svelte:41"],
        desktop: SOL,
        mobile: { missing: "#11015" },
    },
    {
        id: "auth-email-link",
        capability:
            "Sign in with an emailed link: the link's page takes the code shown, and the page that asked signs in",
        legacy: [
            "components/onboard/SignIn.svelte:78",
            "components/landingpages/HomePage.svelte:16",
            "components/SignInWithMagicLink.svelte:43",
        ],
        desktop: { byHand: "the local sign_in_with_email canister has no email sender" },
        mobile: { missing: "#11015" },
    },
    {
        id: "auth-external-signup",
        capability:
            "Someone new who signs in another way (Internet Identity, a wallet, an emailed link) then makes the account: username, recovery email, referrer",
        legacy: ["components/home/Home.svelte:689", "components/onboard/OnboardModal.svelte:84"],
        desktop: II,
        mobile: { missing: "#11015" },
    },
    {
        id: "auth-linked-signin",
        capability: "Sign in with a method linked to the account, reaching that account",
        legacy: [
            "components/home/profile/LinkedAuthAccounts.svelte:108",
            "components/home/profile/LinkAccounts.svelte:181",
        ],
        desktop:
            "unlinking a sign-in method warns and asks you to sign in again, and closing that leaves it linked",
        mobile: "a passkey linked in Account can be unlinked again, signing in again first",
    },
    {
        id: "auth-linking-code",
        capability:
            "Sign in on a phone with the code from the website's profile (Link a device), making a passkey there",
        legacy: ["components_mobile/onboard/OnboardModal.svelte:73"],
        desktop: { missing: "#11013" },
        mobile: "a code from a signed-in account links a phone to it, whose own passkey then signs in",
    },

    // ── around the sign-in ──
    {
        id: "auth-restrict-methods",
        capability: "A link with ?auth= offers only the sign-in methods it names",
        legacy: ["components/onboard/SignIn.svelte:38"],
        desktop: GUEST,
        mobile: { missing: "#11015" },
    },
    {
        id: "auth-last-method",
        capability: "The way you last signed in is offered first",
        legacy: [
            "components/home/profile/ChooseSignInOption.svelte:49",
            "components/home/profile/ChooseSignInOption.svelte:105",
        ],
        desktop: ETH,
        mobile: { missing: "#11015" },
    },
    {
        id: "auth-language",
        capability: "Pick the app's language before signing in",
        legacy: ["components/onboard/OnboardModal.svelte:90"],
        desktop: LANGUAGE,
        mobile: "a language that fails to load says so, and can be picked again",
    },
    {
        id: "auth-guest",
        capability:
            "Look around as a guest, and be asked to sign in when something needs an account, carrying on once signed in",
        legacy: [
            "components/home/Home.svelte:345",
            "components_mobile/onboard/OnboardModal.svelte:91",
        ],
        desktop: GUEST,
        mobile: { missing: "#11015" },
    },

    // Gaps found by the code-reading triage of 2026-12-21. Each names the issue that tracks it.
    {
        id: "auth-passkey-dismissed",
        capability:
            "A passkey prompt dismissed at sign-in goes straight on to signing in with a linking code",
        legacy: ["components_mobile/onboard/OnboardModal.svelte:56"],
        desktop: {
            difference: "the old desktop UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
        mobile: {
            difference: "a dismissed prompt stays on Welcome back, where linking is its own choice",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "auth-signup-lands",
        capability: "A new account lands on the page of communities to join",
        legacy: ["components_mobile/onboard/OnboardModal.svelte:87"],
        desktop: {
            difference: "the old desktop UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
        mobile: {
            difference: "a new account lands on Chats, or on a chat with its referrer",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "auth-passkey-explained",
        capability:
            "The sign-in screen says OpenChat uses passkeys, with a link to oc.app to find out more",
        legacy: ["components_mobile/onboard/OnboardModal.svelte:172"],
        desktop: {
            difference: "the old desktop UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
        mobile: {
            difference: "the sign-in screens name passkeys and have no link about them",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "auth-returning-signin-first",
        capability:
            "The sign-in dialog leads with Sign in in a browser that has had an account, and with Create account otherwise",
        legacy: ["components/onboard/ModeSelection.svelte:17"],
        desktop: {
            difference: "the dialog always opens on Sign in, with a link to create an account",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the old mobile UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
    },
    {
        id: "auth-guest-carries-on",
        capability:
            "A guest who presses New group signs in and the new group dialog then opens, not left where they were",
        legacy: [
            "components/home/communities/GroupChatsMenu.svelte:23",
            "components_mobile/home/communities/GroupChatsMenu.svelte:20",
        ],
        desktop: {
            difference: "signing in leaves the guest where they were",
            decided: "Julian 2026-12-22",
        },
        mobile: { missing: "#11015" },
    },
];
