import { mount } from 'svelte';
import '@openchat/ui/src/lib/styles/tokens.css';
import '@openchat/ui/src/lib/styles/global.css';
import { installBehaviours } from '@openchat/ui';
import App from './App.svelte';

installBehaviours();
mount(App, { target: document.getElementById('app')! });
