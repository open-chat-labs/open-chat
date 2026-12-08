<!-- The composer's "+" → Prize (native plan 08, design notes §3.4), pushed over the group or channel,
     in the design's layout with the web's choices (#10376): the token (its sheet: the tokens held),
     the total prize with its value and 25 / 50 / 75 / Max, the winners (a stepper that can be typed
     into), how long it runs (the web's six lengths as 3 × 2 chips), who can claim (Diamond, Lifetime
     Diamond, and CHIT, streak and account age, each with its value from a sheet; all must be met),
     and, pinned at the bottom, More options (its sheet: an equal split, the people who can't claim)
     over the button, which says what's missing, then "Attach 10 ICP prize". The prize goes into the
     draft and the screen goes back to the chat, where the composer's chip shows it and Send funds it
     (asking for the PIN). From the chip's Edit it opens with what the prize holds. The rules are the
     web's (PrizeForm, logic/prize; logic/builders/prize): what it costs is `prizeCosts`', the
     settings are remembered for the next prize in every tree. Someone who holds no tokens gets a way
     to Receive instead. -->
<script lang="ts">
    import {
        allUsersStore,
        conversionLedgers,
        cryptoBalanceStore,
        cryptoLookup,
        exchangeRatesLookupStore,
        formatTokens,
        lastCryptoSent,
        LEDGER_CANISTER_ICP,
        MAX_PRIZE_EXCLUDED_USERS,
        MAX_PRIZE_WINNERS,
        ONE_DAY,
        validateTokenInput,
        walletConfigStore,
        walletTokensSorted,
        type AttachmentContent,
        type MessageContext,
        type OpenChat,
        type UserSummary,
    } from "@client";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import Field from "@openchat/ui/src/lib/components/Field.svelte";
    import ListSectionLabel from "@openchat/ui/src/lib/components/ListSectionLabel.svelte";
    import { PRIZE_GATE_OPTIONS, type PrizeGatePick } from "@openchat/ui/src/lib/prizeGates";
    import BottomSheet from "@openchat/ui/src/native/BottomSheet.svelte";
    import NativePageHeader from "@openchat/ui/src/native/NativePageHeader.svelte";
    import SettingsSwitch from "@openchat/ui/src/native/SettingsSwitch.svelte";
    import {
        ageDays,
        PRIZE_DURATIONS,
        prizeDurationIndex,
        prizeFundMaximum,
        prizePricing,
        prizeStart,
        stagedPrize,
    } from "@src/logic/builders/prize";
    import { PrizeForm } from "@src/logic/prize/prizeForm.svelte";
    import { walletCatalogue } from "@src/logic/wallet/walletCatalogue.svelte";
    import { panelSettings } from "@src/logic/wallet/walletTokens";
    import { walletCurrency } from "@src/stores/settings";
    import { getContext, onMount, untrack } from "svelte";
    import { _, locale } from "svelte-i18n";
    import { aboveKeyboard, softKeyboard } from "../../aboveKeyboard.svelte";
    import { useOverlay } from "../../shell/overlays.svelte";
    import type { ScreenContext } from "../app/screens";
    import AmountCard from "../wallet/AmountCard.svelte";
    import {
        cleanAmount,
        decimalPoint,
        displayValue,
        quickAmount,
        tokenFace,
        type QuickPick,
    } from "../wallet/flows.adapter";
    import SummaryRows, { type SummaryRow } from "../wallet/SummaryRows.svelte";
    import SupportedTokensSheet from "../wallet/SupportedTokensSheet.svelte";
    import { walletFigures } from "../wallet/wallet.adapter";
    import { builderHost } from "./builderHost";
    import NoTokens from "./NoTokens.svelte";
    import TokenField from "./TokenField.svelte";

    type Props = {
        messageContext: MessageContext;
        context: ScreenContext;
        /** The staged prize the chip's Edit opened it with. */
        editing?: AttachmentContent;
    };

    let { messageContext, context, editing }: Props = $props();

    const client = getContext<OpenChat>("client");
    const overlays = untrack(() => context.overlays);
    // the composer that opened it, told once the prize is attached (its attach panel goes too)
    const host = builderHost();
    const t = (key: string, values?: Record<string, string | number>) => $_(key, { values });

    // the settings last used; a staged prize being edited keeps its own (the web's reading of it)
    const form = new PrizeForm();
    const staged = untrack(() => stagedPrize(editing, $cryptoLookup, t, form.distribution));
    prizeStart(form, staged);
    const editedLedger = untrack(() =>
        editing?.kind === "prize_content_initial" ? editing.transfer.ledger : undefined,
    );

    // the people remembered as not able to claim are loaded to show who they are
    onMount(() => client.getMissingUsers(form.excludedUsers));

    // amounts here are never veiled: they're being typed and checked
    const figures = $derived(
        walletFigures(
            walletCatalogue.tokens,
            panelSettings($walletConfigStore),
            conversionLedgers,
            $exchangeRatesLookupStore,
            { currency: $walletCurrency, veiled: false, locale: $locale ?? "en" },
        ),
    );

    // the tokens held (an edited prize's too, to keep it)
    const held = $derived(
        new Set(
            $walletTokensSorted
                .filter((t) => t.balance > 0n || t.ledger === editedLedger)
                .map((t) => t.ledger),
        ),
    );

    // the edited prize's token, else the one last sent, else the first held
    let ledger = $state(
        untrack(() => {
            const first = editedLedger ?? lastCryptoSent.value ?? LEDGER_CANISTER_ICP;
            return held.has(first) ? first : ([...held][0] ?? first);
        }),
    );
    let amountText = $state(untrack(() => staged?.draft.amt ?? ""));

    const token = $derived($cryptoLookup.get(ledger));
    const face = $derived(tokenFace(figures, ledger));
    const decimals = $derived(token?.decimals ?? 8);
    const symbol = $derived(token?.symbol ?? "");
    const balance = $derived($cryptoBalanceStore.get(ledger) ?? 0n);
    const amount = $derived(validateTokenInput(amountText, decimals).amount);
    const block = $derived(token === undefined ? "amount" : form.block(token, balance, amount));
    const winners = $derived(form.winners ?? 0);

    const amountOf = (units: bigint) => `${formatTokens(units, decimals)} ${symbol}`;

    function typed(e: Event & { currentTarget: HTMLInputElement }) {
        const clean = cleanAmount(e.currentTarget.value, decimals, decimalPoint(figures.locale));
        if (e.currentTarget.value !== clean) e.currentTarget.value = clean;
        amountText = clean;
    }

    // a share of the most the balance funds with every fee, among these winners
    function quick(pick: QuickPick) {
        if (token === undefined) return;
        amountText = quickAmount(
            prizeFundMaximum(balance, winners, token.transferFee),
            pick,
            decimals,
        );
    }

    // the amount's line: its value, or what's wrong with it
    const note = $derived.by((): { text: string; warn: boolean } => {
        if (block === "balance") return { text: $_("native.walletFlows.overBalance"), warn: true };
        if (block === "minimum" && token !== undefined) {
            return {
                text: $_("native.walletFlows.atLeast", {
                    values: { amount: amountOf(form.costs(amount, token.transferFee).minAmount) },
                }),
                warn: true,
            };
        }
        const value = (Number(amount) / 10 ** decimals) * (face?.price ?? 0);
        return { text: `≈ ${displayValue(figures, value)}`, warn: false };
    });

    const fees = $derived(token === undefined ? 0n : prizePricing(token, amount, winners).fees);

    const rows = $derived.by((): SummaryRow[] => [
        { label: $_("native.builders.prize.fees"), value: amountOf(fees) },
        {
            label: $_("native.builders.prize.total"),
            value: amountOf(amount + fees),
            warn: block === "balance",
        },
    ]);

    const cta = $derived.by((): string => {
        switch (block) {
            case "winners":
                return $_("native.builders.prize.chooseWinners", {
                    values: { max: MAX_PRIZE_WINNERS },
                });
            case "amount":
                return $_("native.builders.prize.enterAmount");
            case "minimum":
                return $_("native.builders.prize.atLeast", {
                    values: {
                        amount: amountOf(
                            token === undefined
                                ? 0n
                                : form.costs(amount, token.transferFee).minAmount,
                        ),
                    },
                });
            case "balance":
                return $_("native.builders.prize.notEnough", { values: { symbol } });
            default:
                return $_("native.builders.prize.attach", { values: { amount: amountOf(amount) } });
        }
    });

    // ---- the winners: a stepper whose count can be typed

    const share = $derived(
        amount <= 0n || winners < 1
            ? $_(
                  form.distribution === "equal"
                      ? "native.builders.prize.equalShare"
                      : "native.builders.prize.randomShare",
              )
            : form.distribution === "equal"
              ? $_("native.builders.prize.eachWins", {
                    values: { amount: amountOf(amount / BigInt(winners)) },
                })
              : $_("native.builders.prize.randomSplit", { values: { amount: amountOf(amount) } }),
    );

    function setWinners(n: number) {
        form.winners = Math.min(MAX_PRIZE_WINNERS, Math.max(1, n));
    }

    function winnersTyped(e: Event & { currentTarget: HTMLInputElement }) {
        const digits = e.currentTarget.value.replace(/\D/g, "");
        if (e.currentTarget.value !== digits) e.currentTarget.value = digits;
        form.winners = digits === "" ? undefined : Math.min(MAX_PRIZE_WINNERS, Number(digits));
    }

    // ---- who can claim

    const compact = $derived(new Intl.NumberFormat($locale ?? "en", { notation: "compact" }));

    type Gate = { key: string; label: string; on: boolean; toggle: () => void };
    const gates = $derived.by((): Gate[] => [
        {
            key: "diamond",
            label: $_("native.builders.prize.gates.diamond"),
            on: form.diamond === "standard",
            toggle: () => form.toggleDiamond("standard"),
        },
        {
            key: "lifetime",
            label: $_("native.builders.prize.gates.lifetime"),
            on: form.diamond === "lifetime",
            toggle: () => form.toggleDiamond("lifetime"),
        },
        {
            key: "chit",
            label:
                form.minChitEarned > 0
                    ? $_("native.builders.prize.gates.chitMin", {
                          values: { amount: compact.format(form.minChitEarned) },
                      })
                    : $_("native.builders.prize.gates.chit"),
            on: form.minChitEarned > 0,
            toggle: () => (picking = "chit"),
        },
        {
            key: "streak",
            label:
                form.minStreak > 0
                    ? $_("native.builders.prize.gates.streakMin", {
                          values: { count: form.minStreak },
                      })
                    : $_("native.builders.prize.gates.streak"),
            on: form.minStreak > 0,
            toggle: () => (picking = "streak"),
        },
        {
            key: "age",
            label:
                form.minAccountAgeMs > 0
                    ? $_("native.builders.prize.gates.ageMin", {
                          values: { count: ageDays(form.minAccountAgeMs) },
                      })
                    : $_("native.builders.prize.gates.age"),
            on: form.minAccountAgeMs > 0,
            toggle: () => (picking = "age"),
        },
    ]);

    // CHIT, a streak or an account age: its value picked from a sheet (none turns it off)
    let picking = $state<PrizeGatePick>();
    const pickValue = (pick: PrizeGatePick): number =>
        pick === "chit"
            ? form.minChitEarned
            : pick === "streak"
              ? form.minStreak
              : form.minAccountAgeMs > 0
                ? ageDays(form.minAccountAgeMs)
                : 0;
    const optionLabel = (pick: PrizeGatePick, n: number): string =>
        pick === "chit"
            ? $_("native.builders.prize.gates.chitMin", { values: { amount: compact.format(n) } })
            : pick === "streak"
              ? $_("native.builders.prize.gates.streakMin", { values: { count: n } })
              : $_("native.builders.prize.gates.ageMin", { values: { count: n } });

    function pickGate(pick: PrizeGatePick, n: number) {
        if (pick === "chit") form.minChitEarned = n;
        else if (pick === "streak") form.minStreak = n;
        else form.minAccountAgeMs = n * ONE_DAY;
        picking = undefined;
    }

    // ---- More options: an equal split, and who can't claim

    let moreOpen = $state(false);
    let query = $state("");
    let found = $state<UserSummary[]>([]);
    let searchId = 0;

    const summary = $derived(
        [
            $_(
                form.distribution === "equal"
                    ? "native.builders.prize.summaryEqual"
                    : "native.builders.prize.summaryRandom",
            ),
            form.excludedUsers.length === 0
                ? $_("native.builders.prize.summaryNobody")
                : $_("native.builders.prize.summaryExcluded", {
                      values: { count: form.excludedUsers.length },
                  }),
        ].join(" · "),
    );

    async function search(text: string) {
        query = text;
        const id = ++searchId;
        if (text.trim() === "") {
            found = [];
            return;
        }
        const results = await client.searchUsers(text.trim(), 20);
        if (id === searchId) found = results.filter((u) => !form.excludedUsers.includes(u.userId));
    }

    function exclude(user: UserSummary) {
        form.exclude(user.userId);
        query = "";
        found = [];
    }

    const nameOf = (userId: string) => $allUsersStore.get(userId)?.username ?? userId;

    // ---- the sheets

    let tokenSheet = $state(false);
    useOverlay(
        overlays,
        () => tokenSheet || picking !== undefined || moreOpen,
        () => {
            tokenSheet = false;
            picking = undefined;
            moreOpen = false;
        },
    );

    function pickToken(id: string) {
        tokenSheet = false;
        if (id === ledger) return;
        ledger = id;
        amountText = "";
    }

    // ---- attaching

    function attach() {
        if (block !== undefined || token === undefined) return;
        if (form.attachTyped(messageContext, token, balance, amountText) !== "attached") {
            context.toast($_("builders.paymentRefused"));
            return;
        }
        host?.done();
        context.back?.();
    }
</script>

<div class="builder" role="region" aria-label={$_("native.builders.prize.title")}>
    <NativePageHeader title={$_("native.builders.prize.title")} onBack={context.back} />

    {#if held.size === 0}
        <NoTokens />
    {:else}
        <div class="scroll" {@attach aboveKeyboard()}>
            <section>
                <div class="label"><ListSectionLabel label={$_("native.walletFlows.token")} /></div>
                <TokenField
                    {face}
                    balance={formatTokens(balance, decimals)}
                    onClick={() => (tokenSheet = true)}
                />
            </section>

            <section>
                <div class="label">
                    <ListSectionLabel label={$_("native.builders.prize.totalPrize")} />
                </div>
                <AmountCard
                    value={amountText}
                    {symbol}
                    label={$_("native.builders.prize.totalPrize")}
                    {note}
                    onInput={typed}
                    onPick={quick}
                    picksDisabled={winners < 1}
                />
            </section>

            <section>
                <div class="label">
                    <ListSectionLabel label={$_("native.builders.prize.winners")} />
                </div>
                <div class="winners">
                    <span class="winners-text">
                        <input
                            class="count"
                            style:width={`${Math.max(2, String(form.winners ?? "").length) + 0.5}ch`}
                            value={form.winners ?? ""}
                            onfocus={(e) => e.currentTarget.select()}
                            oninput={winnersTyped}
                            onblur={() => setWinners(winners)}
                            inputmode="numeric"
                            autocomplete="off"
                            aria-label={$_("native.builders.prize.winnersLabel")}
                        />
                        <span class="share">{share}</span>
                    </span>
                    <button
                        type="button"
                        class="step"
                        aria-label={$_("native.builders.prize.fewer")}
                        disabled={winners <= 1}
                        onclick={() => setWinners(winners - 1)}><span class="minus"></span></button
                    >
                    <button
                        type="button"
                        class="step"
                        aria-label={$_("native.builders.prize.more")}
                        disabled={winners >= MAX_PRIZE_WINNERS}
                        onclick={() => setWinners(winners + 1)}><span class="plus"></span></button
                    >
                </div>
            </section>

            <section>
                <div class="label">
                    <ListSectionLabel label={$_("native.builders.prize.endsAfter")} />
                </div>
                <div
                    class="durations"
                    role="radiogroup"
                    aria-label={$_("native.builders.prize.durationLabel")}
                >
                    {#each PRIZE_DURATIONS as [ms, key], i}
                        <button
                            type="button"
                            class="chip"
                            class:on={i === prizeDurationIndex(form.durationMs)}
                            role="radio"
                            aria-checked={i === prizeDurationIndex(form.durationMs)}
                            onclick={() => (form.durationMs = ms)}
                        >
                            {$_(`native.builders.prize.durations.${key}`)}
                        </button>
                    {/each}
                </div>
            </section>

            <section>
                <div class="label">
                    <ListSectionLabel label={$_("native.builders.prize.whoCanClaim")} />
                </div>
                <div class="gates">
                    {#each gates as gate (gate.key)}
                        <button
                            type="button"
                            class="chip gate"
                            class:on={gate.on}
                            role="checkbox"
                            aria-checked={gate.on}
                            onclick={gate.toggle}>{gate.label}</button
                        >
                    {/each}
                </div>
                <span class="hint">
                    {$_(
                        gates.some((g) => g.on)
                            ? "native.builders.prize.gateHintAll"
                            : "native.builders.prize.gateHintAnyone",
                    )}
                </span>
            </section>

            <SummaryRows {rows} />
        </div>

        <div class="foot">
            <button
                type="button"
                class="settings-row"
                aria-haspopup="dialog"
                onclick={() => (moreOpen = true)}
            >
                <span class="gear"></span>
                <span class="settings-text">
                    <span class="settings-title">{$_("native.builders.prize.moreOptions")}</span>
                    <span class="settings-summary">{summary}</span>
                </span>
                <span class="chevron"></span>
            </button>
            <Button
                label={cta}
                icon="plus"
                size="lg"
                fullWidth
                disabled={block !== undefined}
                onClick={attach}
            />
        </div>
    {/if}
</div>

<SupportedTokensSheet
    open={tokenSheet}
    {figures}
    title={$_("native.walletFlows.chooseToken")}
    offered={(id) => held.has(id)}
    selected={ledger}
    onPick={pickToken}
    onClose={() => (tokenSheet = false)}
/>

<BottomSheet
    open={picking !== undefined}
    onClose={() => (picking = undefined)}
    title={picking === undefined ? "" : $_(`native.builders.prize.pick.${picking}`)}
>
    {#if picking !== undefined}
        {@const pick = picking}
        <div
            class="options"
            role="radiogroup"
            aria-label={$_(`native.builders.prize.pick.${pick}`)}
        >
            {#each [0, ...PRIZE_GATE_OPTIONS[pick]] as n (n)}
                <button
                    type="button"
                    class="option"
                    class:on={n === pickValue(pick)}
                    role="radio"
                    aria-checked={n === pickValue(pick)}
                    onclick={() => pickGate(pick, n)}
                >
                    {n === 0 ? $_("native.builders.prize.pick.none") : optionLabel(pick, n)}
                </button>
            {/each}
        </div>
    {/if}
</BottomSheet>

<BottomSheet
    open={moreOpen}
    onClose={() => (moreOpen = false)}
    title={$_("native.builders.prize.moreOptions")}
    actionLabel={$_("native.builders.prize.done")}
    onAction={() => (moreOpen = false)}
    keyboard={softKeyboard.covering}
>
    <div class="more">
        <SettingsSwitch
            label={$_("native.builders.prize.split")}
            help={$_("native.builders.prize.splitHelp")}
            on={form.distribution === "equal"}
            onChange={(on) => (form.distribution = on ? "equal" : "random")}
        />

        <div class="excluded">
            <div class="label">
                <ListSectionLabel label={$_("native.builders.prize.excluded")} />
            </div>
            {#each form.excludedUsers as userId (userId)}
                <div class="person">
                    <span class="person-name">@{nameOf(userId)}</span>
                    <button
                        type="button"
                        class="remove"
                        aria-label={$_("native.builders.prize.remove", {
                            values: { name: nameOf(userId) },
                        })}
                        onclick={() => form.unexclude(userId)}><span class="close"></span></button
                    >
                </div>
            {/each}
            {#if form.canExcludeMore}
                <Field
                    placeholder={$_("native.builders.prize.excludeSearch")}
                    value={query}
                    onInput={(e) => void search(e.currentTarget.value)}
                    onClear={() => void search("")}
                    showShortcut={false}
                />
                {#each found as user (user.userId)}
                    <button type="button" class="person found" onclick={() => exclude(user)}>
                        <span class="person-name">@{user.username}</span>
                    </button>
                {/each}
            {:else}
                <span class="hint">
                    {$_("native.builders.prize.excludeFull", {
                        values: { max: MAX_PRIZE_EXCLUDED_USERS },
                    })}
                </span>
            {/if}
        </div>
    </div>
</BottomSheet>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .builder {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
    }

    .scroll {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        scrollbar-width: none;
        display: flex;
        flex-direction: column;
        gap: var(--space-22);
        padding: var(--space-8) var(--space-16) var(--space-16);
    }

    section {
        flex: none;
        display: flex;
        flex-direction: column;
        gap: var(--space-8);
    }

    .label {
        padding-inline-start: var(--space-4);
    }

    .winners {
        display: flex;
        align-items: center;
        gap: var(--space-12);
        min-height: 60px;
        padding: var(--space-8) var(--space-8) var(--space-8) var(--space-16);
        box-sizing: border-box;
        border-radius: var(--radius-lg);
        background: var(--overlay-1);
    }

    .winners-text {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 5px;
    }

    // 16px or more, or iOS zooms in on focus
    // a field, so it reads as one that can be typed into (any count up to the most), not only stepped;
    // tapped, the count is selected and what's typed takes its place
    .count {
        align-self: flex-start;
        min-width: 2ch;
        padding: 6px 10px;
        border: 0;
        outline: 0;
        border-radius: 10px;
        background: var(--field);
        box-shadow: inset 0 0 0 1px var(--line-1);
        color: var(--ink);
        font: var(--weight-bold) text-size(16px) / 1 var(--font-sans);

        &:focus {
            box-shadow: inset 0 0 0 1.5px var(--accent);
        }
    }

    .share {
        font: var(--weight-medium) text-size(12.5px) / 1.3 var(--font-sans);
        color: var(--ink-3);
        @include truncate;
    }

    .step {
        all: unset;
        flex: none;
        width: 44px;
        height: 44px;
        border-radius: 12px;
        background: var(--tint-pill);
        @include flex-center;
        cursor: pointer;

        &:disabled {
            opacity: 0.4;
            cursor: default;
        }

        &:focus-visible {
            outline: 2px solid var(--accent);
            outline-offset: 2px;
        }
    }

    .minus {
        width: 16px;
        height: 2px;
        border-radius: 1px;
        background: var(--ink);
    }

    .plus {
        @include icon(plus, 16px, var(--ink));
    }

    .durations {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: var(--space-6);
    }

    .gates {
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-6);
    }

    .chip {
        all: unset;
        display: flex;
        align-items: center;
        justify-content: center;
        height: 40px;
        padding: 0 var(--space-4);
        white-space: nowrap;
        border-radius: var(--radius-pill);
        background: var(--overlay-1);
        box-shadow: inset 0 0 0 1px var(--line-1);
        font: var(--weight-semibold) text-size(13px) / 1 var(--font-sans);
        letter-spacing: -0.01em;
        color: var(--ink-2);
        cursor: pointer;
        user-select: none;

        &.gate {
            height: 38px;
            padding: 0 13px;
        }

        &.on {
            background: var(--accent-soft);
            box-shadow: inset 0 0 0 1.5px var(--accent);
            color: var(--accent-bright);
        }

        &:focus-visible {
            outline: 2px solid var(--accent);
            outline-offset: 2px;
        }
    }

    .hint {
        padding-inline-start: var(--space-4);
        font: var(--weight-regular) text-size(12.5px) / 1.45 var(--font-sans);
        color: var(--ink-4);
    }

    .foot {
        flex: none;
        display: flex;
        flex-direction: column;
        gap: var(--space-10);
        padding: var(--space-12) var(--space-16) calc(var(--safe-bottom) + var(--space-16));
    }

    .settings-row {
        all: unset;
        display: flex;
        align-items: center;
        gap: var(--space-12);
        min-height: 56px;
        padding: 13px var(--space-16);
        box-sizing: border-box;
        border-radius: var(--radius-lg);
        background: var(--overlay-1);
        box-shadow: inset 0 0 0 1px var(--line-1);
        cursor: pointer;

        &:focus-visible {
            outline: 2px solid var(--accent);
            outline-offset: 2px;
        }
    }

    .gear {
        @include icon(gear, 18px, var(--ink-3));
    }

    .settings-text {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: var(--space-4);
    }

    .settings-title {
        font: var(--weight-semibold) text-size(14.5px) / 1.2 var(--font-sans);
        color: var(--ink);
    }

    .settings-summary {
        font: var(--weight-regular) text-size(12px) / 1.4 var(--font-sans);
        color: var(--ink-3);
    }

    .chevron {
        @include icon(chevron-right, 14px, var(--ink-3));

        &:dir(rtl) {
            transform: scaleX(-1);
        }
    }

    .options {
        display: flex;
        flex-direction: column;
        gap: var(--space-4);
        padding: 0 var(--space-8) 52px;
    }

    .option {
        all: unset;
        display: flex;
        align-items: center;
        min-height: 52px;
        padding: 0 var(--space-12);
        border-radius: 14px;
        font: var(--weight-semibold) text-size(15px) / 1.2 var(--font-sans);
        color: var(--ink);
        cursor: pointer;

        &.on {
            background: var(--accent-soft);
            color: var(--accent-bright);
        }

        &:focus-visible {
            outline: 2px solid var(--accent);
            outline-offset: -2px;
        }
    }

    .more {
        display: flex;
        flex-direction: column;
        gap: var(--space-8);
        padding: 0 var(--space-4) 52px;
    }

    // in line with the switch's text above it
    .excluded {
        display: flex;
        flex-direction: column;
        gap: var(--space-8);
        padding: var(--space-8) var(--space-12) 0;
    }

    .person {
        all: unset;
        display: flex;
        align-items: center;
        gap: var(--space-8);
        min-height: 48px;
        padding: 0 var(--space-4) 0 var(--space-12);
        border-radius: 14px;
        background: var(--overlay-1);

        &.found {
            background: transparent;
            cursor: pointer;
        }
    }

    .person-name {
        flex: 1;
        min-width: 0;
        font: var(--weight-medium) text-size(14.5px) / 1.2 var(--font-mono);
        @include truncate;
    }

    .remove {
        all: unset;
        width: 40px;
        height: 40px;
        @include flex-center;
        cursor: pointer;
    }

    .close {
        @include icon(close, 14px, var(--ink-3));
    }
</style>
