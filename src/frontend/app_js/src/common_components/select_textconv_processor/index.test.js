import { describe, it, expect } from 'vitest';
import { mount } from '@vue/test-utils';

import Component from './index.js';

describe('select_textconv_processor', () => {
  it('renders an "auto" option plus each processor', () => {
    const wrapper = mount(Component, { props: { processors: ['text', 'binary', 'mdd'] } });
    const options = wrapper.findAll('option').map(o => o.element.value);
    expect(options).toEqual(['', 'text', 'binary', 'mdd']);
  });

  it('hides the "auto" option once a recognized processor is selected', () => {
    const wrapper = mount(Component, { props: { modelValue: 'text', processors: ['text', 'binary'] } });
    const options = wrapper.findAll('option').map(o => o.element.value);
    expect(options).toEqual(['text', 'binary']);
  });

  it('falls back to showing "auto" for an unrecognized value', () => {
    const wrapper = mount(Component, { props: { modelValue: 'unknown', processors: ['text', 'binary'] } });
    const options = wrapper.findAll('option').map(o => o.element.value);
    expect(options).toEqual(['', 'text', 'binary']);
    expect(wrapper.find('select').element.value).toBe('');
  });

  it('emits update:modelValue when the select changes', async () => {
    const wrapper = mount(Component, { props: { processors: ['text'] } });
    await wrapper.find('select').setValue('text');
    expect(wrapper.emitted('update:modelValue')).toEqual([['text']]);
  });

  it('emits replay when the button is clicked', async () => {
    const wrapper = mount(Component, { props: { processors: ['text'] } });
    await wrapper.find('button').trigger('click');
    expect(wrapper.emitted('replay')).toHaveLength(1);
  });
});
