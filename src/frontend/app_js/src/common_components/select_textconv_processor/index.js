import './style.css';

// A uniform "choose a textconv processor + replay" control, used wherever a
// fetch-and-prepare result can be re-run with a different textconv processor
// (the file viewer modal, and each per-file diff record).
//
// modelValue: '' means "auto" (resolve by extension/magic/heuristic).
// processors: the registered processor type keys (repoStatus.config.info).
// busy:       whether a replay is currently running (disables the button).
// Emits: update:modelValue, replay.
const Component = {
  props: {
    modelValue: { type: String, default: '' },
    processors: { type: Array, default: () => [] },
    busy: { type: Boolean, default: false },
  },
  template: `
<div class="mdm-textconv-processor-select">
  <span class="label">Textconv processor:</span>
  <select
    class="mdm-textconv-processor-select-control"
    :value="modelValue"
    @change="$emit('update:modelValue', $event.target.value)"
  >
    <option value="">auto</option>
    <option v-for="p in processors" :key="p" :value="p">{{ p }}</option>
  </select>
  <button type="button" class="mdm-btn mdm-btn-secondary" :disabled="busy" @click="$emit('replay')">Replay</button>
</div>
`,
  setup() {
    return {};
  },
};

export default Component;
