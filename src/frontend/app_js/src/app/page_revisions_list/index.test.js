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

function makeMountOptions(repoStatus, repoActions, viewMode) {
  return {
    props: {
      repoStatus,
      repoActions,
      ...(viewMode === undefined ? {} : { viewMode }),
    },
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
    const getStatus = vi.fn(async () => {});
    const repoActions = { ensureHistoryFresh, getStatus, logError: vi.fn() };
    const repoStatus = { historyData: { history: [] } };

    mount(View, makeMountOptions(repoStatus, repoActions));
    await flushPromises();

    expect(ensureHistoryFresh).toHaveBeenCalledTimes(1);
  });

  it('fetches status on mount so the staging-area (index) row can be shown', async () => {
    const ensureHistoryFresh = vi.fn(async () => {});
    const getStatus = vi.fn(async () => {});
    const repoActions = { ensureHistoryFresh, getStatus, logError: vi.fn() };
    const repoStatus = { historyData: { history: [] } };

    mount(View, makeMountOptions(repoStatus, repoActions));
    await flushPromises();

    expect(getStatus).toHaveBeenCalledTimes(1);
  });

  it('does not fetch status in compact view (welcome pane)', async () => {
    const ensureHistoryFresh = vi.fn(async () => {});
    const getStatus = vi.fn(async () => {});
    const repoActions = { ensureHistoryFresh, getStatus, logError: vi.fn() };
    const repoStatus = { historyData: { history: [] } };

    mount(View, makeMountOptions(repoStatus, repoActions, 'compact'));
    await flushPromises();

    expect(ensureHistoryFresh).toHaveBeenCalledTimes(1);
    expect(getStatus).not.toHaveBeenCalled();
  });

  it('hides compare controls when fewer than two entries are comparable', async () => {
    const ensureHistoryFresh = vi.fn(async () => {});
    const getStatus = vi.fn(async () => {});
    const repoActions = { ensureHistoryFresh, getStatus, logError: vi.fn() };
    const repoStatus = { historyData: { history: [] }, statusData: {} };

    const wrapper = mount(View, makeMountOptions(repoStatus, repoActions));
    await flushPromises();

    expect(wrapper.text()).not.toContain('Compare selected versions');
  });

  it('shows compare controls when at least two entries are comparable', async () => {
    const ensureHistoryFresh = vi.fn(async () => {});
    const getStatus = vi.fn(async () => {});
    const repoActions = { ensureHistoryFresh, getStatus, logError: vi.fn() };
    const repoStatus = {
      historyData: { history: [{ hash: 'a' }, { hash: 'b' }] },
      statusData: {},
    };

    const wrapper = mount(View, makeMountOptions(repoStatus, repoActions));
    await flushPromises();

    expect(wrapper.text()).toContain('Compare selected versions');
  });
});
