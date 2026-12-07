

import { onActivated } from 'vue';

import './style.css';

// History tab layout: just the nested <router-view> that renders the current
// history child route (the revisions list, or a version comparison). The old
// per-tab <pages-site> + createPage dance is gone; history lives in the URL now.
const View = {
  props: [
    'repoStatus',
    'repoActions',
  ],
  template: `
<div class="mdm-git-gui-historyview">
  <router-view v-slot="{ Component }">
    <keep-alive>
      <component :is="Component" />
    </keep-alive>
  </router-view>
</div>
`,
  setup(props) {
    // Refresh history (TTL-gated) whenever the user (re-)enters the History tab,
    // so commits made while on another tab are picked up without a manual reload.
    // The child pages also load history on their own (deep-links), so this only
    // re-fetches when the cached history has gone stale.
    onActivated(async () => {
      try {
        await props.repoActions.ensureHistoryFresh();
      } catch {
        // updateHistory already reported via repoActions.logError.
      }
    });
    return {};
  },
};

export default View;
