
import { ref, watch, computed, onMounted, } from 'vue';




import PackRecord from './component_record.js';
import StatisticsPane from './component_statistics_pane.js';

import './style.css';
import { makeFetchResponseErrorMessage } from '@/common_defs/helper_functions.js';





const View = {
  props: [
    'repoStatus',
    'repoActions',
  ],
  template: `
  <div class="mdm-git-gui-verifypack">
    <p class="description">View packed Git archive files.</p>
    <form @submit.prevent="handleGitGC" :class="\`mdmreport-controls \${isBusy ? 'mdmreport-form-busy' : ''}\`">
      <div class="error">{{ error }}</div>
      <div class="error">{{ validationMessage }}</div>
      <template v-if="!repoStatus?.historyData?.history && !error">
        Querying data, please wait...
      </template>
      <template v-else-if="!!repoStatus?.historyData?.history">
        <div class="top-row mdmreport-banner">
          <fieldset class="mdmreport-controls">
            <component-loader-spinner v-if="isBusy" />
            Compress and cleanup history: <button  :class="{'click-me-next':!gitPackCompressionIsReady}"type="submit">Start activity</button>
            <div class="git-gc-outputs pre code">
              <template v-if="!!gitGCOutputs" :key="'stdout'">
                {{ gitGCOutputs.stdout }}
                <template :key="'stdout-still-loading-icon'" v-if="typeof gitGCOutputs.exit_code!=='number'">
                  <component-loader-inprogress :key="'stdout-waiting-apend'" />
                </template>
              </template>
              <div class="error" style="color: #a00;">{{ !!gitGCOutputs ? gitGCOutputs.stderr : '' }}</div></div>
          </fieldset>
        </div>
      </template>
    </form>
    <template v-if="!!repoStatus?.historyData?.history">
      <div v-if="!gitPackCompressionIsReady" class="note">Please hit the button above to see packed files.<br /><div class="footnote"></div></div>
      <div v-else class="mdm-git-gui-verifypack-inner">
        <div v-if="!listIsReady" class="note">
          Querying data, please wait...
          <div>Waiting when history compression is ready... {{ gitPackCompressionIsReady ? 'ok!' : 'working on it...' }}</div>
          <div>Waiting when config is ready... {{ configIsReady ? 'ok!' : 'working on it...' }}</div>
          <div>Waiting when pack file info is ready... {{ packFilesIsReady ? 'ok!' : 'working on it...' }}</div>
          <div>Waiting when pack object info is ready... {{ packPhysicalObjectsIsReady ? 'ok!' : 'working on it...' }}</div>
        </div>
        <template v-else>
        <statistics :packObjects="packObjects" :repoStatus="repoStatus" :repoActions="repoActions" />
        <div v-if="!historyAppendDone" class="note">Loading file and revision details in the background...</div>
          <component-filter-records-form
            :columns="columns"
            :keyField="'hash'"
            :records="packObjects"
            :needSort="true"
          >
            <template #default="{ records }">
              <div class="mdm-git-gui-pack-files pack-file-records mdm-ui-records">
                <packobject-record
                  v-for="h in records"
                  :key="h.hash"
                  :hash="h.hash"
                  :objectType="h.objectType"
                  :revisionHash="h.revisionHash"
                  :revisionAuthor="h.revisionAuthor"
                  :revisionTimestamp="h.revisionTimestamp"
                  :revisionMessage="h.revisionMessage"
                  :blobHash="h.blobHash"
                  :filePath="h.filePath"
                  :fileMode="h.fileMode"
                  :sizeSource="h.sizeSource"
                  :sizeCompressed="h.sizeCompressed"
                  :deltaDepth="h.deltaDepth"
                  :deltaBase="h.deltaBase"
                  :statistics="statistics"
                  :historyAppendDone="historyAppendDone"
                  :componentRecordsFiltData="h.componentRecordsFiltData"
                  :repoStatus="repoStatus"
                  :repoActions="repoActions"
                />
              </div>
            </template>
          </component-filter-records-form>
        </template>
      </div>
    </template>
  </div>
`,
  components: {
    'packobject-record': PackRecord,
    'statistics': StatisticsPane,
  },
  setup(props) {

    const error = ref('');
    const validationMessage = ref('');
    const isBusy = ref(false);
    const gitGCOutputs = ref(null);
    const gitPackCompressionIsReady = ref(false);
    const packFiles = ref(undefined);
    const packPhysicalObjects = ref(undefined); // purely parsed from git verify-output
    const packObjects = ref(undefined); // same as packPhysicalObjects but with appended associated data on revisions from history
    const gitPackCompressionIsReadyPromise = new Promise(resolve=>{
      watch(gitPackCompressionIsReady, value => {
        if( value ) {
          resolve();
        }
      });
    });

    const configIsReady = ref(undefined);
    const configIsReadyPromise = new Promise(resolve => {
      const checkConfigIsReady = () => {
        const value = !!props.repoStatus?.config?.git_directory;
        if(value){
          configIsReady.value = true;
          resolve();
        }
      }
      watch(()=>props.repoStatus?.config?.git_directory,checkConfigIsReady);
      checkConfigIsReady();
    });

    const packFilesIsReady = ref(undefined);
    const packFilesIsReadyPromise = new Promise(resolve => {
      const checkPackFilesIsReady = () => {
        const value = !!packFiles.value;
        if(value){
          packFilesIsReady.value = true;
          resolve();
        }
      }
      watch(packFiles,checkPackFilesIsReady);
      checkPackFilesIsReady();
    });

    const packPhysicalObjectsIsReady = ref(undefined);
    const packPhysicalObjectsIsReadyPromise = new Promise(resolve => {
      const checkPackPhysicalObjectsIsReady = () => {
        const value = !!packPhysicalObjects.value;
        if(value){
          packPhysicalObjectsIsReady.value = true;
          resolve();
        }
      }
      watch(packPhysicalObjects,checkPackPhysicalObjectsIsReady);
      checkPackPhysicalObjectsIsReady();
    });

    const historyAppendDone = ref(false);

    const historyIsReady = ref(undefined);
    const historyIsReadyPromise = new Promise(resolve => {
      const checkHistoryIsReady = () => {
        const value = !!props.repoStatus?.historyData?.history;
        if(value) {
          historyIsReady.value = true;
          resolve();
        }
      }
      watch(()=>props.repoStatus?.historyData?.history,checkHistoryIsReady);
      checkHistoryIsReady();
    });

    const handleGitGC = async () => {
      try {
        validationMessage.value = '';
        isBusy.value = true;
        gitGCOutputs.value = {};
        const gitGCCommandJobObject = await props.repoActions.executeGitAsyncCommand(['git','gc'],{stderr_chunk_size:12,});
        // const gitGCCommandJobObject = await props.repoActions.executeGitAsyncCommand(['python','~/test.py'],{stderr_chunk_size:12,});
        await gitGCCommandJobObject.promiseDownloadLinkReady;
        gitGCOutputs.value.stdout = ''
        // subscribe() is the job handle's native (Vue-agnostic) update contract: it
        // fires with the latest snapshot on every poll. Copy the discrete fields into
        // the display ref (stdout is streamed separately via getData). Unsubscribe when
        // done, so each "Start activity" click doesn't leak a listener.
        const unsubscribeGitGCOutputs = gitGCCommandJobObject.subscribe(snapshot => {
          Object.assign(gitGCOutputs.value, {
            stderr: snapshot.stderr,
            exit_code: snapshot.exit_code,
          });
        });
        try {
          for await ( const chunk of gitGCCommandJobObject.getData({stdout_chunk_size:12,stderr_chunk_size:12,}) ) {
            gitGCOutputs.value.stdout += chunk;
          }
          await gitGCCommandJobObject.promise;
        } finally {
          unsubscribeGitGCOutputs();
        }
        gitPackCompressionIsReady.value = true;
        validationMessage.value = '';
        isBusy.value = false;
      } catch(e) {
        error.value = e;
        props.repoActions.logError(`Failed when running git gc: ${e}`);
        throw e;
      }
    };

    const initGetPackFiles = async () => {
      try {
        const retrieveHttpResponse = await fetch( '/repo/git-ls-pack-files', { method: 'GET', } );
        if( !retrieveHttpResponse.ok )
          throw new Error( await makeFetchResponseErrorMessage(retrieveHttpResponse) );
        const retrievedPackFiles = await retrieveHttpResponse.json();
        packFiles.value = retrievedPackFiles;
        // const packFileFullPath = ref(`${props.repoStatus?.config?.git_directory.replace(/[\\/]+$/, '')}/${`${props.packFile}`.replace(/^[\\/]+/, '')}`);
        // const outputs = ref(undefined);
        return retrievedPackFiles;
      } catch(e) {
        props.repoActions.logError(`Git Pack View: initGetPackFiles: Failed retrieving data: ${e}`);
        error.value = e;
        throw e;
      }
    };

    const initGetPackPhysicalObjects = async (basePath,packFiles) => {
      function detectIfValidPackPhysicalObjectLine(outputsLine) {
        if( /^\s*$/.test(outputsLine) )
          return false;
        else if( /.*:.*/.test(outputsLine) )
          // non delta: 6 objects
          // chain length = 1: 1 object
          // /Users/andrej/work/gitgui/tests-real-sensitive-data/test-project-repo/.git/objects/pack/pack-aab45fb6a2984fd829d0c480193933dc0a483536.pack: ok
          return false;
        else if( /^\w+\s+\w+\s+\d+\s+\d+\s+\d+\b.*/.test(outputsLine) )
          // <sha> <type> <size> <compressed-size> <offset>=
          // <sha> <type> <size> <compressed-size> <offset> <depth> <base-sha>
          return true;
        else
          throw new Error(`Processing outputs from git verify-pack: unrecognized line format: "${outputsLine}"`);
      }
      function parseVerifyPackResultLine(line) {
        // non-delta:
        // <sha> <type> <size> <compressed-size> <offset>
        // delta-object:
        // <sha> <type> <size> <compressed-size> <offset> <depth> <base-sha>
        const parts = line.split(/\s+/);
        const hash = parts[0];
        const objectType = parts[1];
        const sizeSource = isFinite(Number(parts[2])) ? Number(parts[2]) : parts[2];
        const sizeCompressed = isFinite(Number(parts[3])) ? Number(parts[3]) : parts[3];
        // const offset = parts[4]; // useless
        const deltaDepth = parts[5]; // might be "undefined" but that's absolutely not a problem
        const deltaBase = parts[6]; // might be "undefined" but that's absolutely not a problem
        return {
          hash,
          objectType,
          sizeSource,
          sizeCompressed,
          deltaDepth,
          deltaBase,
        };
      }
      try {
        const retrievedPackPhysicalObjects = {};
        let i = 1;
        for( const path of packFiles ) {
          const packFileFullPath = ref(`${`${basePath}`.replace(/[\\/]+$/, '')}/${`${path}`.replace(/^[\\/]+/, '')}`);
          const result = await props.repoActions.executeGitCommand(['git', 'verify-pack', '-v',packFileFullPath.value]);
          if( (result.exit_code!==0) || !!result?.stderr )
            throw new Error(`exit_code ${result.exit_code}: ${result?.stderr}`);
          for( const outputsLine of result.stdout.split('\n') ) {
            if( !detectIfValidPackPhysicalObjectLine(outputsLine) )
              continue;
            const retrievedPackPhysicalObject = parseVerifyPackResultLine(outputsLine);
            retrievedPackPhysicalObjects[retrievedPackPhysicalObject.hash] = {...retrievedPackPhysicalObject,order:i};
            ++i;
          };
        };
        packPhysicalObjects.value = retrievedPackPhysicalObjects;
        return retrievedPackPhysicalObjects;
      } catch(e) {
        props.repoActions.logError(`Git Pack View: initGetPackPhysicalObjects: Failed retrieving data: ${e}`);
        error.value = e;
        throw e;
      }
    };

    const initParseHistoryIncremental = async () => {
      function parseLsTreeResult(line) {
        // 100644 blob ce013625030ba8dba906f756967f9e9ca394464a\tREADME.txt
        // gitlink: 160000 commit <submodule-sha>\t<submodule-path>
        const partsOuter = line.split('\t');
        const partsHeader = partsOuter[0].split(/\s+/);
        const fileMode = partsHeader[0];
        const blobHash = partsHeader[2];
        const filePath = partsOuter[1];
        return {
          fileMode,
          blobHash,
          filePath,
        };
      }
      // Commits are processed in fixed-size chunks so the in-place record updates
      // are applied in one synchronous pass per chunk (one Vue reactive flush per
      // chunk instead of one per ls-tree call). The git command semaphore already
      // caps concurrency at 5, so Promise.all over a chunk runs ls-tree 5 at a time.
      const CHUNK_SIZE = 25;
      try {
        await historyIsReadyPromise;
        const history = props.repoStatus?.historyData?.history || [];
        // history is newest-first (git log without --reverse), so the first chunk
        // that references a blob is its newest revision: "first assignment wins".
        const index = new Map(packObjects.value.map(record => [record.hash, record]));
        for( let chunkStart = 0; chunkStart < history.length; chunkStart += CHUNK_SIZE ) {
          const chunk = history.slice(chunkStart, chunkStart + CHUNK_SIZE);
          const chunkResults = await Promise.all(chunk.map(async ({ hash, author, message, timestamp }) => {
            const result = await props.repoActions.executeGitCommand(['git','ls-tree','-r','-z',hash]);
            if( (result.exit_code!==0) || !!result?.stderr )
              throw new Error(`exit_code ${result.exit_code}: ${result?.stderr}`);
            const entries = result.stdout
              .split('\0')
              .filter(outputsLine => !(/^\s*$/.test(outputsLine)))
              .map(parseLsTreeResult);
            return { hash, author, message, timestamp, entries };
          }));
          for( const { hash, author, message, timestamp, entries } of chunkResults ) {
            for( const { fileMode, blobHash, filePath } of entries ) {
              const record = index.get(blobHash);
              if( !record || record.revisionHash )
                continue; // not a pack object, or already has its newest revision
              record.revisionHash = hash;
              record.revisionAuthor = author;
              record.revisionTimestamp = timestamp;
              record.revisionMessage = message;
              record.blobHash = blobHash;
              record.filePath = filePath;
              record.fileMode = fileMode;
            }
          }
        }
      } catch(e) {
        props.repoActions.logError(`Git Pack View: initParseHistoryIncremental: Failed retrieving data: ${e}`);
        error.value = e;
      } finally {
        historyAppendDone.value = true;
      }
    };

    const init = async () => {
      try {
        await gitPackCompressionIsReadyPromise;
        const packFiles = await initGetPackFiles();
        await configIsReadyPromise;
        const basePackFilePath = props.repoStatus?.config?.git_directory;
        const packPhysicalObjects = await initGetPackPhysicalObjects(basePackFilePath,packFiles);
        // The list is based entirely on git verify-pack output. Revision info
        // (which file/revision a blob corresponds to) is appended afterwards, in
        // the background.
        packObjects.value = Object.values(packPhysicalObjects).sort((a,b)=>a.order-b.order);
        // Fire-and-forget: enrich blob rows with revision info as ls-tree results
        // arrive, without blocking the list from showing.
        initParseHistoryIncremental();
      } catch(e) {
        props.repoActions.logError(`Git Pack View: Failed retrieving data: ${e}`);
        error.value = e;
        throw e;
      }
    };

    onMounted(async () => {
      await Promise.all([
        props.repoActions.updateHistory(),
        init(),
      ])
    });

    const listIsReady = computed(() =>
      gitPackCompressionIsReady.value &&
      configIsReady.value &&
      packFilesIsReady.value &&
      packPhysicalObjectsIsReady.value &&
      !!packObjects.value
    );

    const columns = computed(() => {
      const notReady = !historyAppendDone.value;
      const revisionColumn = label => ({ label, notReady });
      return {
        hash: 'Pack object hash',
        objectType: 'Object type',
        revisionHash: revisionColumn('Revision hash'),
        revisionAuthor: revisionColumn('Revision author'),
        revisionTimestamp: { label: 'Revision timestamp', type: 'datetime', notReady },
        revisionMessage: revisionColumn('Revision message'),
        filePath: revisionColumn('File path'),
        fileMode: revisionColumn('File Mode'),
        sizeSource: { label: 'Size of file', type: 'number' },
        sizeCompressed: { label: 'Size Compressed', type: 'number' },
        deltaDepth: 'Delta Depth',
        deltaBase: 'Delta Base',
      };
    });

    const statistics = computed(()=>{
      const result = {
        cumulativeComputedSource: 0,
        cumulativeComputedSourceOnlyAvailableData: 0,
        cumulativeComputedSourceErrors: [],
        cumulativeComputedCompressed: 0,
        cumulativeComputedCompressedOnlyAvailableData: 0,
        cumulativeComputedCompressedErrors: [],
      };
      try {
        if( !packObjects.value ) return {
          cumulativeComputedSource: NaN,
          cumulativeComputedSourceOnlyAvailableData: NaN,
          cumulativeComputedSourceErrors: [],
          cumulativeComputedCompressed: NaN,
          cumulativeComputedCompressedOnlyAvailableData: NaN,
          cumulativeComputedCompressedErrors: [],
        };
        for( const record of packObjects.value ) {
          const sizeSource = record.sizeSource;
          const sizeCompressed = record.sizeCompressed;
          result.cumulativeComputedSource += sizeSource;
          if( isFinite(sizeSource) ) {
            result.cumulativeComputedSourceOnlyAvailableData += sizeSource;
          } else {
            result.cumulativeComputedSourceErrors.push(record);
          }
          result.cumulativeComputedCompressed += sizeCompressed;
          if( isFinite(sizeCompressed) ) {
            result.cumulativeComputedCompressedOnlyAvailableData += sizeCompressed;
          } else {
            result.cumulativeComputedCompressedErrors.push(record);
          }
        }
        return result;
      } catch(e) {
        props.repoActions.logError(`Git Pack View: Failed retrieving data: ${e}`);
        error.value = e;
        throw e;
      }
    });

    return {
      error,
      isBusy,
      validationMessage,

      gitGCOutputs,
      handleGitGC,

      gitPackCompressionIsReady,
      configIsReady,
      packFilesIsReady,
      packPhysicalObjectsIsReady,
      historyAppendDone,
      listIsReady,
      columns,

      packFiles,
      packPhysicalObjects,
      packObjects,

      statistics,
    };
  },
};

export default View;
