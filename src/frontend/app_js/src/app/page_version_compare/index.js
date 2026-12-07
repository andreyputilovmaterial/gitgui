

import { ref, computed, watch } from 'vue';
import { useRouter } from 'vue-router';


import { makeFetchResponseErrorMessage, } from '../../common_defs/helper_functions.js';


import DiffRecord from './component_record.js';
import { parseDiffOutputs, splitStatLineForColoring } from './parse_diff_outputs.js';

import './style.css';





const View = {
  props: [
    'hashLeft',
    'hashRight',
    'repoStatus',
    'repoActions',
  ],
  template: `
<div class="mdm-git-gui-historydiff">
  <p class="description">Compare revisions {{ hashLeft }} and {{ hashRight }}</p>
  <div class="mdm-git-gui-historydiff-revision-info">
    <div class="revision-column revision-column-left">
      <a
        class="revision-nav revision-nav-prev"
        :class="{ 'is-hidden': !prevHash }"
        href="#!"
        @click.prevent="goComparePrev"
      ><i class="ri-arrow-left-long-line" aria-hidden="true"></i> compare with prev</a>
      <div class="revision revision-left">
        <div class="revision-title">
          Left
          <a
            v-if="!leftRevision.isLocal"
            class="revision-files-link"
            href="#!"
            title="View files in this revision"
            aria-label="View files in this revision"
            @click.prevent="goFiles(hashLeft)"
          ><i class="ri-folder-open-line" aria-hidden="true"></i></a>
        </div>
        <div class="revision-fields">
          <div class="revision-field revision-field-hash"><span class="label">Hash: </span><component-format-hash v-if="leftRevision.isLocal" :hash="leftRevision.label" :highlight="'full'" /><component-format-hash v-else :hash="leftRevision.hash" :highlight="'auto'" /></div>
          <div v-if="hasText(leftRevision.author)" class="revision-field revision-field-author"><span class="label">Author: </span><span class="value">{{ leftRevision.author }}</span></div>
          <div v-if="hasText(leftRevision.timestamp)" class="revision-field revision-field-timestamp"><span class="label">Date/time: </span><component-format-datetime :dt="leftRevision.timestamp" /></div>
          <div v-if="hasText(leftRevision.message)" class="revision-field revision-field-message"><span class="label">Commit message: </span><span class="value">{{ leftRevision.message }}</span></div>
        </div>
      </div>
    </div>
    <div class="revision-column revision-column-right">
      <a
        class="revision-nav revision-nav-next"
        :class="{ 'is-hidden': !nextHash }"
        href="#!"
        @click.prevent="goCompareNext"
      >Compare with next <i class="ri-arrow-right-long-line" aria-hidden="true"></i></a>
      <div class="revision revision-right">
        <div class="revision-title">
          Right
          <a
            v-if="!rightRevision.isLocal"
            class="revision-files-link"
            href="#!"
            title="View files in this revision"
            aria-label="View files in this revision"
            @click.prevent="goFiles(hashRight)"
          ><i class="ri-folder-open-line" aria-hidden="true"></i></a>
        </div>
        <div class="revision-fields">
          <div class="revision-field revision-field-hash"><span class="label">Hash: </span><component-format-hash v-if="rightRevision.isLocal" :hash="rightRevision.label" :highlight="'full'" /><component-format-hash v-else :hash="rightRevision.hash" :highlight="'auto'" /></div>
          <div v-if="hasText(rightRevision.author)" class="revision-field revision-field-author"><span class="label">Author: </span><span class="value">{{ rightRevision.author }}</span></div>
          <div v-if="hasText(rightRevision.timestamp)" class="revision-field revision-field-timestamp"><span class="label">Date/time: </span><component-format-datetime :dt="rightRevision.timestamp" /></div>
          <div v-if="hasText(rightRevision.message)" class="revision-field revision-field-message"><span class="label">Commit message: </span><span class="value">{{ rightRevision.message }}</span></div>
        </div>
      </div>
    </div>
  </div>
  <div class="error">{{ error }}</div>
  <div v-if="diffStatSegments.length" class="mdm-git-gui-historydiff-stat">
    <div v-for="(segments, lineIndex) in diffStatSegments" :key="lineIndex" class="mdm-git-gui-historydiff-stat-line">
      <template v-for="(segment, segmentIndex) in segments" :key="segmentIndex">
        <span v-if="segment.cls" :class="segment.cls">{{ segment.txt }}</span>
        <template v-else>{{ segment.txt }}</template>
      </template>
    </div>
  </div>
  <template v-if="!changedFiles && !error">Querying data, please wait...</template>
  <template v-else-if="!!changedFiles">
    <component-filter-records-form
      :columns="{
        'path': 'path',
        'status': 'status',
        'old_mode': 'old_mode',
        'new_mode': 'new_mode',
        'old_oid': 'old_oid',
        'new_oid': 'new_oid',
      }"
      :keyField="'path'"
      :records="changedFiles"
      :needSort="true"
    >
      <template #default="{ records }">
        <div class="mdm-git-gui-diff-records diff-records mdm-ui-records">
          <div v-if="!(changedFiles.length>0)">Nothing to show</div>
          <diff-record
            v-for="h in records"
          :key="\`\${h.old_mode}-\${h.new_mode}-\${h.old_oid}-\${h.new_oid}-\${h.status}-\${h.path}\`"
          :componentRecordsFiltData="h.componentRecordsFiltData"
          :repoStatus="repoStatus"
          :repoActions="repoActions"
          :old_mode="h.old_mode"
          :new_mode="h.new_mode"
          :old_oid="h.old_oid"
          :new_oid="h.new_oid"
          :status="h.status"
          :path="h.path || h.new_path"
          :old_path="h.old_path"
          :new_path="h.new_path"
          />
        </div>
      </template>
    </component-filter-records-form>
  </template>
</div>
`,
  components: {
    'diff-record': DiffRecord,
  },
  setup(props) {

    const router = useRouter();

    const error = ref('');
    const changedFiles = ref(null);
    const diffStatLines = ref([]);
    const diffStatSegments = computed(() =>
      diffStatLines.value.map(line => splitStatLineForColoring(line))
    );

    // Newest-first list of { hash, author, message, timestamp } from git log.
    const history = computed(() =>
      Array.isArray(props.repoStatus?.historyData?.history)
        ? props.repoStatus.historyData.history
        : []
    );

    const getRevisionInfo = hash => {
      if (hash === 'worktree')
        return { hash, label: 'Worktree', author: null, message: null, timestamp: null, isLocal: true };
      if (hash === 'index')
        return { hash, label: 'Index', author: null, message: null, timestamp: null, isLocal: true };
      const found = history.value.find(h => h && h.hash === hash);
      return found
        ? { ...found, label: hash, isLocal: false }
        : { hash, label: hash, author: null, message: null, timestamp: null, isLocal: false };
    };

    const leftRevision = computed(() => getRevisionInfo(props.hashLeft));
    const rightRevision = computed(() => getRevisionInfo(props.hashRight));

    // "previous" = the revision just older than the left one (next entry in the
    // newest-first list); "next" = the revision just newer than the right one.
    const prevHash = computed(() => {
      const list = history.value;
      const idx = list.findIndex(h => h && h.hash === props.hashLeft);
      if (idx < 0 || idx >= list.length - 1) return null;
      return list[idx + 1].hash;
    });
    const nextHash = computed(() => {
      const list = history.value;
      const idx = list.findIndex(h => h && h.hash === props.hashRight);
      if (idx <= 0) return null;
      return list[idx - 1].hash;
    });

    const goComparePrev = () => {
      if (!prevHash.value) return;
      router.push({ name: 'history-compare', params: { hash1: prevHash.value, hash2: props.hashLeft } });
    };
    const goCompareNext = () => {
      if (!nextHash.value) return;
      router.push({ name: 'history-compare', params: { hash1: props.hashRight, hash2: nextHash.value } });
    };
    const goFiles = hash => {
      if (!hash || hash === 'worktree' || hash === 'index') return;
      router.push({ name: 'history-revision-files', params: { hash } });
    };

    const hasText = value => value !== null && value !== undefined && `${value}`.trim().length > 0;

    const getFiles = async data => {
      async function executeGitDiff( hashLeft, hashRight ) {
        // git diff --raw -z --stat --no-abbrev -M ec18f2c b4c0edf
        const { leftIsWorktree, leftIsIndex, rightIsWorktree, rightIsIndex, } = {
          leftIsWorktree: hashLeft==='worktree',
          leftIsIndex: hashLeft==='index',
          rightIsWorktree: hashRight==='worktree',
          rightIsIndex: hashRight==='index',
        };
        const { leftIsHash, rightIsHash, } = {
          leftIsHash: !leftIsWorktree && !leftIsIndex,
          rightIsHash: !rightIsWorktree && !rightIsIndex,
        };
        const args = (()=>{
          if     ( leftIsWorktree && rightIsWorktree )
            throw new Error(`diff ${leftIsHash?'hash':hashLeft} vs ${rightIsHash?'hash':hashRight}: compare same revisions - should not be called`);
          else if( leftIsWorktree && rightIsIndex )
            throw new Error(`diff ${leftIsHash?'hash':hashLeft} vs ${rightIsHash?'hash':hashRight}: we can't show diff when worktree is left source, please select it as right`);
          else if( leftIsWorktree && rightIsHash )
            throw new Error(`diff ${leftIsHash?'hash':hashLeft} vs ${rightIsHash?'hash':hashRight}: we can't show diff when worktree is left source, please select it as right`);
          else if( leftIsIndex && rightIsWorktree )
            // return ['--cached'];
            throw new Error(`diff ${leftIsHash?'hash':hashLeft} vs ${rightIsHash?'hash':hashRight}: we don't show diff with worktree - please stage files first`);
          else if( leftIsIndex && rightIsIndex )
            throw new Error(`diff ${leftIsHash?'hash':hashLeft} vs ${rightIsHash?'hash':hashRight}: compare same revisions - should not be called`);
          else if( leftIsIndex && rightIsHash )
            throw new Error(`diff ${leftIsHash?'hash':hashLeft} vs ${rightIsHash?'hash':hashRight}: we can't show diff when index is left source and worktree is right, please select them in reverse order`);
          else if( leftIsHash && rightIsWorktree )
            // return [ hashLeft ];
            throw new Error(`diff ${leftIsHash?'hash':hashLeft} vs ${rightIsHash?'hash':hashRight}: we don't show diff with worktree - please stage files first`);
          else if( leftIsHash && rightIsIndex )
            return [ '--cached', hashLeft ];
          else if( leftIsHash && rightIsHash )
            return [ hashLeft, hashRight ];
          else
            throw new Error(`diff ${leftIsHash?'hash':hashLeft} vs ${rightIsHash?'hash':hashRight}: not implemented`);
        })();
        if( hashLeft===hashRight ) {
          return new Uint8Array([]);
        } else {
          const jobData = await props.repoActions.executeGitBinaryCommand([...['git', 'diff', '--raw', '-z', '--stat', '--no-abbrev', '-M',],...args]);
          await jobData.promiseDownloadLinkReady;
          const response = await fetch( jobData.download_url );
          if( !response.ok ) throw new Error(await makeFetchResponseErrorMessage(response));
          const bufferPromise = response.arrayBuffer();
          await jobData.promise;
          const buffer = await bufferPromise;
          return new Uint8Array(buffer);
        }
      }
      error.value = '';
      changedFiles.value = null;
      try {
        const result = await executeGitDiff(props.hashLeft,props.hashRight);
        const parsed = parseDiffOutputs(result);
        changedFiles.value = parsed.records;
        diffStatLines.value = parsed.statLines;
      } catch(e) {
        error.value = e;
        props.repoActions.logError(`Failed fetching diff for hash "${props.hashLeft}" and "${props.hashRight}": ${e}`);
        throw e;
      }
    };

    watch(
      [ () => props.hashLeft, () => props.hashRight ],
      () => { getFiles(); },
      { immediate: true },
    );

    // Load history so the banners' author/date/message and the prev/next links
    // are available (deep-linking straight to this page doesn't otherwise load
    // it). ensureHistoryFresh reports its own errors via repoActions.logError.
    watch(
      [ () => props.hashLeft, () => props.hashRight ],
      async () => {
        try {
          await props.repoActions.ensureHistoryFresh();
        } catch {
          // Already reported by updateHistory.
        }
      },
      { immediate: true },
    );

    return {
      error,
      changedFiles,
      diffStatLines,
      diffStatSegments,
      leftRevision,
      rightRevision,
      prevHash,
      nextHash,
      goComparePrev,
      goCompareNext,
      goFiles,
      hasText,
    };
  },
};

export default View;
