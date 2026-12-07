import { describe, it, expect, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';

import Record from './component_record.js';

const Dummy = { template: '<div></div>' };

function makeRepoActions(leftType, rightType) {
  return {
    catFileTextconv: vi.fn(async (blobid) => ({
      headers: [],
      headersRecognized: { type: blobid === 'old' ? leftType : rightType },
      text: '',
    })),
    textconvParseHeaders: vi.fn(async (txt) => ({ headers: [], headersRecognized: {}, text: txt })),
    logError: vi.fn(),
  };
}

function mountRecord({ repoActions, props = {} } = {}) {
  return mount(Record, {
    props: {
      componentRecordsFiltData: {},
      repoStatus: { config: { info: { textconv_processors: ['text', 'binary'] } } },
      repoActions,
      old_mode: '100644',
      new_mode: '100644',
      old_oid: 'old',
      new_oid: 'new',
      status: 'M',
      path: 'file.txt',
      old_path: null,
      new_path: null,
      ...props,
    },
    global: {
      stubs: {
        'component-section-rollup': Dummy,
        'component-textconv-processor-select': Dummy,
        'diff': Dummy,
      },
    },
  });
}

describe('page_version_compare component_record textconv reflection', () => {
  it('reflects a matching processor when both sides agree', async () => {
    const wrapper = mountRecord({ repoActions: makeRepoActions('text', 'text') });

    await wrapper.vm.getTextconvOutputsLeft();
    await wrapper.vm.getTextconvOutputsRight();
    await flushPromises();

    expect(wrapper.vm.processorSelection).toBe('text');
  });

  it('keeps auto when the two sides use different processors', async () => {
    const wrapper = mountRecord({ repoActions: makeRepoActions('text', 'binary') });

    await wrapper.vm.getTextconvOutputsLeft();
    await wrapper.vm.getTextconvOutputsRight();
    await flushPromises();

    expect(wrapper.vm.processorSelection).toBe('');
  });

  it('reflects the single blob side for an added file', async () => {
    const wrapper = mountRecord({
      repoActions: makeRepoActions(undefined, 'text'),
      props: {
        old_mode: '000000',
        new_mode: '100644',
        old_oid: '0000000000000000000000000000000000000000',
        new_oid: 'new',
        status: 'A',
      },
    });

    await wrapper.vm.getTextconvOutputsLeft();
    await wrapper.vm.getTextconvOutputsRight();
    await flushPromises();

    expect(wrapper.vm.processorSelection).toBe('text');
  });
});
