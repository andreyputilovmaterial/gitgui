
import { h, ref, computed } from 'vue';

import DiffView from './diffview.js';
import { recordsFilterClasses } from '@/common_components/filter_records_form/index.js';

import './style.css';



// old_mode: "000000",
// new_mode: "100644",
// old_oid: "0000000000000000000000000000000000000000",
// new_oid: "33e0cb25e00b89f3bd9feeb51eb7b62033c54d67",
// status: "A",
// path: "let.me",

// // status:
// A	Added — new file
// M	Modified — file contents and/or mode changed
// D	Deleted — file removed
// R	Renamed — old path → new path
// C	Copied — file copied from another path
// T	Type changed — e.g. regular file ↔ symlink
// U	Unmerged — unresolved merge conflict

// // Permissiom mask:
function gitModeToString(mode) {
  mode = String(mode).padStart(6, "0");

  switch (mode) {
    case "100644":
      return "-rw-r--r--";
    case "100755":
      return "-rwxr-xr-x";
    case "120000":
      return "lrwxrwxrwx";
    case "160000":
      return "gitlink";
    case "000000":
      return "(none)";
    default:
      return mode;
  }
}

function gitStatusToString(status) {
  // A  Added — new file
  // M  Modified — file contents and/or mode changed
  // D  Deleted — file removed
  // R  Renamed — old path → new path
  // C  Copied — file copied from another path
  // T  Type changed — e.g. regular file ↔ symlink
  // U  Unmerged — unresolved merge conflict

  switch (status[0]) {
    case "A":
      return "Added";
    case "M":
      return "Modified";
    case "D":
      return "Deleted";
    case "R":
      return "Renamed";
    case "C":
      return "Copied";
    case "T":
      return "Type changed";
    case "U":
      return "Unmerged";
    default:
      return status;
  }
}


const Status = {
  props: [ 'status' ],
  template: `{{ gitStatusToString(status) }}`,
  setup() {
    return { gitStatusToString };
  },
};

const RecordHeader = {
  props: [
    'status',
    'filepath',
    'old_path',
    'new_path',
  ],
  template: `
<div class="mdm-git-gui-diff-fileheader">
  <span :class="['status', \`status-\${status}\`]"><status :status="status" /></span>
  <span class="filepath"><code>{{ !!old_path||!!new_path ? \`\${old_path||filepath} -> \${new_path||filepath}\` : filepath }}</code></span>
</div>
`,
  components: {
    'status': Status,
  },
  setup() {
    return {};
  },
}

