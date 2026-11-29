import { expect } from "@playwright/test";
import { replicaPort } from "../replica/replica.mjs";
import type { User } from "./users";

/** A webhook's URL on the suite's replica: POST plain text to it to post a message. */
export function webhookUrl(groupId: string, id: string, secret: string): string {
    return `http://${groupId}.localhost:${replicaPort}/webhook/${id}/${secret}`;
}

/** Registers a webhook named `name` in the group through `owner`'s client; returns its URL. */
export async function registerWebhook(owner: User, groupId: string, name: string): Promise<string> {
    const webhook = await owner.page.evaluate(
        async ({ groupId, name }) => {
            const hook = await window.__ocTest!.client.registerWebhook(
                { kind: "group_chat", groupId },
                name,
                undefined,
            );
            return hook && { id: hook.id, secret: hook.secret };
        },
        { groupId, name },
    );
    expect(webhook, "registering the webhook").toBeTruthy();
    return webhookUrl(groupId, webhook!.id, webhook!.secret);
}

/** Posts `text` to the webhook at `url`, as an outside service would. */
export async function postToWebhook(url: string, text: string): Promise<void> {
    const response = await fetch(url, { method: "POST", body: text });
    expect(response.ok, `posting to ${url}: ${response.status} ${await response.text()}`).toBe(
        true,
    );
}
