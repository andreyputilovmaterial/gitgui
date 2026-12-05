
import { createApp, ref, computed, nextTick, onMounted } from 'vue';
import logErr from '../_log_error_proxy';
import { inspectPath, listRoots } from './api';

function hasValue(value) {
  if (typeof value === 'number') return true;
  if (typeof value === 'string') return !(/^\s*$/.test(value));
  return !!value;
}

/*
 * Strip surrounding quotes (Windows "copy as path") and whitespace, so a pasted
 * path like `"C:\Users\me\Desktop"` navigates/selects exactly like the bare
 * path. `~` expansion is left to the backend.
 */
function normalizePath(value) {
  if (value == null) return '';
  let result = `${value}`.trim();
  if (result.length >= 2 && result[0] === result[result.length - 1] && (result[0] === '"' || result[0] === "'")) {
    result = result.slice(1, -1).trim();
  }
  return result;
}

const mountToComponent = (targetEl, outerResolve, outerReject, options) => {
  const { value: oldValue, mode = 'directory', validate = null } = options || {};

  const internalPromiseContext = {
    resolve: () => { throw new Error('promise not inited'); },
    reject: () => { throw new Error('promise not inited'); },
    promise: null,
  };
  internalPromiseContext.promise = new Promise((resolve, reject) => {
    internalPromiseContext.resolve = resolve;
    internalPromiseContext.reject = reject;
  });
  internalPromiseContext.promise.then(outerResolve, outerReject);

  const widget = createApp({
    template: `
<form class="mdm-ui-filepicker" @submit.prevent="handleSubmit">
  <div class="mdm-ui-filepicker-topbar">
    <button
      type="button"
      class="mdm-btn mdm-btn-secondary mdm-ui-filepicker-up"
      :disabled="!canGoUp || isBusy"
      title="Up one level"
      aria-label="Up one level"
      @click="goUp"
    ><i class="ri-arrow-up-line" aria-hidden="true"></i></button>
    <input
      class="mdm-ui-filepicker-path"
      type="text"
      v-model="pathText"
      placeholder="Paste or type a path, then press Enter"
      ref="pathInput"
      autocomplete="off"
      spellcheck="false"
    />
  </div>

  <div class="mdm-ui-filepicker-error error" v-if="error">{{ error }}</div>

  <div class="mdm-ui-filepicker-roots" v-if="roots.length">
    <button
      type="button"
      v-for="root in roots"
      :key="root.full_path"
      class="mdm-btn mdm-btn-link mdm-ui-filepicker-root"
      :title="root.full_path"
      @click="navigate(root.full_path)"
    ><i :class="rootIconClass(root)" aria-hidden="true"></i> {{ root.name }}</button>
  </div>

  <div class="mdm-ui-filepicker-list">
    <div class="mdm-ui-filepicker-empty" v-if="!isBusy && entries.length === 0">This folder is empty.</div>
    <button
      type="button"
      v-for="entry in entries"
      :key="entry.full_path"
      class="mdm-ui-filepicker-entry"
      :class="entryClass(entry)"
      :title="entry.full_path"
      @click="onEntryClick(entry)"
      @dblclick="onEntryDblClick(entry)"
    >
      <i :class="entry.type === 'directory' ? 'ri-folder-3-line' : 'ri-file-3-line'" aria-hidden="true"></i>
      <span class="mdm-ui-filepicker-entry-name">{{ entry.name }}</span>
    </button>
  </div>

  <div class="mdm-ui-filepicker-actions">
    <button type="submit" class="mdm-btn mdm-btn-primary" :disabled="isBusy">{{ submitLabel }}</button>
    <button type="button" class="mdm-btn mdm-btn-close" :disabled="isBusy" @click="handleCancel">Cancel</button>
  </div>
  <div class="mdm-ui-filepicker-statusbar" :title="currentDir">{{ currentDir }}</div>
</form>
`,
    setup() {
      const isBusy = ref(false);
      const error = ref('');
      const pathText = ref('');
      const currentDir = ref('');
      const parent = ref(null);
      const entries = ref([]);
      const roots = ref([]);
      const selected = ref(null);
      const pathInput = ref(null);

      const submitLabel = computed(() => mode === 'file' ? 'Select file' : 'Select folder');
      const canGoUp = computed(() => !!parent.value && parent.value !== currentDir.value);

      function rootIconClass(root) {
        if (root.full_path === '/' || /^[a-z]:\\$/i.test(root.full_path)) {
          return 'ri-hard-drive-2-line';
        }
        return 'ri-home-4-line';
      }

      function entryClass(entry) {
        return {
          'mdm-ui-filepicker-entry-selected': !!selected.value && selected.value.full_path === entry.full_path,
          'mdm-ui-filepicker-entry-disabled': mode === 'directory' && entry.type !== 'directory',
        };
      }

      function applyDirectoryResult(result) {
        currentDir.value = result.path;
        parent.value = result.parent || null;
        // The address bar is a "cd"-style prompt, not a mirror of the current
        // folder: it starts blank and is cleared after each navigation.
        pathText.value = '';
        entries.value = Array.isArray(result.entries) ? result.entries : [];
        selected.value = null;
        error.value = '';
      }

      function confirmResolve(path) {
        if (typeof validate === 'function') {
          const validationFailure = validate(path);
          if (validationFailure) {
            error.value = validationFailure;
            return;
          }
        }
        internalPromiseContext.resolve(path);
      }

      async function navigate(dirPath) {
        isBusy.value = true;
        error.value = '';
        try {
          const result = await inspectPath(dirPath);
          if (result.type !== 'directory') {
            error.value = 'That path is not a folder.';
            return;
          }
          applyDirectoryResult(result);
        } catch (e) {
          error.value = e instanceof Error ? e.message : `${e}`;
        } finally {
          isBusy.value = false;
        }
      }

      async function goUp() {
        if (canGoUp.value) {
          await navigate(parent.value);
        }
      }

      async function goToPathOrSelect(rawPath) {
        const path = normalizePath(rawPath);
        if (!path) {
          error.value = 'Please enter a path.';
          return;
        }
        isBusy.value = true;
        error.value = '';
        try {
          // Resolve relative paths against the folder currently shown, exactly
          // like `cd`/`Path(base) / entered`: "tmp" from /Users/andrej means
          // /Users/andrej/tmp, "." stays, ".." goes up.
          const result = await inspectPath(path, currentDir.value);

          if (mode === 'directory') {
            if (result.type === 'directory') {
              // Navigate into the typed folder (do not select yet): the address
              // bar behaves like `cd`, and "Select folder" commits the folder
              // currently shown.
              applyDirectoryResult(result);
            } else {
              error.value = 'That is a file, not a folder. Please choose a folder.';
            }
            return;
          }

          // mode === 'file'
          if (result.type === 'file') {
            confirmResolve(result.path);
            return;
          }
          if (result.type === 'directory') {
            applyDirectoryResult(result);
            return;
          }
          error.value = 'That path is not a file or folder.';
        } catch (e) {
          error.value = e instanceof Error ? e.message : `${e}`;
        } finally {
          isBusy.value = false;
        }
      }
      async function handleSubmit() {
        const entered = normalizePath(pathText.value);
        // A new location was typed into the address bar: navigate into it (like
        // `cd`). This is what makes "paste a path and hit Enter" work.
        // Otherwise commit the current selection/folder.
        if (entered && entered !== currentDir.value) {
          return goToPathOrSelect(entered);
        }
        if (mode === 'file') {
          if (selected.value && selected.value.type === 'file') {
            return confirmResolve(selected.value.full_path);
          }
          error.value = 'Please select a file.';
          return;
        }
        confirmResolve(currentDir.value);
      }

      function handleCancel() {
        internalPromiseContext.reject(null);
      }

      function onEntryClick(entry) {
        if (mode === 'directory' && entry.type !== 'directory') return;
        selected.value = entry;
        error.value = '';
      }

      function onEntryDblClick(entry) {
        if (entry.type === 'directory') {
          navigate(entry.full_path);
          return;
        }
        if (mode === 'file') {
          selected.value = entry;
          confirmResolve(entry.full_path);
        }
      }

      async function loadInitial() {
        isBusy.value = true;
        error.value = '';
        try {
          const [initial, rootEntries] = await Promise.all([
            inspectPath(hasValue(oldValue) ? oldValue : ''),
            listRoots().catch(() => ({ entries: [] })),
          ]);
          roots.value = (rootEntries && rootEntries.entries) || [];

          if (initial.type === 'directory') {
            applyDirectoryResult(initial);
            return;
          }
          if (initial.type === 'file') {
            if (mode === 'file') {
              const parentResult = await inspectPath(initial.parent);
              applyDirectoryResult(parentResult);
              selected.value = initial.entry || { full_path: initial.path, type: 'file' };
            } else {
              const parentResult = await inspectPath(initial.parent);
              applyDirectoryResult(parentResult);
              error.value = 'The selected path is a file, not a folder.';
            }
            return;
          }
          error.value = 'The selected path is not a file or folder.';
        } catch (e) {
          error.value = e instanceof Error ? e.message : `${e}`;
        } finally {
          isBusy.value = false;
        }
      }

      onMounted(async () => {
        await Promise.all([
          loadInitial(),
        ]);
        await nextTick();
        pathInput.value?.focus();
      });

      return {
        isBusy,
        error,
        pathText,
        currentDir,
        entries,
        roots,
        selected,
        pathInput,
        submitLabel,
        canGoUp,
        rootIconClass,
        entryClass,
        handleSubmit,
        handleCancel,
        goUp,
        navigate,
        onEntryClick,
        onEntryDblClick,
      };
    },
  });
  internalPromiseContext.promise.finally(() => { widget.unmount(); });
  widget.mount(targetEl);
};

export default mountToComponent;
