
import { ref, h, computed } from 'vue';

import PageFileView from '@/app/window_fileviewer/index.js';
import { recordsFilterClasses } from '@/common_components/filter_records_form/index.js';

import './style.css';





const Record = {
  props: [
    'namespace',
    'filepath',
    'fullFilepath',
    'type',
    'size',
    'modifiedAt',
    'metadataChangedAt',
    'createdAt',
    'navigate',
    'componentRecordsFiltData',
    'repoStatus',
    'repoActions',
  ],
  template: `
<div
  :class="[
    ...['files-record','mdm-ui-record'],
    ...(!!fileModifiedWorkingTree||!!fileModifiedIndex ? ['files-record-mod'] : []),
    ...(!!fileMergeConflict ? ['files-record-mergeconflict'] : []),
    ...(!!fileTracked ? ['files-record-tracked'] : []),
    ...recordsFilterClasses(componentRecordsFiltData),
  ]"
  :key="filepath"
  :data-recordsfilter-filepath="filepath"
  :title="!fileTracked ? 'Untracked file/directory - ignored per rules in .gitignore' : undefined"
>
  <div class="error">{{ error }}</div>
  <span class="git-status-indicator mdm-ui-record-col-gitstatusindicator mdm-ui-record-col-1 code" :title=" fileTracked ? 'Status' : 'Status (Untracked file/directory - ignored per rules in .gitignore)' ">{{ fileStatus?.index }}{{ fileStatus?.worktree }}</span>
  <span v-if="type==='file'" class="link-view-file mdm-ui-record-col-view-file mdm-ui-record-col-2" :title=" fileTracked ? 'View file' : 'View file (Untracked file/directory - ignored per rules in .gitignore)' ">
    <component-loader-spinner v-if="fileViewLinkBusy && !fileViewLinkWindowIsOpen" />
    <span class="label">View file: </span>
      <a @click.prevent="navigateFileViewPage" href="#!"><i class="ri-file-text-line"></i></a>
    </span>
    <span v-else class="mdm-ui-record-col-view-file mdm-ui-record-col-2"></span>
    <span v-if="type==='file'" class="filepath mdm-ui-record-col-filepath mdm-ui-record-col-3" :title=" fileTracked ? 'File path' : 'File path (Untracked file/directory - ignored per rules in .gitignore)' ">
      <span class="label">File path: </span>
      {{ filepath }}
    </span>
    <a v-else class="filepath mdm-ui-record-col-filepath mdm-ui-record-col-3" href="#!" @click.prevent="navigateInside" :title=" fileTracked ? 'File path' : 'File path (Untracked file/directory - ignored per rules in .gitignore)' ">
      <span class="label">File path: </span>
      {{ filepath }}
    </a>
    <span v-if="type==='file'" class="size mdm-ui-record-col-size mdm-ui-record-col-4" :title=" fileTracked ? 'File size' : 'File size (Untracked file/directory - ignored per rules in .gitignore)' "><component-format-filesize :size="size" /></span>
    <span v-else class="mdm-ui-record-col-size mdm-ui-record-col-4"></span>
  <span class="modifiedat mdm-ui-record-col-modifiedat mdm-ui-record-col-5" :title=" fileTracked ? 'Modified at' : 'Modified at (Untracked file/directory - ignored per rules in .gitignore)' "><component-format-datetime :dt="modifiedAt" /></span>
  <span class="createdat mdm-ui-record-col-createdat mdm-ui-record-col-6" :title=" fileTracked ? 'Created at' : 'Created at (Untracked file/directory - ignored per rules in .gitignore)' "><component-format-datetime :dt="createdAt" /></span>
</div>
`,
  setup(props) {

    const error = ref('');
    const fileViewLinkBusy = ref(false);
    const fileViewLinkWindowIsOpen = ref(false);

    const fileTracked = computed(()=>(props.type==='directory')?props.repoActions.checkFolderTracked(props.filepath):props.repoActions.checkFileTracked(props.filepath));
    const fileStatus = computed(()=>(props.type==='directory')?props.repoActions.checkFolderStatus(props.filepath):props.repoActions.checkFileStatus(props.filepath));
    const fileModifiedWorkingTree = computed(()=>!(fileStatus.value===null) && !(fileStatus.value?.worktree==='.'));
    const fileModifiedIndex = computed(()=>!(fileStatus.value===null) && !(fileStatus.value?.index==='.'));
    const fileMergeConflict = computed(()=>!(fileStatus.value===null) && ((fileStatus.value?.worktree==='U')||(fileStatus.value?.index==='U')));

    const downloadFile = async () => {
      const filename = `${props.filepath}`.split('/').pop();
      const jobData = await props.repoActions.executeGitBinaryCommand(['cat', `${props.filepath}`], {is_interactive:true,});
      await jobData.promiseDownloadLinkReady;
      const downloadUrl = jobData.getDownloadUrl(filename);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = filename;
      a.click();
    };

    const navigateFileViewPage = async () => {
      try {
        fileViewLinkBusy.value = true;
        fileViewLinkWindowIsOpen.value = false;
        const resourcepath = `${props.namespace}:${props.filepath}`;
        const filename = `${props.filepath}`.split('/').pop();

        error.value = '';
        const content = await props.repoActions.catFileTextconv(resourcepath,filename);

        try {
          fileViewLinkWindowIsOpen.value = true;
          await props.repoActions.createModal(h(PageFileView,{
            ...props,
            resourcepath: resourcepath,
            size: content?.headersRecognized?.bytes_consumed,
            contentAsText: content.text,
            contentHeaders: content.headers,
            headersRecognized: content.headersRecognized,
            onDownload: downloadFile,
          }));
        } finally {
          fileViewLinkWindowIsOpen.value = false;
        }

        fileViewLinkBusy.value = false;
        error.value = '';

      } catch(e) {
        if( e instanceof Error ) {
          props.repoActions.logError(`Failed to navigate to file viewer page: ${props?.filepath}: ${e}`);
          error.value = e;
          fileViewLinkBusy.value = false;
          throw e;
        }
        fileViewLinkBusy.value = false;
      } finally {
        fileViewLinkBusy.value = false;
        fileViewLinkWindowIsOpen.value = false;
      }
    };

    const navigateInside = event => {
      try {
        error.value = '';
        if( props.type!=='directory' )
          return false;
        const newPath = `${props.filepath}`;
        props.navigate(newPath);
        // fileNavigateBusy.value = false;
        return false;
      } catch(e) {
        if( e instanceof Error ) {
          props.repoActions.logError(`Failed to navigate to directory: ${props?.filepath}: ${e}`);
          error.value = e;
          // fileNavigateBusy.value = false;
          throw e;
        }
        // fileNavigateBusy.value = false;
      } finally {
        // fileNavigateBusy.value = false;
        // fileNavigateWindowIsOpen.value = false;
      }
    };

    return {
      navigateFileViewPage,
      fileViewLinkBusy,
      fileViewLinkWindowIsOpen,
      navigateInside,
      fileStatus,
      fileModifiedWorkingTree,
      fileModifiedIndex,
      fileMergeConflict,
      fileTracked,
      error,
      recordsFilterClasses,
    };
  },
};

export default Record;
