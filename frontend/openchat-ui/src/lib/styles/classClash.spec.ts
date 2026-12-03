// @vitest-environment node
// A `class:x` directive on one element must not pick up the rule another element in the same component gets its
// own look from (`<b class="x">` styled by `.x { … }`): both are scoped the same, so the rule styles the directive's
// element too. BotDialog's blocked command chips took the warning box's padding, radius and layout this way (#10783).
import { describe, expect, test } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import * as sass from 'sass';
import { parse } from 'svelte/compiler';

const src = new URL('../../', import.meta.url);

/** Clashes known and left alone, as `path: class`, each with the reason. */
const known: Record<string, string> = {
  // the later `.step-primary` rules override all of `.locked` but `flex: none`, which changes nothing in its column
  'features/components/ProfileDialog.svelte: locked': 'harmless',
  // the stage's `class:sharing` takes the "You're sharing" pill's rule: #10782 renames the pill's class.
  // Drop this entry once #10782 lands (the scan below warns about an entry that no longer matches anything).
  'features/components/CallPanel.svelte: sharing': '#10782',
};

type Node = { type?: string; [key: string]: unknown };

function walk(node: unknown, visit: (node: Node) => void) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) return node.forEach((child) => walk(child, visit));
  const n = node as Node;
  if (n.type) visit(n);
  for (const key of Object.keys(n)) if (key !== 'parent' && key !== 'metadata') walk(n[key], visit);
}

/** The classes a component sets with `class:x` directives on one element and styles, as an element's own class
 *  (the first in a static `class="x …"`), with a rule whose subject is just `.x` (no other class). `css` is the
 *  component's style, already compiled to plain CSS. */
export function classClashes(markup: string, css: string): string[] {
  const ast = parse(`${markup}\n<style>${css}</style>`, { modern: true });
  const elements: { tag: string; own: string[]; toggled: string[] }[] = [];
  walk(ast.fragment, (n) => {
    if (n.type !== 'RegularElement' && n.type !== 'SvelteElement') return;
    const own: string[] = [];
    const toggled: string[] = [];
    for (const a of n.attributes as Node[]) {
      if (a.type === 'ClassDirective') toggled.push(a.name as string);
      if (a.type === 'Attribute' && a.name === 'class' && Array.isArray(a.value)) {
        // only a class attribute that starts with static text names an element's own class
        const first = a.value[0] as Node | undefined;
        if (first?.type === 'Text') own.push(...(first.data as string).split(/\s+/).filter(Boolean));
      }
    }
    elements.push({ tag: n.name as string, own, toggled });
  });
  // rules whose subject is a single class, with the element type they name, if any
  const single: { cls: string; tag?: string }[] = [];
  walk(ast.css, (n) => {
    if (n.type !== 'Rule') return;
    for (const complex of (n.prelude as { children: { children: { selectors: Node[] }[] }[] }).children) {
      const subject = complex.children[complex.children.length - 1].selectors;
      const classes = subject.filter((s) => s.type === 'ClassSelector');
      if (classes.length !== 1) continue;
      const tag = subject.find((s) => s.type === 'TypeSelector')?.name as string | undefined;
      single.push({ cls: classes[0].name as string, tag });
    }
  });
  const clashes = new Set<string>();
  for (const el of elements) {
    for (const cls of el.toggled) {
      if (el.own.includes(cls)) continue;
      const ownedElsewhere = elements.some((other) => other !== el && other.own[0] === cls);
      const rule = single.some((r) => r.cls === cls && (!r.tag || r.tag === el.tag));
      if (ownedElsewhere && rule) clashes.add(cls);
    }
  }
  return [...clashes];
}

describe('classClashes', () => {
  test("finds a directive that takes another element's own rule", () => {
    expect(classClashes('<i class="chip" class:blocked={b}></i><div class="blocked"></div>', '.blocked { padding: 4px; }')).toEqual(['blocked']);
    expect(classClashes('<i class="chip" class:blocked={b}></i><div class="blocked"></div>', '.box .blocked:hover { padding: 4px; }')).toEqual(['blocked']);
  });

  test('leaves alone a modifier rule, a shared state class and a rule for another element type', () => {
    // .chip.blocked only matches the chip
    expect(classClashes('<i class="chip" class:blocked={b}></i><div class="blocked"></div>', '.chip.blocked { color: red; }')).toEqual([]);
    // .on is a state every element toggles: no element owns it
    expect(classClashes('<i class="tab" class:on={a}></i><i class="item" class:on={b}></i>', '.on { color: red; }')).toEqual([]);
    // a modifier also set statically (`kv-row ruled`) is still a modifier, not the element's own class
    expect(classClashes('<i class="field" class:ruled={a}></i><i class="kv-row ruled"></i>', '.ruled { border: 0; }')).toEqual([]);
    expect(classClashes('<button class="delete" class:armed={a}></button><input class="armed" />', 'input.armed { color: red; }')).toEqual([]);
  });
});

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Whether a clash on `cls` is possible at all, by text: some element's class starts with it and the style names
 *  `.cls`. Cheap, so only the few components it passes are compiled and parsed. */
function mayClash(markup: string, style: string, cls: string): boolean {
  const name = escape(cls);
  return new RegExp(`\\bclass=["']\\s*${name}[\\s"']`).test(markup) && new RegExp(`\\.${name}(?![\\w-])`).test(style);
}

// compiling every component's SCSS is slow on a busy CI runner; the generous timeout is only a safety net
test('no class directive in the library takes a rule written for another element', { timeout: 60_000 }, () => {
  const found: string[] = [];
  for (const path of readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((p) => p.endsWith('.svelte'))) {
    const url = new URL(path, src);
    const source = readFileSync(url, 'utf8');
    if (!source.includes('class:')) continue;
    const style = source.match(/^<style\b[^>]*>([\s\S]*?)^<\/style>/m);
    if (!style) continue;
    const markup = source.replace(style[0], '');
    const toggled = new Set([...markup.matchAll(/\bclass:([\w-]+)/g)].map(([, cls]) => cls));
    if (![...toggled].some((cls) => mayClash(markup, style[1], cls))) continue;
    const css = sass.compileString(style[1], { url }).css;
    for (const cls of classClashes(markup, css)) found.push(`${path.replaceAll('\\', '/')}: ${cls}`);
  }
  const stale = Object.keys(known).filter((clash) => !found.includes(clash));
  if (stale.length) console.warn(`classClash.spec.ts: known clashes no longer found, drop them: ${stale.join(', ')}`);
  expect(found.filter((clash) => !(clash in known))).toEqual([]);
});
