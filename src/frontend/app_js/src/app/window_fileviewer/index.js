
import { ref, onMounted } from 'vue';

import './style.css';








const View = {
  props: [
    'resourcepath',
    'size',
    'contentHeaders',
    'headersRecognized',
    'contentAsText',
    'repoStatus',
    'repoActions',
    'resolve','reject', /* could both be called to close this window - parent will destroy the component once called */
  ],
  template: `
<div class="mdm-git-gui-fileview">
  <form  @submit.prevent="resolve" :class="isFailed ? 'mdm-textconv-failed' : ''">
    <fieldset class="mdmreport-controls">
      <h2><template v-if="resourcepathRevisionPart">View file <span class="resource resource-filepath">{{ resourcepathFilepathPart }}</span> from revision <span class="resource resource-revision">{{ resourcepathRevisionPart }}</span></template><template v-else>View file <span class="resource resource-resourcepath">{{ resourcepath }}</span></template></h2>
      <div class="error">{{ error }}</div>
      <div class="stats" v-if="['number','string'].includes(typeof size)"><span title="How many bytes were read by textconv utility - not necessarily the full size of file">File size<sup>*</sup>: </span><component-format-filesize :size="size" /></div>
      <div class="stats" v-if="!!headersRecognized?.type">
        <div>Textconv processor: {{ headersRecognized?.type }}</div>
        <a v-if="!showAllHeaders" class="mdm-git-gui-fileview-headers-toggle" href="#!" @click.prevent="showAllHeaders = true">show all headers</a>
        <div v-else class="mdm-git-gui-fileview-headers">
          <div v-for="(header, i) in contentHeaders" :key="i" class="mdm-git-gui-fileview-header">{{ header }}</div>
        </div>
      </div>
      <textarea readonly disabled class="mdm-git-gui-filecontents">{{ contentAsText }}</textarea>
      <div><button type="submit" class="mdm-btn mdm-modal-close">Close</button></div>
    </fieldset>
  </form>
</div>
`,
  components: {
  },
  setup(props) {

    const error = ref('');
    const isPathWithRevision = v => /^(\w+):(.*)/.test(`${v}`);
    const resourcepathRevisionPart = ref( isPathWithRevision(props.resourcepath) ? `${props.resourcepath}`.replace(/^(\w+):(.*)$/,'$1') : null );
    const resourcepathFilepathPart = ref( isPathWithRevision(props.resourcepath) ? `${props.resourcepath}`.replace(/^(\w+):(.*)$/,'$2') : props.resourcepath );
    const isFailed = ref(Object.keys(props?.headersRecognized || {}).includes('error'));
    const showAllHeaders = ref(false);

    onMounted(async () => {
      await Promise.all([
        // getFilesList(),
      ])
    });

    return {
      error,
      resourcepathRevisionPart,
      resourcepathFilepathPart,
      isFailed,
      isPathWithRevision,
      showAllHeaders,
    };
  },
};

export default View;
