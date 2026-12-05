
import { ref, watch, computed } from 'vue';

import './styles.css';
import openFilePicker from './widget';
import logErr from '../_log_error_proxy';

const Component = {

  inheritAttrs: false,

  props: {
    // Same basic API as a native input.
    value: {
      type: [String, Number],
      default: '',
    },

    // Vue 3 v-model API.
    modelValue: {
      type: [String, Number],
      default: undefined,
    },

    // What the picker should return: a folder/location ('directory') or a file
    // ('file'). In 'file' mode, pasting a folder path navigates into it; pasting
    // a file path selects it. In 'directory' mode, a folder path selects it.
    mode: {
      type: String,
      default: 'directory',
    },

    // Optional final-path validator: (path) => errorMessageOrNull.
    validate: {
      type: Function,
      default: null,
    },
  },

  emits: [
    'input',
    'change',
    'update:modelValue',
    'focus',
    'blur',
  ],

  template: `
    <span class="mdmreport-control mdm-ui-filepicker-input" :class="attrs.class">
      <input
        v-bind="inputAttrs"

        type="text"
        :value="getInputValue()"

        @input="onInput"
        @change="onChange"
        @focus="onFocus"
        @blur="onBlur"
        @click="openPicker"

        ref="inputEl"
      />
      <button
        type="button"
        class="mdm-ui-filepicker-browse"
        title="Browse…"
        aria-label="Browse…"
        @click.stop="openPicker"
      ><i class="ri-folder-open-line" aria-hidden="true"></i></button>
    </span>
  `,

  setup(props, { emit, attrs }) {

    function hasValue(value) {
      if (typeof value === 'number') return true;
      if (typeof value === 'string') return !(/^\s*$/.test(value));
      return !!value;
    }

    function getExternalValue() {
      if (props.modelValue !== undefined) {
        return props.modelValue;
      }
      return props.value;
    }

    const inputEl = ref(null);
    const internalValue = ref(getExternalValue());

    // The `.mdmreport-control` class must land on the wrapper (so it draws the
    // shared control border/padding), while native attributes like `placeholder`
    // and `id` belong on the inner input — same contract as `input_regex_text`.
    const inputAttrs = computed(() => {
      const { class: _class, ...rest } = attrs;
      return rest;
    });

    watch(
      () => props.modelValue,
      (value) => {
        if (value !== undefined) {
          internalValue.value = value;
        }
      }
    );

    watch(
      () => props.value,
      (value) => {
        if (props.modelValue === undefined) {
          internalValue.value = value;
        }
      }
    );

    function getValue() {
      return internalValue.value;
    }

    function getInputValue() {
      return hasValue(getValue()) ? `${getValue()}` : '';
    }

    function makeEvent(value) {
      return {
        target: {
          value,
        },
      };
    }

    function setValue(value) {
      internalValue.value = value;
      emit('input', makeEvent(value));
      emit('update:modelValue', value);
    }

    function onInput(event) {
      // The input is a real, editable text field: typing or pasting a path
      // updates the model directly, exactly like a native input. The browse
      // popup is only an enhancement on top of this.
      setValue(`${event.target.value}`);
    }

    function onChange(event) {
      // Also commit on `change` (fires on blur) so a value that arrived without
      // an `input` event — set programmatically, or browser autofill — still
      // lands in the model before the surrounding form is submitted.
      const value = `${event.target.value}`;
      internalValue.value = value;
      emit('change', makeEvent(value));
      emit('update:modelValue', value);
    }

    function onFocus(event) {
      emit('focus', event);
    }

    function onBlur(event) {
      emit('blur', event);
    }

    /*
     * Clicking the input (or the browse button) opens the file picker popup. The
     * popup resolves with the selected path (a folder or a file, per `mode`) or
     * rejects with null when cancelled. On success we update the value exactly
     * like the range pickers do, writing it back into the editable input.
     */
    async function openPicker(event) {
      const currentValue = internalValue.value;

      let result = null;
      try {
        result = await openFilePicker({
          value: currentValue,
          inputEl: inputEl.value || event.target,
          event,
          mode: props.mode,
          validate: props.validate || null,
        });
      } catch (e) {
        if (e instanceof Error) {
          logErr(e);
          logErr('Failed opening ui widget for file picker');
          throw e;
        }
        // non-Error rejection = cancel
      }

      if (result == null) {
        return;
      }

      setValue(result);
      emit('change', makeEvent(result));
    }

    return {
      attrs,
      inputAttrs,
      getInputValue,
      onInput,
      onChange,
      onFocus,
      onBlur,
      openPicker,
    };
  },

};

export default Component;
