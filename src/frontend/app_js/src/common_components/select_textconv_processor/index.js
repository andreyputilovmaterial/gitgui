import { computed } from 'vue';

import './style.css';

// A uniform "choose a textconv processor + replay" control, used wherever a
// fetch-and-prepare result can be re-run with a different textconv processor
// (the file viewer modal, and each per-file diff record).
//
// modelValue: '' means "auto" (resolve by extension/magic/heuristic); any other
//             value is a processor key. Once a recognized processor is selected
//             (or reflected back from fetched headers), the "auto" option is no
//             longer shown. An unrecognized value falls back to "auto".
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
    :value="resolvedValue"
    @change="$emit('update:modelValue', $event.target.value)"
  >
    <option v-if="showAuto" value="">auto</option>
    <option v-for="p in processors" :key="p" :value="p">{{ p }}</option>
  </select>
  <button type="button" class="mdm-btn mdm-btn-secondary" :disabled="busy" @click="$emit('replay')">Replay</button>
</div>
`,
  setup(props) {
    const isKnown = (value) => props.processors.includes(value);
    // The select's value must always match one of its <option>s: use the real
    // processor when it is recognized, otherwise fall back to "" (auto).
    const resolvedValue = computed(() => (isKnown(props.modelValue) ? props.modelValue : ''));
    const showAuto = computed(() => !isKnown(props.modelValue));
    return { resolvedValue, showAuto };
  },
};

export default Component;
