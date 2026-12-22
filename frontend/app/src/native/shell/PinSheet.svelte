<!-- The PIN sheet (native design notes §3.9 PIN sheet; the plan's 13): the client's PIN prompt
     (pinNumberResolverStore, the web's S3 prompt) as a bottom sheet over whatever asked for it, for
     the shell's life. No header label: "Enter your PIN", the chip saying what it confirms when the
     screen that started the transfer said (pinAction: "Send **25 ICP** to Julian"), the dots and
     the keypad (the kit's PinPad). The sixth digit answers the request (PinAnswer, the web
     prompt's), as does a PIN pasted (its Paste, or the keyboard's: six digits and nothing else);
     closing it (×, the veil, a drag, Android's back) declines it, and the client gives
     the transfer up. A wrong PIN shows on the screen that started the transfer, as on the web.
     TODO(design): Paste isn't in the design; the linking code's, plain under the pad.
     TODO(design): no "I've forgotten my PIN" (the design has none; #10998). -->
<script lang="ts">
    import { pinNumberResolverStore } from "@client";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import TokenAvatar from "@openchat/ui/src/lib/components/TokenAvatar.svelte";
    import BottomSheet from "@openchat/ui/src/native/BottomSheet.svelte";
    import PinPad from "@openchat/ui/src/native/PinPad.svelte";
    import { pastedPin, PIN_LENGTH, PinAnswer } from "@src/logic/composer/sendPrompts";
    import type { PinNumberResolver } from "@shared";
    import { untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import { useOverlay, type Overlays } from "./overlays.svelte";
    import { chipParts, pinAction } from "./pinAction.svelte";

    let { overlays }: { overlays: Overlays } = $props();

    const request = $derived($pinNumberResolverStore);

    // each request answered once, starting with no digits
    let digits = $state("");
    // why the last paste wasn't taken, as an i18n key
    let pasteProblem = $state<string>();
    let answering: { request: PinNumberResolver; answer: PinAnswer } | undefined;
    function answerFor(r: PinNumberResolver): PinAnswer {
        if (answering?.request !== r) {
            answering = { request: r, answer: new PinAnswer(r) };
            digits = "";
            pasteProblem = undefined;
        }
        return answering.answer;
    }
    $effect.pre(() => {
        if (request !== undefined) answerFor(request);
    });

    // the chip stays while the sheet slides away
    let lastChip = $state(pinAction.chip);
    $effect.pre(() => {
        if (request !== undefined) lastChip = pinAction.chip;
    });
    const parts = $derived(lastChip === undefined ? undefined : chipParts(lastChip));

    let entering: ReturnType<typeof setTimeout> | undefined;
    function complete(pin: string) {
        const r = request;
        if (r === undefined) return;
        clearTimeout(entering);
        // the last dot fills before the sheet goes; the pad takes nothing more till then
        entering = setTimeout(() => {
            answerFor(r).enter(pin);
            pinAction.answered();
        }, 180);
    }

    function pasted(text: string) {
        if (request === undefined || digits.length >= PIN_LENGTH) return;
        const pin = pastedPin(text);
        pasteProblem = pin === undefined ? "native.walletFlows.pasteNotPin" : undefined;
        if (pin === undefined) return;
        digits = pin;
        complete(pin);
    }

    async function paste() {
        let text: string;
        try {
            text = await navigator.clipboard.readText();
        } catch {
            pasteProblem = "native.start.link.pasteFailed";
            return;
        }
        pasted(text);
    }

    function close() {
        clearTimeout(entering);
        if (request !== undefined) answerFor(request).close();
    }

    useOverlay(
        untrack(() => overlays),
        () => request !== undefined,
        close,
    );
</script>

<svelte:window
    onpaste={(e) => {
        if (request === undefined) return;
        e.preventDefault();
        pasted(e.clipboardData?.getData("text") ?? "");
    }} />

<BottomSheet open={request !== undefined} onClose={close} label={$_("native.walletFlows.enterPin")}>
    <div class="pin">
        <div class="head">
            <span class="title">{$_("native.walletFlows.enterPin")}</span>
            {#if lastChip !== undefined && parts !== undefined}
                <span class="chip">
                    <TokenAvatar
                        size={24}
                        symbol={lastChip.token.symbol}
                        mark={lastChip.token.mark}
                        gradient={lastChip.token.grad}
                        logo={lastChip.token.logo} />
                    <span class="chip-text">{parts[0]}<b>{parts[1]}</b>{parts[2]}</span>
                </span>
            {/if}
        </div>
        {#if request !== undefined}
            <PinPad
                value={digits}
                length={PIN_LENGTH}
                label={$_("native.walletFlows.pin")}
                deleteLabel={$_("native.walletFlows.deleteDigit")}
                disabled={digits.length >= PIN_LENGTH}
                onInput={(v) => {
                    digits = v;
                    pasteProblem = undefined;
                }}
                onComplete={complete} />
            <div class="paste">
                {#if pasteProblem !== undefined}
                    <span class="problem" role="alert">{$_(pasteProblem)}</span>
                {/if}
                <Button
                    label={$_("native.start.link.paste")}
                    variant="secondary"
                    size="lg"
                    fullWidth
                    onClick={paste} />
            </div>
        {/if}
    </div>
</BottomSheet>

<style lang="scss">
    .pin {
        display: flex;
        flex-direction: column;
        gap: 26px;
        padding: 18px var(--space-24) calc(var(--safe-bottom) + var(--space-24));
    }

    .head {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 10px;
        text-align: center;
    }

    .title {
        font: var(--weight-bold) text-size(19px) / 1.2 var(--font-sans);
        color: var(--ink);
    }

    .paste {
        display: flex;
        flex-direction: column;
        gap: var(--space-12);
    }

    .problem {
        text-align: center;
        font: var(--weight-medium) text-size(13px) / 1.4 var(--font-sans);
        color: var(--status-warning);
    }

    .chip {
        display: flex;
        align-items: center;
        gap: var(--space-8);
        max-width: 100%;
        height: 34px;
        padding: 0 var(--space-12) 0 5px;
        border-radius: 17px;
        background: var(--overlay-1);
    }

    .chip-text {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font: var(--weight-semibold) text-size(13.5px) / 1 var(--font-sans);
        color: var(--ink-2);

        b {
            color: var(--ink);
        }
    }
</style>