const Record = {
  props: [
    'componentRecordsFiltData',
  	'repoStatus',
  	'repoActions',
  	'old_mode',
  	'new_mode',
  	'old_oid',
  	'new_oid',
  	'status',
    'path',
    'old_path',
    'new_path',
    'repoStatus',
    'repoActions',
  ],
  template: `
<div :class="['diff-record','mdm-ui-record','mdm-git-gui-diff-record',...(isBusy?['is-busy']:[]),...recordsFilterClasses(componentRecordsFiltData)]">
  <component-section-rollup :header="h(RecordHeader,{status,filepath:path,old_path,new_path})" :condensed="false">
    <form class="choose-textconv-params mdm-git-gui-diff-record-inner" action="#!" @submit.prevent="()=>undefined">
      <div class="error" style="color: #900; font-weight: 500;">{{ error }}</div>
      <component-textconv-processor-select
        v-model="processorSelection"
        :processors="processors"
        :busy="isBusy"
        @replay="replay"
      />
      <diff
        :filepath="path"
        :filepathLeft="old_path"
        :filepathRight="new_path"
        :getTextconvOutputsLeft="getTextconvOutputsLeft"
        :getTextconvOutputsRight="getTextconvOutputsRight"
        :repoStatus="repoStatus"
        :repoActions="repoActions"
        :reloadKey="reloadKey"
      />
      <div class="is-busy-overlay">Working on it, please wait...</div>
    </form>
  </component-section-rollup>
</div>
`,
  components: {
    'diff': DiffView,
  },
  setup(props) {

    const error = ref(null);
    const isBusy = ref(false);
    const processorSelection = ref('');
    const reloadKey = ref(0);
    const processors = computed(() => props.repoStatus?.config?.info?.textconv_processors || []);
    // The recognized processor type reported by each side's textconv headers,
    // used to reflect the actually-used processor back into the dropdown once the
    // content arrives. Reset on every replay so a fresh run recomputes it.
    const recognizedTypes = { left: undefined, right: undefined };

    const replay = () => {
      recognizedTypes.left = undefined;
      recognizedTypes.right = undefined;
      reloadKey.value = reloadKey.value + 1;
    };

    function gitEntryType(mode) {
        const m = parseInt(mode, 8);
        if(m===0)
          return "nocontent";
        const type = m & 0o170000;

        switch (type) {
            case 0o100000:
                return "blob";       // regular file
            case 0o120000:
                return "symlink";
            case 0o160000:
                return "gitlink";    // submodule
            case 0o040000:
                return "tree";       // directory
            default:
                return "unknown";
        }
    }

    // Only regular-file sides carry textconv-processable content; the other side
    // of an add/delete/type-change is "no content" (mode 000000), a symlink or a
    // gitlink, none of which produce a meaningful `type` header.
    const leftIsBlob = gitEntryType(props.old_mode) === 'blob';
    const rightIsBlob = gitEntryType(props.new_mode) === 'blob';

    // Reflect the processor actually used back into the single per-record
    // dropdown. With two blob sides we only commit when both agree (a differing
    // pair can only be shown as "auto", which is also the correct re-run mode);
    // with a single blob side (add/delete/type-change) its type is the value.
    const reconcileProcessorSelection = () => {
      const left = recognizedTypes.left;
      const right = recognizedTypes.right;
      const hasLeft = !!left && processors.value.includes(left);
      const hasRight = !!right && processors.value.includes(right);
      if (leftIsBlob && rightIsBlob) {
        if (hasLeft && hasRight && left === right)
          processorSelection.value = left;
      } else if (leftIsBlob) {
        if (hasLeft)
          processorSelection.value = left;
      } else if (rightIsBlob) {
        if (hasRight)
          processorSelection.value = right;
      }
    };

    const recordRecognizedProcessor = (side, content) => {
      const type = content && content.headersRecognized && content.headersRecognized.type;
      recognizedTypes[side] = type;
      reconcileProcessorSelection();
    };

    async function getContentsFromBlob(blobid,filemode,filename=null,processor=undefined) {
      const filetype = gitEntryType(filemode);
      if( (filetype==='nocontent') )
        return await props.repoActions.textconvParseHeaders('');
      else if( !(filetype==='blob') )
        return await props.repoActions.textconvParseHeaders(`${filetype} ${blobid}`);
      return await props.repoActions.catFileTextconv(blobid, filename||props.new_path, { processor: processor || undefined });
    }

    const getTextconvOutputsLeft = async () => {
      try{
        error.value = null;
        isBusy.value = true;
        const content = await getContentsFromBlob(props.old_oid,props.old_mode,props.old_path||props.path, processorSelection.value);
        recordRecognizedProcessor('left', content);
        return content;
      } catch(e) {
        error.value = e;
        props.repoActions.logError(`Failed when preparing diff results: ${e}`);
        throw e;
      } finally {
        isBusy.value = false;
      }
    };

    const getTextconvOutputsRight = async () => {
      try {
        error.value = null;
        isBusy.value = true;
        const content = await getContentsFromBlob(props.new_oid,props.new_mode,props.new_path||props.path, processorSelection.value);
        recordRecognizedProcessor('right', content);
        return content;
      } catch(e) {
        error.value = e;
        props.repoActions.logError(`Failed when preparing diff results: ${e}`);
        throw e;
      } finally {
        isBusy.value = false;
      }
    };

    return {
      error,
      isBusy,
      h,
      RecordHeader,
      getTextconvOutputsLeft,
      getTextconvOutputsRight,
      recordsFilterClasses,
      processorSelection,
      processors,
      replay,
      reloadKey,
    };

  },
};

export default Record;
