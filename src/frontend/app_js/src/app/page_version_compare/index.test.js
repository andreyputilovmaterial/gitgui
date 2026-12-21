import { describe, it, expect, vi, afterEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { createRouter, createMemoryHistory } from 'vue-router';

import View from './index.js';

const encoder = new TextEncoder();

// Builds the combined output of `git diff --raw -z --stat --no-abbrev -M`:
// the NUL-terminated --raw section followed by the newline-separated --stat
// section.
function makeCombinedDiffBytes(paths, statText = '') {
  const tokens = [];
  for (const path of paths) {
    tokens.push(`:100644 100644 ${'0'.repeat(40)} ${'1'.repeat(40)} M`);
    tokens.push(path);
  }
  return encoder.encode(`${tokens.join('\0')}\0${statText}`);
}

function makeRepoActions() {
  return {
    executeGitBinaryCommand: vi.fn(() => ({
      promiseDownloadLinkReady: Promise.resolve(),
      download_url: '/command/job-1/stdout/%FILENAME%',
      promise: Promise.resolve(),
      toBytes: async () => {
        const response = await fetch();
        const buffer = await response.arrayBuffer();
        return new Uint8Array(buffer);
      },
    })),
    ensureHistoryFresh: vi.fn(async () => {}),
    logError: vi.fn(),
  };
}

function stubFetchOk() {
  vi.stubGlobal('fetch', vi.fn(async () => ({
    ok: true,
    arrayBuffer: async () => new Uint8Array([]).buffer,
  })));
}

const Dummy = { render: () => null };

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/',
        component: Dummy,
        children: [
          {
            path: 'history',
            component: Dummy,
            children: [
              { path: 'cmp/:hash1/:hash2', name: 'history-compare', component: Dummy },
              { path: ':hash/files', name: 'history-revision-files', component: Dummy },
            ],
          },
        ],
      },
    ],
  });
}

async function waitForRoute(router, name) {
  for (let i = 0; i < 20; i += 1) {
    if (router.currentRoute.value.name === name) return;
    await new Promise(resolve => setTimeout(resolve, 0));
  }
  throw new Error(`route did not reach "${name}" (stayed at "${router.currentRoute.value.name}")`);
}

