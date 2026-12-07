
import { ref, computed, onMounted } from 'vue';

import useFetchTask from '@/common_vue_helpers/use_fetch_task';

import './style.css';








const View = {
  props: [
    'resourcepath',
    'params',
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
      <component-textconv-processor-select
        v-model="processorSelection"
        :processors="processors"
        :busy="fetchBusy"
        @replay="replay"
      />
      <template v-if="notReady">Querying data, please wait...</template>
      <template v-else-if="!error">
        <div class="stats" v-if="['number','string'].includes(typeof size)"><span title="How many bytes were read by textconv utility - not necessarily the full size of file">File size<sup>*</sup>: </span><component-format-filesize :size="size" /></div>
        <div class="stats" v-if="!!headersRecognized?.type">
          <div>Textconv processor: {{ headersRecognized?.type }}</div>
          <a v-if="!showAllHeaders" class="mdm-git-gui-fileview-headers-toggle" href="#!" @click.prevent="showAllHeaders = true">show all headers</a>
          <div v-else class="mdm-git-gui-fileview-headers">
            <div v-for="(header, i) in contentHeaders" :key="i" class="mdm-git-gui-fileview-header">{{ header }}</div>
          </div>
        </div>
        <textarea readonly disabled class="mdm-git-gui-filecontents">{{ contentAsText }}</textarea>
      </template>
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

    const isPathWithRevision = v => /^(\w+):(.*)/.test(`${v}`);
    const resourcepathRevisionPart = computed(() => isPathWithRevision(props.resourcepath) ? `${props.resourcepath}`.replace(/^(\w+):(.*)$/,'$1') : null);
    const resourcepathFilepathPart = computed(() => isPathWithRevision(props.resourcepath) ? `${props.resourcepath}`.replace(/^(\w+):(.*)$/,'$2') : props.resourcepath);
    const showAllHeaders = ref(false);
    const downloadBusy = ref(false);
    const downloadError = ref('');
    const processorSelection = ref('');
    const processors = computed(() => props.repoStatus?.config?.info?.textconv_processors || []);

    // Fetch the file content through the shared, replayable `catFileTextconv`
    // operation, so the viewer is configurable (params.processor) and can be
    // re-fetched. The fetch/loading/error lifecycle is uniform (useFetchTask).
    const fetchTask = useFetchTask(
      (resourcepath, params) => props.repoActions.catFileTextconv(resourcepath, null, params)
    );

    const content = computed(() => fetchTask.data.value);
    const contentAsText = computed(() => (content.value && content.value.text) || '');
    const contentHeaders = computed(() => (content.value && content.value.headers) || []);
    const headersRecognized = computed(() => (content.value && content.value.headersRecognized) || {});
    const size = computed(() => (headersRecognized.value && headersRecognized.value.bytes_consumed) || undefined);
    const isFailed = computed(() => Object.keys(headersRecognized.value || {}).includes('error'));

    // One error line: the content fetch error takes precedence; the download
    // action reports its own error into downloadError.
    const error = computed(() => fetchTask.error.value || downloadError.value);

    const handleDownload = async () => {
      if( typeof props.onDownload!=='function' )
        return;
      try {
        downloadBusy.value = true;
        downloadError.value = '';
        await props.onDownload();
        downloadError.value = '';
      } catch(e) {
        if( e instanceof Error ) {
          props.repoActions.logError(`Failed to download file: ${e}`);
          downloadError.value = e;
        }
      } finally {
        downloadBusy.value = false;
      }
    };

    // Fetch (or re-fetch) the content with the given textconv processor. When
    // running in "auto" mode ('' / undefined), reflect the processor that was
    // actually chosen back into the dropdown.
    const load = async (processor) => {
      const params = (processor && processors.value.includes(processor)) ? { processor } : undefined;
      const content = await fetchTask.execute(props.resourcepath, params);
      const actual = content && content.headersRecognized && content.headersRecognized.type;
      if( actual && processors.value.includes(actual) )
        processorSelection.value = actual;
      return content;
    };

    const replay = async () => {
      try {
        await load(processorSelection.value);
      } catch {
        // catFileTextconv already reported the failure via repoActions.logError;
        // fetchTask.error carries it for the inline display.
      }
    };

    onMounted(async () => {
      try {
        await load(processorSelection.value);
      } catch {
        // reported above
      }
    });

    return {
      error,
      resourcepathRevisionPart,
      resourcepathFilepathPart,
      isFailed,
      showAllHeaders,
      downloadBusy,
      handleDownload,
      notReady: fetchTask.notReady,
      contentAsText,
      contentHeaders,
      headersRecognized,
      size,
      processorSelection,
      processors,
      replay,
      fetchBusy: fetchTask.isBusy,
    };
  },
};

export default View;
