

import { ref, computed } from 'vue';

import Record from './component_record.js';

import { hasStagedChanges } from './compare_rules.js';

import './style.css';

const Records = {
  props: [
    'history',
    'formVerCompareFields',
    'repoStatus',
    'repoActions',
    'showCompareControls',
  ],
  template: `
<component-filter-records-form
  :columns="{
    'hash': 'Hash',
    'author': 'Author',
    'timestamp': {label:'Date/time',type:'datetime',},
    'message': 'Commit message'
  }"
  :keyField="'hash'"
  :records="historyWithRecordsForWorktreeAndIndex"
  :needSort="true"
>
  <template #default="{ records }">
    <div class="history-records mdm-ui-records">
      <history-record
        v-for="h in records"
        :key="h.hash"
        :hash="h.hash"
        :author="h.author"
        :timestamp="h.timestamp"
        :message="h.message"
        :formVerCompareFields="formVerCompareFields"
        :componentRecordsFiltData="h.componentRecordsFiltData"
        :repoStatus="repoStatus"
        :repoActions="repoActions"
        :showCompareControls="showCompareControls"
      />
    </div>
  </template>
</component-filter-records-form>
`,
  components: {
    'history-record': Record,
  },
  setup(props) {
    const worktreeTimestamp = ref(new Date());
    const indexTimestamp = ref(new Date());
    const isSomethingInStagingArea = computed(()=> hasStagedChanges(props.repoStatus?.statusData) );
    const historyWithRecordsForWorktreeAndIndex = computed(()=>[
      { hash: 'worktree', timestamp: worktreeTimestamp.value, },
      ...( isSomethingInStagingArea.value ? [{ hash: 'index', timestamp: indexTimestamp.value, }] : [] ),
      ...props.history,
    ]);

    return {
      historyWithRecordsForWorktreeAndIndex,
    };
  },
};

export default Records;
