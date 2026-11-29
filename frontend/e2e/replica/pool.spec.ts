import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { lease } from "./pool.mjs";

function pool(size: number, diamonds = 0, moderators: number[] = []) {
    const root = mkdtempSync(path.join(tmpdir(), "oc-e2e-pool-"));
    const poolDir = path.join(root, "pool");
    const leasesDir = path.join(root, "leases");
    mkdirSync(poolDir);
    mkdirSync(leasesDir);
    for (let i = 0; i < size; i++) {
        writeFileSync(
            path.join(poolDir, `${i}.json`),
            JSON.stringify({
                username: `user${i}`,
                diamond: i < diamonds,
                moderator: moderators.includes(i),
            }),
        );
    }
    return { poolDir, leasesDir };
}

describe("the e2e replica's user pool", () => {
    test("no two tests in a run are given the same pool user, and none is given once the pool is used up", () => {
        const { poolDir, leasesDir } = pool(12);
        const names = Array.from({ length: 12 }, () => lease(poolDir, leasesDir)?.username);
        expect(new Set(names).size).toBe(12);
        expect(lease(poolDir, leasesDir)).toBeUndefined();
    });

    test("a Diamond lease gives only Diamond users, and a plain lease never gives one", () => {
        const { poolDir, leasesDir } = pool(6, 2);
        const plain = Array.from({ length: 4 }, () => lease(poolDir, leasesDir));
        expect(plain.every((u) => u?.diamond === false)).toBe(true);
        expect(lease(poolDir, leasesDir)).toBeUndefined();

        const diamonds = Array.from({ length: 2 }, () =>
            lease(poolDir, leasesDir, { diamond: true }),
        );
        expect(diamonds.every((u) => u?.diamond === true)).toBe(true);
        expect(lease(poolDir, leasesDir, { diamond: true })).toBeUndefined();
    });

    test("a moderator lease gives only platform moderators, and no other lease gives one", () => {
        const { poolDir, leasesDir } = pool(5, 1, [3, 4]);
        const others = [
            lease(poolDir, leasesDir, { diamond: true }),
            ...Array.from({ length: 2 }, () => lease(poolDir, leasesDir)),
        ];
        expect(others.every((u) => u?.moderator === false)).toBe(true);
        expect(lease(poolDir, leasesDir)).toBeUndefined();

        const moderators = Array.from({ length: 2 }, () =>
            lease(poolDir, leasesDir, { moderator: true }),
        );
        expect(moderators.every((u) => u?.moderator === true)).toBe(true);
        expect(lease(poolDir, leasesDir, { moderator: true })).toBeUndefined();
    });
});
