import { describe, it, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import { createRouter, createMemoryHistory } from 'vue-router';

import Record from './component_record.js';

const Dummy = { template: '<div></div>' };

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: { render: () => null } }],
  });
}

function mountRecord({ hash = 'abc', showCompareControls = true } = {}) {
  return mount(Record, {
    props: {
      hash,
      author: 'Author',
      message: 'Message',
      timestamp: new Date(),
      formVerCompareFields: { compareLeft: '', compareRight: '' },
      componentRecordsFiltData: {},
      repoStatus: { historyData: {} },
      repoActions: {},
      showCompareControls,
    },
    global: {
      plugins: [makeRouter()],
      stubs: {
        'component-format-hash': Dummy,
        'component-format-datetime': Dummy,
      },
    },
  });
}

describe('page_revisions_list component_record compare controls', () => {
  it('renders compare radios when showCompareControls is true', () => {
    const wrapper = mountRecord({ showCompareControls: true });

    expect(wrapper.find('.form-fields-compare-left').exists()).toBe(true);
    expect(wrapper.find('.form-fields-compare-right').exists()).toBe(true);
  });

  it('hides compare radios when showCompareControls is false', () => {
    const wrapper = mountRecord({ showCompareControls: false });

    expect(wrapper.find('.form-fields-compare-left').exists()).toBe(false);
    expect(wrapper.find('.form-fields-compare-right').exists()).toBe(false);
  });
});
