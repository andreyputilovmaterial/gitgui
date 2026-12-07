import { describe, it, expect, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { createRouter, createMemoryHistory } from 'vue-router';

import View from './index.js';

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
        'component-format-hash': true,
        'component-format-datetime': true,
        'files-records': true,
      },
    },
  };
}

describe('page_files_within_revision_list', () => {
  it('refetches the file list when the hash changes', async () => {
    const executeGitCommand = vi.fn(async () => ({
      exit_code: 0,
      stderr: '',
      stdout: 'docs/project-context.md\nsrc/main.py\n',
    }));
    const repoActions = {
      executeGitCommand,
      ensureHistoryFresh: vi.fn(async () => {}),
      logError: vi.fn(),
    };
    const repoStatus = {};
    const router = makeRouter();

    const wrapper = mount(View, makeMountOptions({ hash: 'aaa', repoStatus, repoActions }, router));
    await flushPromises();

    expect(executeGitCommand).toHaveBeenCalledTimes(1);
    const firstArgs = executeGitCommand.mock.calls[0][0];
    expect(firstArgs[firstArgs.length - 1]).toBe('aaa');

    await wrapper.setProps({ hash: 'bbb' });
    await flushPromises();

    expect(executeGitCommand).toHaveBeenCalledTimes(2);
    const secondArgs = executeGitCommand.mock.calls[1][0];
    expect(secondArgs[secondArgs.length - 1]).toBe('bbb');
  });

  it('shows author, date/time and commit message for the revision', async () => {
    const executeGitCommand = vi.fn(async () => ({
      exit_code: 0,
      stderr: '',
      stdout: 'docs/project-context.md\n',
    }));
    const ensureHistoryFresh = vi.fn(async () => {});
    const repoActions = { executeGitCommand, ensureHistoryFresh, logError: vi.fn() };
    const repoStatus = {
      historyData: {
        history: [
          {
            hash: 'aaa',
            author: 'Jane Doe',
            message: 'Add project context',
            timestamp: new Date('2026-11-10T09:24:52Z'),
          },
        ],
      },
    };

    const router = makeRouter();

    const wrapper = mount(View, makeMountOptions({ hash: 'aaa', repoStatus, repoActions }, router));
    await flushPromises();

    expect(ensureHistoryFresh).toHaveBeenCalledTimes(1);

    const text = wrapper.text();
    expect(text).toContain('Date/time:');
    expect(text).toContain('Author:');
    expect(text).toContain('Commit message:');
    expect(text).toContain('Jane Doe');
    expect(text).toContain('Add project context');
  });

  it('renders a "Compare with previous" link that navigates to the previous revision', async () => {
    const executeGitCommand = vi.fn(async () => ({ exit_code: 0, stderr: '', stdout: '' }));
    const repoActions = { executeGitCommand, ensureHistoryFresh: vi.fn(async () => {}), logError: vi.fn() };
    const repoStatus = {
      historyData: {
        history: [
          { hash: 'A', author: 'a', message: 'm', timestamp: new Date() },
          { hash: 'B', author: 'b', message: 'm', timestamp: new Date() },
          { hash: 'C', author: 'c', message: 'm', timestamp: new Date() },
        ],
      },
    };
    const router = makeRouter();

    const wrapper = mount(View, makeMountOptions({ hash: 'B', repoStatus, repoActions }, router));
    await flushPromises();

    const link = wrapper.find('.revision-compare-link');
    expect(link.exists()).toBe(true);
    expect(link.classes()).not.toContain('is-hidden');

    await link.trigger('click');
    await waitForRoute(router, 'history-compare');
    expect(router.currentRoute.value.params).toEqual({ hash1: 'C', hash2: 'B' });
  });

  it('reserves the link slot (hidden) when there is no previous revision', async () => {
    const executeGitCommand = vi.fn(async () => ({ exit_code: 0, stderr: '', stdout: '' }));
    const repoActions = { executeGitCommand, ensureHistoryFresh: vi.fn(async () => {}), logError: vi.fn() };
    const repoStatus = {
      historyData: {
        history: [
          { hash: 'A', author: 'a', message: 'm', timestamp: new Date() },
          { hash: 'C', author: 'c', message: 'm', timestamp: new Date() },
        ],
      },
    };
    const router = makeRouter();

    // C is the oldest revision, so there is no previous revision.
    const wrapper = mount(View, makeMountOptions({ hash: 'C', repoStatus, repoActions }, router));
    await flushPromises();

    const link = wrapper.find('.revision-compare-link');
    expect(link.exists()).toBe(true);
    expect(link.classes()).toContain('is-hidden');
  });

});
