
import { describe, it, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';

import FormWrapper from '../index.js';

function makeProps(overrides = {}) {
  return {
    columns: { foo: { label: 'Foo', type: 'text', notReady: true } },
    keyField: 'foo',
    records: [{ foo: 'a' }, { foo: 'b' }],
    needSort: false,
    ...overrides,
  };
}

const globalStubs = {
  'component-input-regextext': {
    props: ['value', 'disabled'],
    template: '<input :disabled="disabled" />',
  },
  'component-input-numericrange': {
    props: ['value', 'disabled'],
    template: '<input :disabled="disabled" />',
  },
  'component-input-datetimerange': {
    props: ['value', 'disabled'],
    template: '<input :disabled="disabled" />',
  },
  'component-loader-inprogress': {
    template: '<span class="spinner-stub" />',
  },
};

describe('filter_records_form notReady columns', () => {
  it('looks normal before the first interaction', () => {
    const wrapper = mount(FormWrapper, {
      props: makeProps(),
      global: { stubs: globalStubs },
    });

    const field = wrapper.find('.mdm-ui-recordsfilter-field');
    expect(field.exists()).toBe(true);
    expect(field.classes()).not.toContain('mdm-ui-recordsfilter-field-locked');
    expect(wrapper.find('.mdm-ui-recordsfilter-field-notready').exists()).toBe(false);
    expect(wrapper.find('input').attributes('disabled')).toBeUndefined();
  });

  it('locks on the first interaction', async () => {
    const wrapper = mount(FormWrapper, {
      props: makeProps(),
      global: { stubs: globalStubs },
    });

    await wrapper.find('.mdm-ui-recordsfilter-field').trigger('pointerdown');
    await nextTick();

    expect(wrapper.find('.mdm-ui-recordsfilter-field').classes()).toContain(
      'mdm-ui-recordsfilter-field-locked',
    );
    expect(wrapper.find('.mdm-ui-recordsfilter-field-notready').exists()).toBe(true);
    expect(wrapper.find('input').attributes('disabled')).toBeDefined();
  });

  it('unlocks when notReady flips back to false', async () => {
    const wrapper = mount(FormWrapper, {
      props: makeProps(),
      global: { stubs: globalStubs },
    });

    await wrapper.find('.mdm-ui-recordsfilter-field').trigger('pointerdown');
    await nextTick();
    expect(wrapper.find('.mdm-ui-recordsfilter-field').classes()).toContain(
      'mdm-ui-recordsfilter-field-locked',
    );

    await wrapper.setProps({
      columns: { foo: { label: 'Foo', type: 'text', notReady: false } },
    });
    await nextTick();

    expect(wrapper.find('.mdm-ui-recordsfilter-field').classes()).not.toContain(
      'mdm-ui-recordsfilter-field-locked',
    );
    expect(wrapper.find('.mdm-ui-recordsfilter-field-notready').exists()).toBe(false);
    expect(wrapper.find('input').attributes('disabled')).toBeUndefined();
  });
});
