<!-- Cover band at the top of a side panel, with square icon actions pinned to its leading and trailing corners. -->
<script lang="ts">
  import { useT } from '../i18n';

  const MASKS = {
    favourite: 'var(--icon-heart) center/contain no-repeat',
    close: 'var(--icon-close) center/contain no-repeat',
    back: 'var(--icon-back) center/contain no-repeat',
    share: 'var(--icon-share) center/contain no-repeat',
    edit: 'var(--icon-edit) center/contain no-repeat',
    manage: 'var(--icon-manage) center/contain no-repeat',
    info: 'var(--icon-info) center/contain no-repeat',
    more: 'var(--icon-more) center/contain no-repeat',
    invite: 'var(--icon-invite) center/contain no-repeat',
  };

  type Action = keyof typeof MASKS;

  // accessible names (resource keys) for the icon-only actions
  const LABELS: Record<Action, string> = {
    favourite: 'ui.panelCover.favourite',
    close: 'ui.common.close',
    back: 'ui.common.back',
    share: 'ui.common.share',
    edit: 'ui.common.edit',
    manage: 'ui.panelCover.manage',
    info: 'ui.panelCover.info',
    more: 'ui.common.moreOptions',
    invite: 'ui.panelCover.invite',
  };

  interface Props {
    /** CSS background; a striped placeholder when empty. */
    cover?: string;
    /** Leading-corner actions. */
    actions?: Action[];
    /** Trailing-corner actions. */
    trailActions?: Action[];
    /** Click handler per action key. */
    handlers?: Partial<Record<Action, () => void>>;
    /** Accessible name per action key: resource key (or literal text); defaults per action. */
    labels?: Partial<Record<Action, string>>;
  }

  let { cover = '', actions = ['close'], trailActions = [], handlers = {}, labels = {} }: Props = $props();
  const t = useT();
</script>

{#snippet group(names: Action[], side: 'lead' | 'trail')}
  <div class="actions {side}">
    {#each names as name}
      <div class="action" onclick={handlers[name]} role="button" tabindex="0" aria-label={t(labels[name] ?? LABELS[name] ?? name)} title={t(labels[name] ?? LABELS[name] ?? name)}>
        <span class="icon" style:mask={MASKS[name] ?? MASKS.close}></span>
      </div>
    {/each}
  </div>
{/snippet}

<div class="cover" style:background={cover || 'repeating-linear-gradient(115deg,#1d1424 0 10px,#241a2d 10px 20px)'}>
  {@render group(actions, 'lead')}
  {@render group(trailActions, 'trail')}
</div>

<style lang="scss">
  @use '../styles/mixins' as *;

  .cover {
    position: relative;
    height: 118px;
    flex: none;
    margin: var(--space-8) var(--space-8) 0;
    border-radius: var(--radius-lg);
    overflow: hidden;
  }

  .actions {
    position: absolute;
    top: var(--space-8);
    display: flex;
    gap: var(--space-6);
  }

  .lead {
    inset-inline-start: var(--space-8);
  }

  .trail {
    inset-inline-end: var(--space-8);
  }

  .action {
    width: 30px;
    height: 30px;
    border-radius: var(--radius-sm);
    background: var(--card-2);
    box-shadow: inset 0 0 0 1px var(--line-2);
    @include flex-center;
    cursor: pointer;

    /* the hover tint over the button's own surface: on its own it's see-through, and these sit
       on the cover's image */
    &:hover {
      background: linear-gradient(var(--btn-hover), var(--btn-hover)), var(--card-2);
    }
  }

  .icon {
    width: 16px;
    height: 16px;
    background: var(--ink-3);
  }
</style>