function makeMountOptions(props, router) {
  return {
    props,
    global: {
      plugins: [router],
      stubs: {
        'component-filter-records-form': true,
        'component-format-hash': true,
        'component-format-datetime': true,
        'diff-record': true,
      },
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('page_version_compare', () => {
  it('loads history on mount so revision metadata and prev/next links are available', async () => {
    stubFetchOk();
    const repoActions = makeRepoActions();
    const repoStatus = { historyData: { history: [], head: null } };
    const router = makeRouter();

    mount(View, makeMountOptions({ hashLeft: 'aaa', hashRight: 'bbb', repoStatus, repoActions }, router));
    await flushPromises();

    expect(repoActions.ensureHistoryFresh).toHaveBeenCalledTimes(1);
  });

  it('refetches the diff when hashLeft/hashRight change', async () => {
    const diffBytes = makeCombinedDiffBytes([
      'docs/project-context.md',
      'src/textconv/processors/markitdown/requirements.txt',
    ]);
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      arrayBuffer: async () => diffBytes.slice().buffer,
    })));

    const repoActions = makeRepoActions();
    const repoStatus = { historyData: { history: [], head: null } };
    const router = makeRouter();

    const wrapper = mount(View, makeMountOptions({ hashLeft: 'aaa', hashRight: 'bbb', repoStatus, repoActions }, router));
    await flushPromises();

    expect(repoActions.executeGitBinaryCommand).toHaveBeenCalledTimes(1);
    const firstArgs = repoActions.executeGitBinaryCommand.mock.calls[0][0];
    expect(firstArgs).toContain('--stat');
    expect(firstArgs.slice(-2)).toEqual(['aaa', 'bbb']);

    await wrapper.setProps({ hashLeft: 'ccc', hashRight: 'ddd' });
    await flushPromises();

    expect(repoActions.executeGitBinaryCommand).toHaveBeenCalledTimes(2);
    const secondArgs = repoActions.executeGitBinaryCommand.mock.calls[1][0];
    expect(secondArgs).toContain('--stat');
    expect(secondArgs.slice(-2)).toEqual(['ccc', 'ddd']);
  });

  it('renders the --stat block above the records', async () => {
    const diffBytes = makeCombinedDiffBytes(
      [
        'docs/project-context.md',
        'src/textconv/processors/markitdown/requirements.txt',
      ],
      ' docs/project-context.md | 3 ++-\n src/textconv/processors/markitdown/requirements.txt | 1 +\n 2 files changed, 3 insertions(+), 1 deletion(-)\n',
    );
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      arrayBuffer: async () => diffBytes.slice().buffer,
    })));

    const repoActions = makeRepoActions();
    const repoStatus = { historyData: { history: [], head: null } };
    const router = makeRouter();

    const wrapper = mount(View, makeMountOptions({ hashLeft: 'aaa', hashRight: 'bbb', repoStatus, repoActions }, router));
    await flushPromises();

    const statBlock = wrapper.find('.mdm-git-gui-historydiff-stat');
    expect(statBlock.exists()).toBe(true);
    expect(statBlock.text()).toContain('docs/project-context.md');
    expect(statBlock.text()).toContain('2 files changed, 3 insertions(+), 1 deletion(-)');

    const addSpans = statBlock.findAll('.mdm-git-gui-historydiff-stat-add');
    const delSpans = statBlock.findAll('.mdm-git-gui-historydiff-stat-del');
    expect(addSpans.length).toBeGreaterThan(0);
    expect(delSpans.length).toBeGreaterThan(0);
  });
  describe('prev/next compare links', () => {
    // history is newest-first: A (newest) -> B -> C -> D (oldest)
    const history = [
      { hash: 'A' },
      { hash: 'B' },
      { hash: 'C' },
      { hash: 'D' },
    ];

    it('navigates from the left "compare with prev" link to the previous revision', async () => {
      stubFetchOk();
      const repoActions = makeRepoActions();
      const repoStatus = { historyData: { history, head: 'A' } };
      const router = makeRouter();

      const wrapper = mount(View, makeMountOptions({ hashLeft: 'B', hashRight: 'D', repoStatus, repoActions }, router));
      await flushPromises();

      const prevLink = wrapper.find('.revision-nav-prev');
      expect(prevLink.exists()).toBe(true);
      expect(prevLink.classes()).not.toContain('is-hidden');

      await prevLink.trigger('click');
      await waitForRoute(router, 'history-compare');
      expect(router.currentRoute.value.params).toEqual({ hash1: 'C', hash2: 'B' });
    });

    it('navigates from the right "Compare with next" link to the next revision', async () => {
      stubFetchOk();
      const repoActions = makeRepoActions();
      const repoStatus = { historyData: { history, head: 'A' } };
      const router = makeRouter();

      const wrapper = mount(View, makeMountOptions({ hashLeft: 'B', hashRight: 'D', repoStatus, repoActions }, router));
      await flushPromises();

      const nextLink = wrapper.find('.revision-nav-next');
      expect(nextLink.exists()).toBe(true);
      expect(nextLink.classes()).not.toContain('is-hidden');

      await nextLink.trigger('click');
      await waitForRoute(router, 'history-compare');
      expect(router.currentRoute.value.params).toEqual({ hash1: 'D', hash2: 'C' });
    });

    it('reserves the prev-link slot (hidden) when there is no previous revision', async () => {
      stubFetchOk();
      const repoActions = makeRepoActions();
      const repoStatus = { historyData: { history, head: 'A' } };
      const router = makeRouter();

      // D is the oldest revision, so the left side has no previous revision.
      const wrapper = mount(View, makeMountOptions({ hashLeft: 'D', hashRight: 'C', repoStatus, repoActions }, router));
      await flushPromises();

      const prevLink = wrapper.find('.revision-nav-prev');
      expect(prevLink.exists()).toBe(true);
      expect(prevLink.classes()).toContain('is-hidden');
    });

    it('reserves the next-link slot (hidden) when there is no next revision', async () => {
      stubFetchOk();
      const repoActions = makeRepoActions();
      const repoStatus = { historyData: { history, head: 'A' } };
      const router = makeRouter();

      // A is the newest revision, so the right side has no next revision.
      const wrapper = mount(View, makeMountOptions({ hashLeft: 'B', hashRight: 'A', repoStatus, repoActions }, router));
      await flushPromises();

      const nextLink = wrapper.find('.revision-nav-next');
      expect(nextLink.exists()).toBe(true);
      expect(nextLink.classes()).toContain('is-hidden');
    });
  });

  describe('files link in revision banners', () => {
    it('shows a folder link that opens the files view for the revision', async () => {
      stubFetchOk();
      const repoActions = makeRepoActions();
      const repoStatus = {
        historyData: {
          history: [
            { hash: 'A', author: 'a', message: 'm', timestamp: new Date() },
            { hash: 'B', author: 'b', message: 'm', timestamp: new Date() },
          ],
          head: 'A',
        },
      };
      const router = makeRouter();

      const wrapper = mount(View, makeMountOptions({ hashLeft: 'B', hashRight: 'A', repoStatus, repoActions }, router));
      await flushPromises();

      const leftLink = wrapper.find('.revision-left .revision-files-link');
      const rightLink = wrapper.find('.revision-right .revision-files-link');
      expect(leftLink.exists()).toBe(true);
      expect(rightLink.exists()).toBe(true);

      await leftLink.trigger('click');
      await waitForRoute(router, 'history-revision-files');
      expect(router.currentRoute.value.params).toEqual({ hash: 'B' });
    });

    it('hides the folder link for local-only (worktree/index) revisions', async () => {
      stubFetchOk();
      const repoActions = makeRepoActions();
      const repoStatus = {
        historyData: {
          history: [
            { hash: 'A', author: 'a', message: 'm', timestamp: new Date() },
          ],
          head: 'A',
        },
      };
      const router = makeRouter();

      // index is a local-only revision, so its banner has no folder link.
      const wrapper = mount(View, makeMountOptions({ hashLeft: 'A', hashRight: 'index', repoStatus, repoActions }, router));
      await flushPromises();

      const leftLink = wrapper.find('.revision-left .revision-files-link');
      const rightLink = wrapper.find('.revision-right .revision-files-link');
      expect(leftLink.exists()).toBe(true);
      expect(rightLink.exists()).toBe(false);
    });
  });

});
