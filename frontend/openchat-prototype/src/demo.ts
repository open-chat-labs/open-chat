// The library docs' demo props for a panel that needs a lot of data (the wallet, Explore, Activity, a group's panel,
// the profile): the same values the docs page shows, typed as the component's props.
import type { Component, ComponentProps } from 'svelte';
import { demoProps } from '@openchat/ui/src/docs/demo';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const demo = <C extends Component<any>>(name: string) => demoProps(name) as ComponentProps<C>;

/** The demo props as plain data, for dialogs picked at run time. */
export const demoData = (name: string): Record<string, unknown> => demoProps(name);
