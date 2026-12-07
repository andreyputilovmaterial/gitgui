import { describe, it, expect, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { createRouter, createMemoryHistory } from 'vue-router';

import View from './index.js';

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { render: () => null } },
    ],
  });
}

function makeMountOptions(repoStatus, repoActions) {
  return {
    props: { repoStatus, repoActions },
    global: {
      plugins: [makeRouter()],
      stubs: {
        'history-records': true,
        'history-records-compact': true,
        'component-input-regextext': true,
      },
    },
  };
}

describe('page_revisions_list', () => {
  it('ensures history is fresh on mount', async () => {
    const ensureHistoryFresh = vi.fn(async () => {});
    const repoActions = { ensureHistoryFresh, logError: vi.fn() };
    const repoStatus = { historyData: { history: [] } };

    mount(View, makeMountOptions(repoStatus, repoActions));
    await flushPromises();

    expect(ensureHistoryFresh).toHaveBeenCalledTimes(1);
  });
});
