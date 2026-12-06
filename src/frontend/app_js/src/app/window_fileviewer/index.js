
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
    'onDownload',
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
      <div class="mdm-git-gui-fileview-actions">
        <button type="submit" class="mdm-btn mdm-modal-close">Close</button>
        <button v-if="!!onDownload" type="button" class="mdm-btn mdm-modal-close mdm-git-gui-fileview-download" :disabled="downloadBusy" @click.prevent="handleDownload">
          <span class="mdm-git-gui-fileview-download-label" :class="{ 'mdm-git-gui-fileview-download-label-busy': downloadBusy }">Download</span>
          <component-loader-spinner v-if="downloadBusy" />
        </button>
      </div>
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
    const downloadBusy = ref(false);

    const handleDownload = async () => {
      if( typeof props.onDownload!=='function' )
        return;
      try {
        downloadBusy.value = true;
        error.value = '';
        await props.onDownload();
        error.value = '';
      } catch(e) {
        if( e instanceof Error ) {
          props.repoActions.logError(`Failed to download file: ${e}`);
          error.value = e;
        }
      } finally {
        downloadBusy.value = false;
      }
    };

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
      downloadBusy,
      handleDownload,
    };
  },
};

export default View;
