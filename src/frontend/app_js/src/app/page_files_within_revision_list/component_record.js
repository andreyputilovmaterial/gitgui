
import { ref, h } from 'vue';

import { makeFetchResponseErrorMessage } from '@/common_defs/helper_functions.js';

import PageFileView from '@/app/window_fileviewer/index.js';
import { recordsFilterClasses } from '@/common_components/filter_records_form/index.js';

import './style.css';





const Record = {
  props: [
    'filepath',
    'hash',
    'componentRecordsFiltData',
    'showBulkRestoreCheckbox',
    'bulkRestoreVModel',
    'repoStatus',
    'repoActions',
  ],
  // <input type="checkbox" id="vehicle2" name="vehicle2" value="Car">
  template: `
<div :class="[...['files-record','mdm-ui-record'],...recordsFilterClasses(componentRecordsFiltData)]" :key="filepath" :data-recordsfilter-filepath="filepath">
  <div class="error">{{ error }}</div>
  <div v-if="showBulkRestoreCheckbox" class="mdmreport-controls-group bulk-restore-checkbox-outer"><input v-model="bulkRestoreVModel.checked" class="bulk-restore-checkbox mdmreport-control" type="checkbox" :value="filepath"></div>
  <span class="link-view-file mdm-ui-record-col-view-file mdm-ui-record-col-1" title="View file"><span class="label">View file: </span><a @click.prevent="navigateFileViewPage" href="#!"><i class="ri-file-text-line"></i></a></span>
  <span class="link-download-file mdm-ui-record-col-download-file mdm-ui-record-col-2" title="Download file"><component-loader-spinner v-if="fileDownloadLinkBusy" /><span class="label">Download file: </span><a @click.prevent="handleDownloadFile" href="#!" download><i class="ri-folder-download-line"></i></a></span>
  <span class="filepath mdm-ui-record-col-filepath mdm-ui-record-col-3" title="File path"><span class="label">File path: </span>{{ filepath }}</span>
</div>
`,
  setup(props) {

    const error = ref('');
    const fileViewLinkWindowIsOpen = ref(false);
    const fileDownloadLinkBusy = ref(false);;

    const navigateFileViewPage = async () => {
      if( fileViewLinkWindowIsOpen.value )
        return;
      fileViewLinkWindowIsOpen.value = true;
      error.value = '';
      try {
        await props.repoActions.createModal(h(PageFileView,{
          ...props,
          resourcepath: `${props.hash}:${props.filepath}`,
          onDownload: downloadFile,
        }));
      } catch(e) {
        if( e instanceof Error ) {
          props.repoActions.logError(`Failed to open file viewer: history-file-view/${props?.hash}: ${e}`);
          error.value = e;
          throw e;
        }
        // non-Error rejection = user closed the modal (cancel)
      } finally {
        fileViewLinkWindowIsOpen.value = false;
      }
    };

    const downloadFile = async () => {
      const jobData = await props.repoActions.executeGitBinaryCommand(['git','cat-file','blob',`${props.hash}:${props.filepath}`],{is_interactive:true,});
      await jobData.promiseDownloadLinkReady;
      const filename = `${props.filepath}`.split('/').pop();
      const downloadUrl = jobData.getDownloadUrl(filename);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = filename;
      a.click();
    };

    const handleDownloadFile = async () => {
      // git show <revision>:<path>
      // git cat-file blob
      try {
        fileDownloadLinkBusy.value = true;
        error.value = '';
        await downloadFile();
        error.value = '';
      } catch(e) {
        props.repoActions.logError(`Failed fetching file for hash "${props.hash}", path "${props.filepath}": ${e}`);
        error.value = e;
        throw e;
      } finally {
        fileDownloadLinkBusy.value = false;
      }
    };

    return {
      navigateFileViewPage,
      handleDownloadFile,
      fileDownloadLinkBusy,
      error,
      recordsFilterClasses,
    };
  },
};

export default Record;
