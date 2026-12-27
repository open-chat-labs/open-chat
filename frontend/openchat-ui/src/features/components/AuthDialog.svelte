<!-- Sign in / create account. Methods: passkey (primary), email magic link (sign-in only), Internet Identity, Ethereum,
     Solana and NFID (sign-in only), shown as a grid or a stacked list; the split variant adds a brand panel. `methods`
     narrows the choice; Ethereum and Solana with `wallets` ask which wallet first.
     kind 'link' is the page an email sign-in link opens: it asks for the code shown where the link was requested and
     passes it to onLinkCode.
     Sign-up is a form: username (live availability check), optional recovery email, optional referrer, then Continue.
     The host does the real work: onMethod (passkey, wallets …), onRequestEmailLink and onSignup each return a promise;
     the dialog shows the waiting state until it settles and goes back to the choices if it rejects. The host decides
     when sign-in has succeeded and closes the dialog. With `onLanguage` a menu at its foot picks the app's language
     (by hand, #11036, TODO(design)). Esc and the scrim close it unless `inline`. -->
<script lang="ts" module>
  export type AuthMethod = 'passkey' | 'ii' | 'eth' | 'sol' | 'nfid';
  /** A way to sign in: a method, or the email sign-in link. */
  export type AuthOption = AuthMethod | 'email';

  export interface AuthWallet {
    /** Passed back to onMethod. */
    id: string;
    /** Product name, shown as written. */
    name: string;
    /** Logo image URL. */
    icon?: string;
  }

  /** What became of a sign-in link's code: signed in here, signed in on the page that asked for the link, or not. */
  export type EmailLinkResult = 'signed_in' | 'elsewhere' | 'expired' | 'invalid';

  /** What a host call can reject with to say why it failed, shown in place of the generic failure line. */
  export interface AuthFailure {
    /** Resource key or literal text. */
    reason: string;
  }

  /** What onRequestEmailLink can resolve with. */
  export interface EmailLinkSent {
    /** Code the person enters on the page the link opens; shown with "Check your inbox". */
    code?: string;
  }
  export interface SignupDetails {
    username: string;
    /** Optional recovery email. */
    email?: string;
    /** Handle of the person who referred them. */
    referrer?: string;
    /** User id of the referrer, when the host supplied one. */
    referrerId?: string;
    /**
     * The person agreed to the terms: the form says "By creating an account you agree to the
     * terms and conditions." over Continue, so submitting it is the agreement, and it's always
     * `true`. The host passes it on to the sign-up, as the old forms pass their ticked box.
     */
    termsAccepted: true;
  }

  export interface AuthPerson {
    /** Passed back as SignupDetails.referrerId. */
    userId?: string;
    name: string;
    handle: string;
    /** Avatar background. */
    grad: string;
  }
</script>

<script lang="ts">
  import { modal } from '../../lib/behaviours/modal';
  import { DialogFlow } from '../../lib/behaviours/dialog.svelte';
  import { isCancelled } from '../../lib/behaviours/optimistic.svelte';
  import { useT } from '../../lib/i18n';
  import Translate from '../../lib/components/Translate.svelte';
  import Logo from '../../lib/components/Logo.svelte';
  import CopyButton from '../../lib/components/CopyButton.svelte';
  import PhraseBoxes from '../../lib/components/PhraseBoxes.svelte';
  import { onMount, untrack } from 'svelte';
  import { ReferralLookup } from '../../lib/referralLookup.svelte';

  type Method = AuthMethod;

  const OTHERS: { key: Exclude<Method, 'passkey'>; name: string; short?: string; loginOnly?: boolean; wait: string }[] = [
    // names are product names (or keys, where they carry copy); wait lines are keys
    { key: 'ii', name: 'Internet Identity', short: 'Internet ID', wait: 'ui.authDialog.waitIi' },
    { key: 'eth', name: 'Ethereum', wait: 'ui.authDialog.waitWallet' },
    { key: 'sol', name: 'Solana', wait: 'ui.authDialog.waitWallet' },
    { key: 'nfid', name: 'ui.authDialog.nfidLegacy', short: 'NFID', loginOnly: true, wait: 'ui.authDialog.waitNfid' },
  ];
  const CHECK_MS = 450;

  type Person = AuthPerson;

  interface Props {
    kind?: 'login' | 'signup' | 'link';
    variant?: 'stack' | 'grid' | 'split';
    /** Render in place instead of as a modal. */
    inline?: boolean;
    /** Signing in again to confirm it's the user: titled so, and only as tall as what it offers. Say what for in `reason`. */
    confirming?: boolean;
    /** Subtitle, e.g. why sign-in is needed. Resource key (or literal text). */
    reason?: string;
    /** People a new user can name as their referrer (searched by name or handle). */
    referrers?: Person[];
    /** Search referrers on the server; replaces the local `referrers` filter when given. */
    searchReferrers?: (query: string) => Promise<Person[]>;
    /** Who an invite link's referral code (its `ref`) names, if anyone. With it, sign-up offers to paste an invite link
     *  in place of searching. */
    resolveReferrer?: (code: string) => Promise<Person | undefined>;
    /** Sign-up: whether a well-formed username is free. Without it no availability is shown (the host checks on signup). */
    checkUsername?: (username: string) => boolean | Promise<boolean>;
    /** Terms and conditions page; without it the words aren't a link. */
    termsUrl?: string;
    /** The ways to sign in on offer, all of them without it; the other methods are listed in this order. Sign-up's
     *  form is the same either way. */
    methods?: AuthOption[];
    /** Prefills the sign-in email field (e.g. the address last used). */
    email?: string;
    /** Prefills sign-up's referrer (e.g. from a referral link); applied again whenever the host passes a new one. */
    referrer?: AuthPerson;
    /** Wallets to pick from for Ethereum / Solana. With a list, the method asks which wallet and passes its id to onMethod.
     *  A function loads the list when the method is picked (waiting meanwhile; reject to go back). */
    wallets?: Partial<Record<'eth' | 'sol', AuthWallet[] | (() => Promise<AuthWallet[]>)>>;
    /** Whether "Create an account" is on offer from sign-in: sign-up's form makes a passkey, so a host without one on
     *  offer turns it off (someone new signs in another way, and the host then opens the form with `kind`). */
    passkeySignup?: boolean;
    onClose?: () => void;
    /** Start sign-in / sign-up with a method (passkey prompt, wallet, II window). Waits until it settles; reject to go back
     *  (with CANCELLED when the person gave it up, e.g. dismissed the passkey prompt: nothing is said). */
    onMethod?: (method: AuthMethod, kind: 'login' | 'signup', wallet?: string) => Promise<unknown> | void;
    /** Sign in with the account's recovery phrase, 12 words (by hand, #11407, TODO(design)). Without it none is offered;
     *  with it and no `methods`, it's the only way. Waits and rejects as onMethod does. */
    onRecoveryPhrase?: (phrase: string) => Promise<unknown>;
    /** Send a sign-in link to this address. The dialog shows "Check your inbox" once it resolves (with the code, when it
     *  resolves with one); also used to resend. */
    onRequestEmailLink?: (email: string) => Promise<EmailLinkSent | void> | void;
    /** The person left "Check your inbox" (Back, close, switching mode), or the host closed or turned the dialog
     *  meanwhile: stop waiting for that link. */
    onCancelEmailLink?: () => void;
    /** kind 'link': check the code typed on the link's page. 'signed_in' leaves closing to the host; reject reads as
     *  'invalid'. */
    onLinkCode?: (code: string) => Promise<EmailLinkResult>;
    /** Create the account from the form. Waits until it settles; reject to stay on the form (with CANCELLED when the
     *  person gave it up, e.g. dismissed the passkey prompt: the form comes back with nothing said). */
    onSignup?: (details: SignupDetails) => Promise<unknown> | void;
    /** The interface's languages, each its code and its own name, for the language menu (with onLanguage). */
    languages?: { code: string; name: string }[];
    /** The code of the language in use. */
    language?: string;
    /** A language was picked. What's typed so far stays. Without it there's no menu. */
    onLanguage?: (code: string) => void;
  }

  let {
    kind = 'login',
    variant = 'grid',
    inline = false,
    confirming = false,
    reason = '',
    referrers = [],
    searchReferrers,
    resolveReferrer,
    checkUsername,
    termsUrl,
    methods,
    email: initialEmail = '',
    referrer: initialReferrer,
    wallets,
    passkeySignup = true,
    onClose,
    onMethod,
    onRecoveryPhrase,
    onRequestEmailLink,
    onCancelEmailLink,
    onLinkCode,
    onSignup,
    languages = [],
    language = '',
    onLanguage,
  }: Props = $props();
  const t = useT();

  // switching between sign-in and sign-up sticks until the host changes `kind` (below)
  let mode = $state(untrack(() => kind));
  let step = $state<'methods' | 'wallets' | 'sent' | 'phrase'>('methods');
  // the method whose wallets are listed
  let walletsFor = $state<'eth' | 'sol' | null>(null);
  // the code that goes with the sent link
  let sentCode = $state<string | undefined>(undefined);
  let waiting = $state<Method | 'email' | 'signup' | 'code' | 'phrase' | null>(null);
  // the wallet whose sign-in is under way (its option spins)
  let pickedWallet = $state<string | null>(null);
  // a newer action (or Back / switching mode) makes an older pending one stale
  let run = 0;
  let email = $state(untrack(() => initialEmail));
  // sign-up's optional recovery email
  let recovery = $state('');
  let username = $state('');
  // free: available; taken; error: the check itself failed
  let checked = $state<{ name: string; state: 'free' | 'taken' | 'error' } | null>(null);
  // the last host action that failed (shown under the form / methods)
  let failed = $state<Method | 'email' | 'signup' | 'code' | 'phrase' | null>(null);
  // the recovery phrase as it's typed: only here, and gone once it's left or has signed in
  let phrase = $state('');
  // why it failed, when the host said (AuthFailure)
  let failReason = $state<string | undefined>(undefined);

  // the host changing `kind` (someone signed in without an account goes on to sign-up) starts that
  // mode from the top, whichever step the old one was on. Only a new value counts: a host that
  // spreads its props reads `kind` again whenever any of them changes.
  let shownKind = untrack(() => kind);
  $effect.pre(() => {
    const next = kind;
    untrack(() => {
      if (next === shownKind) return;
      shownKind = next;
      if (step === 'sent') onCancelEmailLink?.();
      mode = next;
      step = 'methods';
      walletsFor = null;
      failed = null;
    });
  });
  // kind 'link': the typed code, and what the host made of it
  let linkCode = $state('');
  let linkResult = $state<EmailLinkResult | null>(null);
  let remoteResults = $state<Person[] | null>(null);
  let searchTimer: ReturnType<typeof setTimeout> | undefined;
  let searchRun = 0;
  let refQuery = $state('');
  let referrer = $state<Person | null>(null);
  // the referrer is the one the host passed (the invite link this browser came in on), not one picked here
  let referrerFromLink = $state(false);
  // once the person has picked or removed a referrer, one the host passes late doesn't undo it
  let referrerEdited = false;
  $effect(() => {
    const given = initialReferrer;
    untrack(() => {
      if (referrerEdited) return;
      referrer = given ?? null;
      referrerFromLink = !!given;
      // a referrer from the host replaces the field: whatever was typed or pasted there goes, a lookup with it
      if (given) clearRefField();
    });
  });

  function pickReferrer(person: Person | null) {
    referrerEdited = true;
    referrer = person;
    referrerFromLink = false;
    if (person) clearRefField();
  }

  // the field a referrer replaces starts empty (search mode) if the referrer is removed again: a link left in it would
  // never be looked up, and the sign-up would go out without the referral it names
  function clearRefField() {
    refQuery = '';
    refPaste = false;
    refLink.reset();
  }

  // the referrer field takes a search, or (with resolveReferrer) a pasted invite link, which Continue waits on
  let refPaste = $state(false);
  const refLink = new ReferralLookup<Person>(
    () => resolveReferrer,
    (person) => pickReferrer(person),
    { settleMs: CHECK_MS },
  );

  function toggleRefMode() {
    refPaste = !refPaste;
    refQuery = '';
    refLink.reset();
  }

  let checkTimer: ReturnType<typeof setTimeout> | undefined;

  const signup = $derived(mode === 'signup');
  const link = $derived(mode === 'link');
  const view = $derived(
    link ? (linkResult === 'elsewhere' || linkResult === 'signed_in' ? 'linked' : 'code') : signup && step === 'methods' ? 'form' : step === 'methods' && onRecoveryPhrase && methods?.length === 0 ? 'phrase' : step,
  );
  const codeOk = $derived(/^[0-9]{3}$/.test(linkCode));
  const withMethod = (name: string) => t(signup ? 'ui.authDialog.continueWith' : 'ui.authDialog.signInWith', { name: t(name) });
  const wellFormed = $derived(/^[A-Za-z0-9_]{5,20}$/.test(username));
  const known = $derived(wellFormed && checked?.name === username.toLowerCase() ? checked : null);
  const taken = $derived(known?.state === 'taken');
  const checkFailed = $derived(known?.state === 'error');
  // without a checker any well-formed name can be submitted; the host decides
  const free = $derived(checkUsername ? known?.state === 'free' : wellFormed);
  const badChars = $derived(!!username && /[^A-Za-z0-9_]/.test(username));
  const userMsg = $derived(badChars ? t('ui.authDialog.onlyLetters') : username && username.length < 5 ? t('ui.authDialog.atLeast5') : '');
  const isEmail = (value: string) => /^\S+@\S+\.\S+$/.test(value);
  const emailOk = $derived(isEmail(email));
  // sign-up's recovery email is optional, but a malformed one blocks Continue instead of being dropped
  const recoveryBad = $derived(!!recovery.trim() && !isEmail(recovery));
  const results = $derived.by(() => {
    const q = refQuery.trim().toLowerCase();
    if (!q || refPaste) return [];
    if (searchReferrers) return (remoteResults ?? []).slice(0, 4);
    return referrers.filter((p) => p.name.toLowerCase().includes(q) || p.handle.includes(q)).slice(0, 4);
  });

  // server-side referrer search, debounced; only the latest query's answer is kept
  $effect(() => {
    const q = refPaste ? '' : refQuery.trim();
    if (!searchReferrers) return;
    untrack(() => {
      clearTimeout(searchTimer);
      remoteResults = null;
      if (!q) return;
      const mine = ++searchRun;
      searchTimer = setTimeout(async () => {
        try {
          const found = await searchReferrers(q);
          if (mine === searchRun) remoteResults = found;
        } catch {
          if (mine === searchRun) remoteResults = [];
        }
      }, CHECK_MS);
    });
  });
  const waitText = $derived(
    !waiting || waiting === 'email' || waiting === 'signup' || waiting === 'code' || waiting === 'phrase'
      ? ''
      : t(waiting === 'passkey' ? (signup ? 'ui.authDialog.waitPasskeyCreate' : 'ui.authDialog.waitPasskeyChoose') : OTHERS.find((o) => o.key === waiting)!.wait),
  );
  const offered = (o: AuthOption) => !methods || methods.includes(o);
  const others = $derived(
    (methods ? methods.flatMap((m) => OTHERS.filter((o) => o.key === m)) : OTHERS).filter((o) => !(signup && o.loginOnly)),
  );
  // a list the host loads when its method is picked
  let loadedWallets = $state<AuthWallet[]>([]);
  const walletList = $derived.by(() => {
    if (!walletsFor) return [];
    const given = wallets?.[walletsFor];
    return Array.isArray(given) ? given : loadedWallets;
  });

  function close() {
    run++;
    if (step === 'sent') {
      onCancelEmailLink?.();
      // so unmounting doesn't stop the same link again
      step = 'methods';
    }
    onClose?.();
  }

  // one host call at a time (the shared dialog contract); switching mode and Back wait for it too, so nothing can
  // start a second sign-up / method / link request while one is pending. `waiting` says which call it is.
  const flow = new DialogFlow({ exitMs: 0 });

  // runs a host action with `what` as the waiting state; ok when it succeeded and is still current
  async function attempt<T>(what: NonNullable<typeof waiting>, action: () => Promise<T> | T): Promise<{ ok: true; value: T } | { ok: false }> {
    if (flow.busy) return { ok: false };
    const mine = ++run;
    waiting = what;
    failed = null;
    failReason = undefined;
    let reason: string | undefined;
    // the person gave it up (CANCELLED, lib/behaviours/optimistic): back where they were, with nothing said
    let cancelled = false;
    const result = await flow.run(async () => {
      try {
        return await action();
      } catch (e) {
        cancelled = isCancelled(e);
        const given = (e as Partial<AuthFailure> | null)?.reason;
        reason = typeof given === 'string' && given ? given : undefined;
        throw e;
      }
    });
    // nothing else can have started meanwhile, so the waiting state always ends here
    waiting = null;
    // closed (or unmounted) meanwhile: the result is stale
    if (mine !== run) return { ok: false };
    if (!result.ok && !cancelled) {
      failed = what;
      failReason = reason;
    }
    return result;
  }

  async function pick(m: Method) {
    if (flow.busy || !onMethod) return;
    const given = m === 'eth' || m === 'sol' ? wallets?.[m] : undefined;
    if (typeof given === 'function') {
      const loaded = await attempt(m, given);
      if (!loaded.ok) return;
      if (loaded.value.length) {
        loadedWallets = loaded.value;
        walletsFor = m as 'eth' | 'sol';
        step = 'wallets';
        return;
      }
    } else if (given?.length) {
      walletsFor = m as 'eth' | 'sol';
      step = 'wallets';
      failed = null;
      return;
    }
    attempt(m, () => onMethod(m, signup ? 'signup' : 'login'));
  }

  function pickWallet(wallet: AuthWallet) {
    const m = walletsFor;
    if (!m || !onMethod || flow.busy) return;
    pickedWallet = wallet.id;
    attempt(m, () => onMethod(m, signup ? 'signup' : 'login', wallet.id));
  }

  let phraseBoxes = $state<ReturnType<typeof PhraseBoxes>>();
  $effect(() => {
    const boxes = phraseBoxes;
    untrack(() => boxes?.focus());
  });
  const phraseOk = $derived(phrase.trim().split(/\s+/).length === 12);

  async function submitPhrase() {
    if (!phraseOk || !onRecoveryPhrase) return;
    const result = await attempt('phrase', () => onRecoveryPhrase(phrase));
    if (result.ok) phrase = '';
  }

  async function requestLink() {
    if (!emailOk || !onRequestEmailLink) return;
    const result = await attempt('email', () => onRequestEmailLink(email));
    if (result.ok) {
      const code = (result.value as EmailLinkSent | undefined)?.code;
      sentCode = typeof code === 'string' && code ? code : undefined;
      step = 'sent';
    }
  }

  // sending the form, under "By creating an account you agree to the terms", is the agreement
  function submitSignup() {
    if (!free || recoveryBad || refLink.pending || !onSignup) return;
    attempt('signup', () =>
      onSignup({ username, email: isEmail(recovery) ? recovery.trim() : undefined, referrer: referrer?.handle, referrerId: referrer?.userId, termsAccepted: true }),
    );
  }

  async function submitCode() {
    if (!codeOk || !onLinkCode) return;
    linkResult = null;
    const code = linkCode;
    const result = await attempt('code', () => onLinkCode(code));
    if (result.ok) linkResult = result.value;
    else if (failed === 'code') linkResult = 'invalid';
  }

  function typedCode(value: string) {
    linkCode = value;
    linkResult = null;
    failed = null;
    // three digits are the whole code, so it goes as soon as it's typed
    if (/^[0-9]{3}$/.test(value)) submitCode();
  }

  function typedUsername(value: string) {
    username = value;
    checked = null;
    clearTimeout(checkTimer);
    if (!checkUsername || !/^[A-Za-z0-9_]{5,20}$/.test(value)) return;
    const check = checkUsername;
    checkTimer = setTimeout(async () => {
      const name = value.toLowerCase();
      let state: 'free' | 'taken' | 'error';
      try {
        state = (await check(name)) ? 'free' : 'taken';
      } catch {
        state = 'error';
      }
      if (username.toLowerCase() === name) checked = { name, state };
    }, CHECK_MS);
  }

  function switchMode() {
    if (flow.busy) return;
    if (step === 'sent') onCancelEmailLink?.();
    mode = signup ? 'login' : 'signup';
    step = 'methods';
    walletsFor = null;
    failed = null;
  }

  function backToMethods() {
    if (flow.busy) return;
    if (step === 'sent') onCancelEmailLink?.();
    step = 'methods';
    walletsFor = null;
    failed = null;
    phrase = '';
  }

  onMount(() => {
    return () => {
      // unmounted on "Check your inbox" (the host closed it): stop waiting for that link
      if (step === 'sent') onCancelEmailLink?.();
      run++;
      searchRun++;
      flow.destroy();
      clearTimeout(checkTimer);
      clearTimeout(searchTimer);
      refLink.stop();
    };
  });
</script>

<!-- a host call this button started is under way: Button's busy spinner, in the button's colour, in place of its icon -->
{#snippet spinner(size: number)}
  <svg class="spin" width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3" opacity="0.25" />
    <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-dasharray="17.6 62.8" />
  </svg>
{/snippet}

<div class="backdrop" class:inline>
  {#if !inline}<div class="scrim" onclick={close} aria-hidden="true"></div>{/if}
  <div class="card {variant}" class:signup class:confirming role="dialog" aria-modal={inline ? undefined : 'true'} aria-labelledby="oc-auth-title" use:modal={inline ? undefined : close}>
    {#if variant === 'split'}
      <div class="brand">
        <Logo size={56} />
        <div class="brand-copy">
          <span class="brand-title">{t('ui.authDialog.brandTitle')}</span>
          <span class="brand-sub">{t('ui.authDialog.brandSub')}</span>
        </div>
      </div>
    {/if}
    <div class="column">
      <div class="head">
        {#if variant !== 'split'}<Logo size={48} />{/if}
        <div class="head-text">
          <h2 id="oc-auth-title">{t(link ? 'ui.authDialog.linkTitle' : signup ? 'ui.authDialog.createAccountTitle' : confirming ? 'ui.authDialog.confirmTitle' : 'ui.authDialog.signInTitle')}</h2>
          <span class="sub">{t(reason || (link ? 'ui.authDialog.linkReason' : 'ui.authDialog.defaultReason'))}</span>
        </div>
        {#if step !== 'methods'}
          <button
            class="head-button"
            onclick={backToMethods}
            disabled={flow.busy}
            aria-label={t('ui.common.back')}><span class="head-icon back"></span></button
          >
        {/if}
        <button class="head-button" onclick={close} aria-label={t('ui.common.close')}><span class="head-icon close"></span></button>
      </div>

      {#if view === 'methods'}
        <div class="methods">
          {#if offered('passkey')}
            <button class="passkey" class:busy={waiting === 'passkey'} style:opacity={waiting && waiting !== 'passkey' ? 0.45 : 1} onclick={() => pick('passkey')} disabled={!!waiting} aria-busy={waiting === 'passkey'}
              >{#if waiting === 'passkey'}{@render spinner(20)}{:else}<span class="method-icon" style:mask="var(--icon-passkey) center/contain no-repeat"></span>{/if}<span class="method-label">{t(signup ? 'ui.authDialog.createPasskey' : 'ui.authDialog.signInPasskey')}</span></button
            >
          {/if}
          {#if !signup && offered('email')}
            {#if offered('passkey')}<div class="or"><span class="rule"></span>{t('ui.authDialog.or')}<span class="rule"></span></div>{/if}
            <form
              class="email"
              class:sending={waiting === 'email'}
              style:opacity={waiting && waiting !== 'email' ? 0.45 : 1}
              onsubmit={(e) => {
                e.preventDefault();
                requestLink();
              }}
            >
              <span class="email-icon"></span>
              <input data-auth-input="" type="email" bind:value={email} placeholder={t('ui.authDialog.emailPlaceholder')} aria-label={t('ui.authDialog.emailAddress')} disabled={!!waiting} />
              <button class="send" class:ready={emailOk} class:busy={waiting === 'email'} type="submit" aria-label={t('ui.authDialog.sendLink')} disabled={!emailOk || !!waiting} aria-busy={waiting === 'email'}
                >{#if waiting === 'email'}{@render spinner(17)}{:else}<span class="send-icon"></span>{/if}</button
              >
            </form>
          {/if}
          {#if variant === 'grid' && others.length}
            {#if offered('passkey') || (!signup && offered('email'))}
              <span class="more">{t(signup ? 'ui.authDialog.orContinueWith' : 'ui.authDialog.moreWays')}</span>
            {/if}
            <div class="tiles">
              {#each others as m}
                <button class="tile" class:busy={waiting === m.key} style:opacity={waiting && waiting !== m.key ? 0.45 : 1} onclick={() => pick(m.key)} disabled={!!waiting} aria-busy={waiting === m.key} title={withMethod(m.name)}
                  >{#if waiting === m.key}{@render spinner(22)}{:else}<span class="tile-icon" style:mask="var(--icon-{m.key}) center/contain no-repeat"></span>{/if}<span class="tile-label">{t(m.short || m.name)}</span></button
                >
              {/each}
            </div>
          {:else if variant !== 'grid'}
            {#each others as m}
              <button class="option" class:busy={waiting === m.key} style:opacity={waiting && waiting !== m.key ? 0.45 : 1} onclick={() => pick(m.key)} disabled={!!waiting} aria-busy={waiting === m.key}
                >{#if waiting === m.key}{@render spinner(20)}{:else}<span class="method-icon" style:mask="var(--icon-{m.key}) center/contain no-repeat"></span>{/if}<span class="method-label">{withMethod(m.name)}</span></button
              >
            {/each}
          {/if}
          {#if onRecoveryPhrase && !signup}
            <!-- TODO(design): the design has no recovery phrase on desktop -->
            <button class="link" onclick={() => ((step = 'phrase'), (failed = null))} disabled={!!waiting}>{t('ui.recoveryPhrase.use')}</button>
          {/if}
          {#if waiting}
            <span class="wait" role="status">{waitText}…</span>
          {:else if failed && failed !== 'signup'}
            <span class="wait failed" role="alert">{t(failReason ?? (failed === 'email' ? 'ui.authDialog.linkFailed' : 'ui.authDialog.methodFailed'))}</span>
          {/if}
        </div>
      {/if}

      {#if view === 'wallets'}
        <div class="methods">
          <span class="wallets-title">{t('ui.authDialog.chooseWallet', { name: walletsFor === 'sol' ? 'Solana' : 'Ethereum' })}</span>
          {#each walletList as w (w.id)}
            {@const busy = !!waiting && waiting === walletsFor && pickedWallet === w.id}
            <button class="option" class:busy style:opacity={waiting && !busy ? 0.45 : 1} onclick={() => pickWallet(w)} disabled={!!waiting} aria-busy={busy}
              >{#if busy}{@render spinner(20)}{:else if w.icon}<img class="wallet-icon" src={w.icon} alt="" />{:else}<span class="method-icon" style:mask="var(--icon-{walletsFor}) center/contain no-repeat"></span>{/if}<span
                class="method-label">{w.name}</span
              ></button
            >
          {/each}
          {#if waiting}
            <span class="wait" role="status">{waitText}…</span>
          {:else if failed}
            <span class="wait failed" role="alert">{t(failReason ?? 'ui.authDialog.methodFailed')}</span>
          {/if}
        </div>
      {/if}

      {#if view === 'phrase'}
        <form
          class="phrase"
          onsubmit={(e) => {
            e.preventDefault();
            submitPhrase();
          }}
        >
          <span class="wallets-title">{t('ui.recoveryPhrase.recoverSub')}</span>
          <PhraseBoxes
            bind:this={phraseBoxes}
            bind:value={phrase}
            label="ui.recoveryPhrase.name"
            disabled={!!waiting}
            onEdit={() => (failed = null)}
            onSubmit={submitPhrase}
          />
          <span class="phrase-hint">{t('ui.recoveryPhrase.paste')}</span>
          {#if failed}<span class="wait failed" role="alert">{t(failReason ?? 'ui.authDialog.methodFailed')}</span>{/if}
          <button class="continue" class:ready={phraseOk} class:busy={waiting === 'phrase'} type="submit" disabled={!phraseOk || !!waiting} aria-busy={waiting === 'phrase'}
            >{#if waiting === 'phrase'}{@render spinner(16)}{/if}{t('ui.common.continue')}</button
          >
        </form>
      {/if}

      {#if view === 'sent'}
        <div class="sent">
          <span class="sent-tile"><span class="sent-icon"></span></span>
          <span class="sent-title">{t('ui.authDialog.checkInbox')}</span>
          <span class="sent-text"><Translate key={sentCode ? 'ui.authDialog.sentWithCode' : 'ui.authDialog.sent'}>{#snippet address()}<span class="sent-email">{email}</span>{/snippet}</Translate></span>
          {#if sentCode}
            <span class="sent-code"><span class="code" aria-label={t('ui.authDialog.code')}>{sentCode}</span><CopyButton value={sentCode} /></span>
          {/if}
          <button class="link" onclick={requestLink} disabled={!!waiting}>{t(waiting === 'email' ? 'ui.authDialog.sending' : 'ui.authDialog.resendLink')}</button>
          {#if failed === 'email'}
            <!-- a resend that failed: the link sent before still works -->
            <span class="wait failed" role="alert">{t(failReason ?? 'ui.authDialog.linkFailed')}</span>
          {/if}
        </div>
      {/if}

      {#if view === 'form'}
        <form
          class="form"
          onsubmit={(e) => {
            e.preventDefault();
            submitSignup();
          }}
        >
          <label class="field-group">
            <span class="field-label"><span>{t('ui.authDialog.username')}</span><span class="field-note">{t('ui.authDialog.usernameNote')}</span></span>
            <span class="field" class:bad={taken || badChars} class:good={free}>
              <input data-auth-input="" value={username} oninput={(e) => typedUsername(e.currentTarget.value)} placeholder={t('ui.authDialog.usernamePlaceholder')} maxlength="20" autocomplete="username" />
              {#if wellFormed && checkUsername}
                <span class="chip" class:taken={taken || checkFailed} class:free role="status"
                  ><span class="chip-icon" style:mask="var(--icon-{taken || checkFailed ? 'close' : free ? 'check' : 'more'}) center/contain no-repeat"></span>{t(
                    taken ? 'ui.authDialog.taken' : checkFailed ? 'ui.authDialog.checkFailed' : free ? 'ui.authDialog.available' : 'ui.authDialog.checking',
                  )}</span
                >
              {/if}
              <span class="left">{20 - username.length}</span>
            </span>
            {#if userMsg}
              <span class="user-msg" class:bad={badChars}>{userMsg}</span>
            {/if}
          </label>
          <label class="field-group spaced">
            <span class="field-label"><span>{t('ui.authDialog.email')}</span><span class="field-note">{t('ui.authDialog.emailNote')}</span></span>
            <span class="field" class:bad={recoveryBad}><input data-auth-input="" type="email" bind:value={recovery} placeholder={t('ui.authDialog.emailExample')} autocomplete="email" /></span>
            {#if recoveryBad}<span class="user-msg bad">{t('ui.authDialog.emailInvalid')}</span>{/if}
          </label>
          <div class="referral">
            <span class="field-label">{t(referrerFromLink && referrer ? 'ui.authDialog.invitedBy' : 'ui.authDialog.referredQuestion')}</span>
            {#if referrer}
              <span class="field picked">
                <span class="face" style:background={referrer.grad}></span>
                <span class="who">{referrer.name}<span class="field-note">@{referrer.handle}</span></span>
                <button class="clear" type="button" onclick={() => pickReferrer(null)} aria-label={t('ui.authDialog.removeReferrer')}><span class="head-icon close small"></span></button>
              </span>
            {:else}
              <span class="field" class:bad={refLink.problem !== null}>
                <span class="search-icon" class:link-glyph={refPaste}></span>
                {#if refPaste}
                  <input data-auth-input="" value={refQuery} oninput={(e) => {
                      refQuery = e.currentTarget.value;
                      refLink.input(refQuery, e instanceof InputEvent && e.inputType === 'insertFromPaste');
                    }} placeholder={t('ui.authDialog.referrerPaste')} aria-label={t('ui.authDialog.referrer')} />
                {:else}
                  <input data-auth-input="" bind:value={refQuery} placeholder={t('ui.authDialog.referrerSearch')} aria-label={t('ui.authDialog.referrer')} />
                {/if}
              </span>
              {#if resolveReferrer}
                <!-- while a link is looked up, Continue waits: the hint says why (and "Search people" gives up on it) -->
                <span class="ref-hint" class:bad={refLink.problem !== null} aria-live="polite"
                  ><span
                    >{t(
                      refLink.pending
                        ? 'ui.authDialog.checkingLink'
                        : refLink.problem === 'no_referrer'
                          ? 'ui.authDialog.linkHasNoReferrer'
                          : refLink.problem === 'unknown'
                            ? 'ui.authDialog.linkReferrerUnknown'
                            : refPaste
                              ? 'ui.authDialog.haveName'
                              : 'ui.authDialog.haveLink',
                    )}</span
                  ><button class="ref-mode" type="button" onclick={toggleRefMode}>{t(refPaste ? 'ui.authDialog.searchPeople' : 'ui.authDialog.pasteLink')}</button></span
                >
              {/if}
            {/if}
            {#if referrerFromLink && referrer}<span class="ref-hint">{t('ui.authDialog.fromInviteLink')}</span>{/if}
            {#if results.length}
              <div class="results" role="listbox">
                {#each results as person}
                  <button
                    class="result"
                    type="button"
                    onclick={() => {
                      pickReferrer(person);
                      refQuery = '';
                    }}
                    role="option"
                    aria-selected="false"><span class="face" style:background={person.grad}></span><span class="who">{person.name}<span class="field-note">@{person.handle}</span></span></button
                  >
                {/each}
              </div>
            {/if}
          </div>
          <div class="submit-row">
            <span class="terms"
              ><Translate key="ui.authDialog.termsNotice"
                >{#snippet link()}{#if termsUrl}<a href={termsUrl} target="_blank" rel="noopener">{t('ui.authDialog.termsLink')}</a>{:else}{t('ui.authDialog.termsLink')}{/if}{/snippet}</Translate
              >{#if failed === 'signup'}<span class="signup-error" role="alert">{t(failReason ?? 'ui.authDialog.signupFailed')}</span>{/if}</span
            >
            <!-- creating the account keeps Continue's ready look, with a spinner, as a busy Button does -->
            <button
              class="continue"
              class:ready={(free && !recoveryBad && !refLink.pending && !waiting) || waiting === 'signup'}
              class:busy={waiting === 'signup'}
              type="submit"
              disabled={!free || recoveryBad || refLink.pending || !!waiting}
              aria-busy={waiting === 'signup'}>{#if waiting === 'signup'}{@render spinner(16)}{/if}{t(waiting === 'signup' ? 'ui.authDialog.creating' : 'ui.common.continue')}</button
            >
            <!-- the label change on a focused, disabled button isn't read out, so it's said here too -->
            <span class="announce" role="status">{waiting === 'signup' ? t('ui.authDialog.creating') : ''}</span>
          </div>
        </form>
      {/if}

      {#if view === 'code'}
        <div class="methods">
          <form
            class="email"
            class:sending={waiting === 'code'}
            style:opacity={waiting && waiting !== 'code' ? 0.45 : 1}
            onsubmit={(e) => {
              e.preventDefault();
              submitCode();
            }}
          >
            <input
              data-auth-input=""
              class="code-input"
              value={linkCode}
              oninput={(e) => typedCode(e.currentTarget.value)}
              inputmode="numeric"
              autocomplete="one-time-code"
              maxlength="3"
              placeholder={t('ui.authDialog.codePlaceholder')}
              aria-label={t('ui.authDialog.code')}
              disabled={!!waiting}
            />
            <button class="send" class:ready={codeOk} class:busy={waiting === 'code'} type="submit" aria-label={t('ui.common.continue')} disabled={!codeOk || !!waiting} aria-busy={waiting === 'code'}
              >{#if waiting === 'code'}{@render spinner(17)}{:else}<span class="send-icon"></span>{/if}</button
            >
          </form>
          {#if waiting}
            <span class="wait" role="status">{t('ui.authDialog.checkingCode')}…</span>
          {:else if linkResult === 'expired' || linkResult === 'invalid'}
            <span class="wait failed" role="alert">{t(linkResult === 'expired' ? 'ui.authDialog.linkExpired' : 'ui.authDialog.linkInvalid')}</span>
          {/if}
        </div>
      {/if}
      {#if view === 'linked'}
        <div class="sent" role="status">
          <span class="sent-tile"><span class="sent-icon linked"></span></span>
          <span class="sent-title">{t(linkResult === 'elsewhere' ? 'ui.authDialog.linkedElsewhereTitle' : 'ui.authDialog.linkedTitle')}</span>
          {#if linkResult === 'elsewhere'}<span class="sent-text">{t('ui.authDialog.linkedElsewhere')}</span>{/if}
        </div>
      {/if}
      {#if !link && (signup || passkeySignup)}
        <div class="switch">{t(signup ? 'ui.authDialog.haveAccount' : 'ui.authDialog.newToOpenChat')}<button class="switch-cta" onclick={switchMode} disabled={flow.busy}>{t(signup ? 'ui.authDialog.signIn' : 'ui.authDialog.createAnAccount')}</button></div>
      {/if}
      {#if onLanguage && languages.length}
        <!-- TODO(design): the design has no language menu here; the browser's own menu of the host's languages -->
        <label class="language">
          <span class="language-icon"></span>
          <select value={language} aria-label={t('ui.authDialog.language')} onchange={(e) => onLanguage(e.currentTarget.value)}>
            {#each languages as l (l.code)}<option value={l.code}>{l.name}</option>{/each}
          </select>
        </label>
      {/if}
    </div>
  </div>
</div>

<style lang="scss">
  @use '../../lib/styles/mixins' as *;

  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 200;
    display: flex;
    padding: 24px;
    overflow-y: auto;
    background: var(--scrim);
    backdrop-filter: blur(6px);
  }

  .backdrop.inline {
    position: relative;
    inset: auto;
    z-index: auto;
    justify-content: center;
    padding: 0;
    overflow-y: visible;
    background: none;
    backdrop-filter: none;
  }

  /* catches presses around the card; the backdrop paints the dim */
  .scrim {
    position: fixed;
    inset: 0;
  }

  .card {
    position: relative;
    width: 100%;
    max-width: 460px;
    margin: auto;
    min-height: 0;
    max-height: none;
    overflow: visible;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    box-sizing: border-box;
    border-radius: var(--radius-xl);
    background: var(--surface-1);
    box-shadow:
      inset 0 0 0 1px var(--line-2),
      0 24px 64px rgba(0, 0, 0, 0.45);
    text-align: left;
    animation: auth-rise 240ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
  }

  .card.grid {
    max-width: 540px;
    min-height: 548px;
  }

  .card.confirming {
    min-height: 0;
  }

  .card.split {
    max-width: 820px;
    grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
  }

  .brand {
    position: relative;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 32px;
    padding: 32px;
    overflow: hidden;
    border-radius: var(--radius-xl) 0 0 var(--radius-xl);
    background:
      radial-gradient(ellipse 90% 70% at 20% 0%, color-mix(in oklch, var(--accent) 26%, transparent), transparent 70%),
      radial-gradient(ellipse 70% 60% at 100% 100%, rgba(106, 43, 255, 0.22), transparent 70%),
      var(--surface-0);
    box-shadow: inset -1px 0 0 var(--line-1);
  }


  .brand-copy {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .brand-title {
    font: 800 text-size(30px) / 1.08 var(--font-sans);
    letter-spacing: -0.035em;
    color: var(--ink);
    text-wrap: balance;
  }

  .brand-sub {
    font: var(--weight-regular) var(--text-md) / 1.5 var(--font-sans);
    color: var(--ink-2);
    text-wrap: pretty;
  }

  .column {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 24px;
    padding: 28px;
  }

  .grid .column {
    gap: 32px;
  }

  .head {
    display: flex;
    align-items: center;
    gap: 14px;
  }


  .head-text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  h2 {
    margin: 0;
    font: var(--weight-bold) var(--text-xl) / 1.2 var(--font-sans);
    letter-spacing: -0.015em;
    color: var(--ink);
  }

  .sub {
    font: var(--weight-regular) var(--text-md) / 1.4 var(--font-sans);
    color: var(--ink-3);
    text-wrap: pretty;
  }

  button {
    padding: 0;
    border: 0;
    cursor: pointer;
  }

  .head-button,
  .clear {
    flex: none;
    align-self: flex-start;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    border-radius: var(--radius-md);
    background: transparent;
    color: var(--ink-3);
  }

  .head-button:hover,
  .clear:hover {
    background: var(--overlay-1);
    color: var(--ink);
  }

  .head-icon {
    width: 16px;
    height: 16px;
    background: currentColor;
  }

  .head-icon.back {
    width: 18px;
    height: 18px;
    mask: var(--icon-back) center/contain no-repeat;
  }

  .head-icon.close {
    mask: var(--icon-close) center/contain no-repeat;
  }

  .head-icon.small {
    width: 14px;
    height: 14px;
  }

  .methods {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .grid .methods {
    gap: 20px;
  }

  .grid.signup .methods {
    gap: 14px;
  }

  .passkey,
  .option {
    display: flex;
    align-items: center;
    gap: 12px;
    height: 52px;
    padding: 0 16px;
    border-radius: var(--radius-lg);
  }

  .passkey {
    background: var(--accent);
    color: var(--on-accent);
  }

  .grid:not(.signup) .passkey {
    margin-top: 16px;
  }

  .passkey:hover {
    filter: brightness(1.06);
  }

  .option,
  .tile {
    background: var(--overlay-1);
    box-shadow: inset 0 0 0 1px var(--line-2);
    color: var(--ink);
  }

  .option:hover,
  .tile:hover {
    background: var(--overlay-2);
  }

  .method-icon {
    flex: none;
    width: 20px;
    height: 20px;
    background: currentColor;
  }

  .wallet-icon {
    flex: none;
    width: 20px;
    height: 20px;
    object-fit: contain;
  }

  .wallets-title {
    margin-bottom: 4px;
    text-align: center;
    font: var(--weight-medium) var(--text-md) / 1.4 var(--font-sans);
    color: var(--ink-2);
  }

  .method-label {
    flex: 1;
    text-align: center;
    margin-inline-end: 32px;
    font: var(--weight-semibold) var(--text-base) / 1.2 var(--font-sans);
  }

  .or {
    display: flex;
    align-items: center;
    gap: 12px;
    margin: 8px 0;
    font: var(--weight-semibold) var(--text-xs) / 1 var(--font-mono);
    letter-spacing: 0.08em;
    color: var(--ink-4);
  }

  .rule {
    flex: 1;
    height: 1px;
    background: var(--line-1);
  }

  .email {
    display: flex;
    align-items: center;
    gap: 12px;
    height: 52px;
    margin: 0;
    padding: 0 6px 0 16px;
    box-sizing: border-box;
    border-radius: var(--radius-lg);
    background: var(--field);
    box-shadow: inset 0 0 0 1px var(--line-2);
  }

  .email-icon {
    flex: none;
    width: 20px;
    height: 20px;
    background: var(--ink-3);
    mask: var(--icon-mail) center/contain no-repeat;
  }

  input {
    flex: 1;
    min-width: 0;
    height: 100%;
    padding: 0;
    border: 0;
    outline: 0;
    background: transparent;
    font: var(--weight-regular) var(--text-base) / 1 var(--font-sans);
    color: var(--ink);
  }

  .send {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    border-radius: 10px;
    background: var(--overlay-2);
    color: var(--ink-4);
  }

  .send.ready {
    background: var(--accent);
    color: var(--on-accent);
  }

  .send-icon {
    width: 17px;
    height: 17px;
    background: currentColor;
    mask: var(--icon-send) center/contain no-repeat;
  }

  .more {
    margin-top: 16px;
    text-align: center;
    font: var(--weight-semibold) var(--text-xs) / 1 var(--font-mono);
    letter-spacing: 0.08em;
    color: var(--ink-4);
  }

  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(88px, 1fr));
    gap: 8px;
  }

  .tile {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    height: 76px;
    padding: 0 6px;
    border-radius: var(--radius-lg);
  }

  .tile-icon {
    width: 22px;
    height: 22px;
    background: currentColor;
  }

  .tile-label {
    font: var(--weight-medium) var(--text-sm) / 1.15 var(--font-sans);
    text-align: center;
  }

  .wait {
    text-align: center;
    font: var(--weight-regular) var(--text-sm) / 1.4 var(--font-sans);
    color: var(--ink-3);
  }

  .sent {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    padding: 12px 8px;
    text-align: center;
  }

  .sent-tile {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 52px;
    height: 52px;
    border-radius: 16px;
    background: var(--accent-soft);
  }

  .sent-icon {
    width: 24px;
    height: 24px;
    background: var(--accent);
    mask: var(--icon-mail) center/contain no-repeat;
  }

  .sent-icon.linked {
    mask-image: var(--icon-check);
  }

  .code-input:not(:placeholder-shown) {
    letter-spacing: 0.3em;
    font-family: var(--font-mono);
  }

  .sent-title {
    font: var(--weight-semibold) var(--text-lg) / 1.3 var(--font-sans);
    color: var(--ink);
  }

  .sent-text {
    max-width: 320px;
    font: var(--weight-regular) var(--text-md) / 1.5 var(--font-sans);
    color: var(--ink-3);
    text-wrap: pretty;
  }

  .sent-email {
    font-weight: 600;
    color: var(--ink);
  }

  .sent-code {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .code {
    font: var(--weight-semibold) var(--text-2xl) / 1.2 var(--font-mono);
    letter-spacing: 0.12em;
    color: var(--ink);
  }

  .link {
    margin-top: 6px;
    background: transparent;
    font: var(--weight-semibold) var(--text-md) / 1.4 var(--font-sans);
    color: var(--accent);
  }

  .phrase {
    display: flex;
    flex-direction: column;
    gap: 14px;
    margin: 0;
  }

  .phrase-hint {
    font: var(--weight-regular) var(--text-sm) / 1.4 var(--font-sans);
    color: var(--ink-3);
  }

  .phrase .continue {
    align-self: flex-end;
  }

  .form {
    display: flex;
    flex-direction: column;
    gap: 18px;
    margin: 0;
  }

  .field-group {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .field-group.spaced {
    margin: 8px 0;
  }

  .field-label {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 2px 8px;
    padding-left: 2px;
    font: var(--weight-semibold) var(--text-md) / 1.3 var(--font-sans);
    color: var(--ink);
  }

  .field-note {
    font-weight: 400;
    color: var(--ink-4);
  }

  .field {
    display: flex;
    align-items: center;
    gap: 10px;
    height: 48px;
    padding: 0 14px;
    box-sizing: border-box;
    border-radius: var(--radius-md);
    background: var(--field);
    box-shadow: inset 0 0 0 1px var(--line-2);
  }

  .field.good {
    box-shadow: inset 0 0 0 1px color-mix(in oklch, var(--status-online) 60%, transparent);
  }

  .field.bad {
    box-shadow: inset 0 0 0 1px var(--status-error, #f5493d);
  }

  .field.picked {
    padding: 0 8px 0 10px;
  }

  .chip {
    flex: none;
    display: flex;
    align-items: center;
    gap: 5px;
    height: 24px;
    padding: 0 9px;
    border-radius: var(--radius-pill);
    background: var(--overlay-2);
    font: var(--weight-semibold) var(--text-xs) / 1 var(--font-sans);
    color: var(--ink-3);
  }

  .chip.taken {
    background: color-mix(in oklch, var(--status-error, #f5493d) 16%, transparent);
    color: var(--status-error, #f5493d);
  }

  .chip.free {
    background: color-mix(in oklch, var(--status-online) 16%, transparent);
    color: var(--status-online);
  }

  .chip-icon {
    width: 12px;
    height: 12px;
    background: currentColor;
  }

  .left {
    flex: none;
    min-width: 18px;
    text-align: right;
    font: var(--weight-medium) var(--text-sm) / 1 var(--font-mono);
    color: var(--ink-4);
  }

  .user-msg {
    font: var(--weight-regular) var(--text-sm) / 1.3 var(--font-sans);
    color: var(--ink-4);
  }

  .user-msg.bad {
    color: var(--status-error, #f5493d);
  }

  .referral {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .ref-hint {
    display: flex;
    align-items: center;
    gap: 6px;
    font: var(--weight-regular) var(--text-sm) / 1.4 var(--font-sans);
    color: var(--ink-4);
  }

  .ref-hint.bad {
    color: var(--status-error, #f5493d);
  }

  .ref-mode {
    padding: 0;
    border: 0;
    background: none;
    font: var(--weight-semibold) var(--text-sm) / 1.4 var(--font-sans);
    color: var(--accent);
    cursor: pointer;
  }

  .face {
    flex: none;
    width: 28px;
    height: 28px;
    border-radius: 50%;
  }

  .who {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: baseline;
    gap: 6px;
    font: var(--weight-semibold) var(--text-md) / 1.2 var(--font-sans);
    color: var(--ink);
  }

  .clear {
    align-self: auto;
    width: 32px;
    height: 32px;
    border-radius: 8px;
  }

  .search-icon {
    flex: none;
    width: 17px;
    height: 17px;
    background: var(--ink-3);
    mask: var(--icon-search) center/contain no-repeat;
  }

  .search-icon.link-glyph {
    mask: var(--icon-link) center/contain no-repeat;
  }

  .results {
    position: absolute;
    top: calc(100% + 6px);
    inset-inline: 0;
    z-index: 5;
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 6px;
    border-radius: var(--radius-lg);
    background: var(--surface-2);
    box-shadow:
      inset 0 0 0 1px var(--line-2),
      0 16px 40px rgba(0, 0, 0, 0.4);
  }

  .result {
    display: flex;
    align-items: center;
    gap: 10px;
    height: 44px;
    padding: 0 10px;
    border-radius: var(--radius-md);
    background: transparent;
    text-align: left;
  }

  .result:hover {
    background: var(--overlay-1);
  }

  .result .who {
    flex: none;
  }

  .submit-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    flex-wrap: wrap;
    padding-top: 4px;
  }

  .wait.failed,
  .signup-error {
    color: var(--status-danger);
  }

  .signup-error {
    display: block;
    margin-block-start: 4px;
  }

  .terms {
    flex: 1 1 200px;
    font: var(--weight-regular) var(--text-sm) / 1.5 var(--font-sans);
    color: var(--ink-4);
    text-wrap: pretty;
  }

  .terms a {
    color: var(--accent);
  }

  .continue {
    flex: none;
    display: flex;
    align-items: center;
    gap: var(--space-8);
    height: 46px;
    padding: 0 24px;
    border-radius: var(--radius-md);
    background: var(--overlay-2);
    cursor: not-allowed;
    font: var(--weight-semibold) var(--text-base) / 1 var(--font-sans);
    color: var(--ink-4);
  }

  .continue.ready {
    background: var(--accent);
    cursor: pointer;
    color: var(--on-accent);
  }

  .spin {
    flex: none;
    animation: oc-spin 0.9s linear infinite;
  }

  .busy,
  .continue.busy {
    cursor: progress;
  }

  // its own send button is waiting: the rest of the field fades, the button stays at full strength
  .email.sending > :not(.send) {
    opacity: 0.45;
  }

  .announce {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .switch {
    display: flex;
    justify-content: center;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: auto;
    padding-top: 20px;
    border-top: 1px solid var(--line-1);
    font: var(--weight-regular) var(--text-base) / 1.4 var(--font-sans);
    color: var(--ink-2);
  }

  .language {
    align-self: center;
    display: flex;
    align-items: center;
    gap: var(--space-6);
    color: var(--ink-3);
  }

  /* close to the line above, as one foot */
  .switch + .language {
    margin-top: -12px;
  }

  .language-icon {
    flex: none;
    width: 16px;
    height: 16px;
    background: currentColor;
    mask: var(--icon-lang) center/contain no-repeat;
  }

  .language select {
    padding: var(--space-6);
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    font: var(--weight-medium) var(--text-md) / 1.2 var(--font-sans);
    color: inherit;
    cursor: pointer;

    option {
      background: var(--surface-2);
      color: var(--ink);
    }
  }

  .switch-cta {
    background: transparent;
    font: var(--weight-bold) var(--text-base) / 1.4 var(--font-sans);
    color: var(--accent);
    text-underline-offset: 3px;
  }

  .switch-cta:hover {
    text-decoration: underline;
  }
</style>
