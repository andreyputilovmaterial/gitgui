import { describe, it, expect, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { diff } from '@/lib/myers-diff/src/index';

import DiffView from './diffview.js';

const Dummy = { template: '<div></div>' };

function makeSide(lines, hash) {
  return {
    text: `${lines.join('\n')}\n`,
    headers: [],
    headersRecognized: { type: 'text', hash, bytes_consumed: 123 },
  };
}

function makeMount(overrides = {}) {
  const repoActions = {
    diff: vi.fn(diff),
    logError: vi.fn(),
    ...overrides.repoActions,
  };
  const props = {
    filepath: 'file.txt',
    getTextconvOutputsLeft: vi.fn(async () => makeSide(['a', 'b', 'c', 'd', 'e'], 'h-left')),
    getTextconvOutputsRight: vi.fn(async () => makeSide(['a', 'b', 'c', 'd', 'x'], 'h-right')),
    repoStatus: {
      config: {
        settings: {
          diff: {
            memorysave_lines_limit: 3,
            memorysave_chars_per_line_limit: 100,
            context_include_beforeafter: 1,
            context_min_hide: 1,
          },
        },
      },
    },
    repoActions,
    reloadKey: 0,
    ...overrides.props,
  };
  const wrapper = mount(DiffView, {
    props,
    global: {
      stubs: {
        'component-format-filesize': Dummy,
      },
    },
  });
  return { wrapper, repoActions };
}

describe('diffview memory-save gate + replay force', () => {
  it('defers an over-limit automatic load', async () => {
    const { wrapper, repoActions } = makeMount();
    await flushPromises();

    expect(wrapper.vm.memorysave).toBe(true);
    expect(wrapper.text()).toContain('Diff not computed');
    expect(repoActions.diff).not.toHaveBeenCalled();
  });

  it('force-computes on an explicit replay', async () => {
    const { wrapper, repoActions } = makeMount();
    await flushPromises();
    expect(wrapper.vm.memorysave).toBe(true);

    await wrapper.setProps({ reloadKey: 1 });
    await flushPromises();
    // Allow the 30ms settle inside prepareDiffs to elapse.
    await new Promise((resolve) => setTimeout(resolve, 50));
    await flushPromises();

    expect(repoActions.diff).toHaveBeenCalled();
    expect(wrapper.vm.memorysave).toBe(false);
    expect(wrapper.vm.lines).toBeTruthy();
  });
});
