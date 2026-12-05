
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';

vi.mock('../widget.js', () => ({
  default: vi.fn(),
}));

import openFilePicker from '../widget.js';
import Component from '../index.js';

beforeEach(() => {
  openFilePicker.mockReset();
});

describe('input_filepicker component', () => {
  it('renders an editable text input and a browse button', () => {
    const wrapper = mount(Component);
    const input = wrapper.find('input[type="text"]');
    expect(input.exists()).toBe(true);
    expect(input.attributes('readonly')).toBeUndefined();
    expect(wrapper.find('.mdm-ui-filepicker-browse').exists()).toBe(true);
  });

  it('emits the typed path through input and update:modelValue', async () => {
    const wrapper = mount(Component);
    await wrapper.find('input').setValue('/Users/andrej/tmp');

    expect(wrapper.emitted('input')[0][0].target.value).toBe('/Users/andrej/tmp');
    expect(wrapper.emitted('update:modelValue')[0][0]).toBe('/Users/andrej/tmp');
  });

  it('opens the picker from the browse button and commits the result', async () => {
    openFilePicker.mockResolvedValue('/chosen/folder');
    const wrapper = mount(Component);

    await wrapper.find('.mdm-ui-filepicker-browse').trigger('click');
    await flushPromises();

    expect(openFilePicker).toHaveBeenCalledTimes(1);
    expect(wrapper.emitted('input')[0][0].target.value).toBe('/chosen/folder');
    expect(wrapper.emitted('update:modelValue')[0][0]).toBe('/chosen/folder');
  });

  it('opens the picker when the input itself is clicked and commits the result', async () => {
    openFilePicker.mockResolvedValue('/chosen/folder');
    const wrapper = mount(Component);

    await wrapper.find('input[type="text"]').trigger('click');
    await flushPromises();

    expect(openFilePicker).toHaveBeenCalledTimes(1);
    expect(wrapper.emitted('input')[0][0].target.value).toBe('/chosen/folder');
    expect(wrapper.emitted('update:modelValue')[0][0]).toBe('/chosen/folder');
  });
});
