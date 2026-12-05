
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { flushPromises } from '@vue/test-utils';

vi.mock('../api.js', () => ({
  inspectPath: vi.fn(),
  listRoots: vi.fn(),
}));

import { inspectPath, listRoots } from '../api.js';
import mountToComponent from '../component_widget_window.js';

beforeEach(() => {
  inspectPath.mockReset();
  listRoots.mockReset();
  listRoots.mockResolvedValue({ entries: [] });
});

function mountWidget(options = {}) {
  const el = document.createElement('div');
  document.body.appendChild(el);
  mountToComponent(el, () => {}, () => {}, { value: '', mode: 'directory', ...options });
  return el;
}

describe('input_filepicker widget window', () => {
  it('shows the current folder in the status bar after the initial load', async () => {
    inspectPath.mockResolvedValue({
      type: 'directory',
      path: '/Users/andrej',
      parent: '/Users',
      entries: [],
    });

    const el = mountWidget();
    await flushPromises();
    await flushPromises();

    const status = el.querySelector('.mdm-ui-filepicker-statusbar');
    expect(status).not.toBeNull();
    expect(status.textContent).toBe('/Users/andrej');
    el.remove();
  });
});
