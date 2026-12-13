import type { ComposerCommand } from './types';

/**
 * The offered command whose name the text starts with ("/echo hello" for "echo"), for Send to run. None when the text
 * only matches part of one, as the list's search allows: that's a message. Of two bots' commands of one name, the
 * highlighted one.
 */
export function typedCommand(
  text: string | undefined,
  offered: ComposerCommand[],
  highlighted: number,
): ComposerCommand | undefined {
  const name = text === undefined ? undefined : /^\/(\S+)/.exec(text)?.[1].toLowerCase();
  const named = (c: ComposerCommand | undefined) => c?.name.toLowerCase() === name;
  if (name === undefined) return undefined;
  return named(offered[highlighted]) ? offered[highlighted] : offered.find(named);
}
