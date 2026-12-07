
import { ref, computed, onMounted, watch, nextTick, } from 'vue';





import './style.css';
import './styles_diffview.css';

import { contentHashesDiffer, makeContentHashTiebreakerLine } from './diff_content_hash.js';




// Fallback defaults used until `repoStatus.config.settings.diff` arrives from the
// backend. The backend is the single source of truth for these values; they are
// kept identical here only so the diff still works before the config is loaded.
const DEFAULT_DIFF_SETTINGS = {
  memorysave_lines_limit: 1000,
  memorysave_chars_per_line_limit: 100,
  context_include_beforeafter: 10,
  context_min_hide: 10,
};



function* diffAllParts(lhs, rhs, patches) {
    let lastl = 0;
    let lastr = 0;
    let lnothingfollows = false;
    let rnothingfollows = false;
    // for (const patch of patches) {
    for (const [patchIndex, patch] of patches.entries()) {
        // Unchanged part
        const islastpatch = patchIndex === patches.length - 1;
        lnothingfollows = false;
        rnothingfollows = false;
        if( islastpatch && !(patch.lhs.del>0) )
          lnothingfollows = true;
        if( islastpatch && !(patch.rhs.add>0) )
          rnothingfollows = true;
        const skipl = patch.lhs.at - lastl;
        const skipr = patch.rhs.at - lastr;
        if( ! ( lnothingfollows || rnothingfollows ) )
          if( !(skipl===skipr) )
            throw new Error(`diff: please verify results, internal qc is not matching for skipped part in left and right: ${skipl} !== ${skipr}`);
        if( (skipl>0)||(skipr>0) ) {
          yield {
              type: "keep",
              lhs: {
                  at: lastl,
                  length: skipl,
                  items: lhs.slice(lastl, lastl + skipl),
              },
              rhs: {
                  at: lastr,
                  length: skipr,
                  items: rhs.slice(lastr, lastr + skipr),
              }
          };
        }
        lastl = patch.lhs.at;
        lastr = patch.rhs.at;
        // Changed part
        yield {
            type: "patch",
            lhs: {
                at: patch.lhs.at,
                length: patch.lhs.del,
                items: lhs.slice(patch.lhs.at, patch.lhs.at + patch.lhs.del),
            },
            rhs: {
                at: patch.rhs.at,
                length: patch.rhs.add,
                items: rhs.slice(patch.rhs.at, patch.rhs.at + patch.rhs.add),
            }
        };
        lastl = patch.lhs.at + patch.lhs.del;
        lastr = patch.rhs.at + patch.rhs.add;
    }
    // Anything remaining is unchanged
    const patch = {
      lhs: {
        at: lhs.length,
        del: 0,
        add: 0,
      },
      rhs: {
        at: rhs.length,
        del: 0,
        add: 0,
      },
    };
    const skipl = patch.lhs.at - lastl;
    const skipr = patch.rhs.at - lastr;
    // lnothingfollows = true;
    // rnothingfollows = true;
    // if( ! ( lnothingfollows || rnothingfollows ) )
    //   if( !(skipl===skipr) )
    //     throw new Error(`diff: please verify results, internal qc is not matching for skipped part in left and right: ${skipl} !== ${skipr}`);
    if( (skipl>0)||(skipr>0) ) {
      yield {
          type: "keep",
          lhs: {
              at: lastl,
              length: skipl,
              items: lhs.slice(lastl, lastl + skipl),
          },
          rhs: {
              at: lastr,
              length: skipr,
              items: rhs.slice(lastr, lastr + skipr),
          }
      };
    }
}

function splitByTokens(txt) {
  return Array.from(txt.match(/\w+|[^\w\s]|\s+/g) ?? []).map(a=>`${a}`);
}


function identifyLineStatus(line) {
  let hasInserts = false;
  let hasUnchanged = false;
  let hasDeletions = false;
  for( const piece of line ) {
    if( piece.txt.length>0 ) {
      if( (piece.role==='ins') )
        hasInserts = true;
      else if( piece.role==='del' )
        hasDeletions = true;
      else
        hasUnchanged = true;
    }
  }
  if( !!hasInserts && !!hasDeletions )
    return 'mod';
  else if( !!hasInserts && !hasDeletions && !hasUnchanged )
    return 'ins';
  else if( !hasInserts && !!hasDeletions && !hasUnchanged )
    return 'del';
  else if( !hasInserts && !hasDeletions && !!hasUnchanged )
    return 'keep';
  else if( !hasInserts && !hasDeletions && !hasUnchanged )
    return 'blank';
  else
    return 'mod';
}



const LineNum = {
  props: [ 'line', 'side', ],
  template: `
<div :class="['code',\`status-\${line[side].status}\`]">{{ line[side].lineNum }}</div>
`,
  setup() {
    return {};
  },
}

const LineTxt = {
  props: [ 'line', 'side', ],
  template: `
<div :class="['code']"><span v-for="piece in line[side].content" :class="[\`status-\${piece.role}\`]">{{ piece.txt }}</span><template v-if="!(line[side].content && line[side].content.length)">&#8203;</template></div>
`,
  setup() {
    return {};
  },
}

const LineLinkShowTxt = {
  props: [ 'line', 'side', 'setCondensedState', 'linesCount', ],
  template: `
<div :class="['code']"><a href="#!" @click.prevent="setCondensedState">... Show {{ linesCount }} more lines ...</a></div>
`,
  setup() {
    return {};
  },
}

const LineBlockNum = {
  props: [ 'partBegin', 'partRemoved', 'partEnd', 'condensedState', 'setCondensedState', 'side', ],
  template: `
<div class="part-context">
  <div class="part-context-begin">
    <p-line-num v-for="line in partBegin" :key="line.globalIndex" :line="line" :side="side" />
  </div>
  <div class="part-context-condensed">
    <template v-if="condensedState">
      <p-line-num v-for="line in partRemoved.slice(0,1)" :key="line.globalIndex" :line="partRemoved[0]" :side="side" />
    </template>
    <template v-else>
      <p-line-num v-for="line in partRemoved" :key="line.globalIndex" :line="line" :side="side" />
    </template>
  </div>
  <div class="part-context-end">
    <p-line-num v-for="line in partEnd" :key="line.globalIndex" :line="line" :side="side" />
  </div>
</div>
`,
  components: {
    'p-line-num': LineNum,
  },
  setup() {
    return {};
  },
}

const LineBlockTxt = {
  props: [ 'partBegin', 'partRemoved', 'partEnd', 'condensedState', 'setCondensedState', 'side', ],
  template: `
<div class="part-context">
  <div class="part-context-begin">
    <p-line-txt v-for="line in partBegin" :key="line.globalIndex" :line="line" :side="side" />
  </div>
  <div class="part-context-condensed">
    <template v-if="condensedState">
      <p-line-link-txt v-for="line in partRemoved.slice(0,1)" :key="line.globalIndex" :line="partRemoved[0]" :side="side" :setCondensedState="setCondensedState" :linesCount="partRemoved.length" />
    </template>
    <template v-else>
      <p-line-txt v-for="line in partRemoved" :key="line.globalIndex" :line="line" :side="side" />
    </template>
  </div>
  <div class="part-context-end">
    <p-line-txt v-for="line in partEnd" :key="line.globalIndex" :line="line" :side="side" />
  </div>
</div>
`,
  components: {
    'p-line-txt': LineTxt,
    'p-line-link-txt': LineLinkShowTxt,
  },
  setup() {
    return {};
  },
}

const RecordNum = {
  props: [ 'line', 'setCondensedState', 'side', ],
  template: `
<p-line-num v-if="line.type==='line'" :line=line :side="side" />
<p-line-block-num v-else-if="line.type==='condensed-block'" :partBegin="line.partBegin" :partRemoved="line.partRemoved" :partEnd="line.partEnd" :side="side"  :condensedState="line.condensedState" :setCondensedState="setCondensedState" />
<div v-else class="errpr">Unrecognized line type: {{type }}</div>
`,
  components: {
    'p-line-num': LineNum,
    'p-line-block-num': LineBlockNum,
  },
  setup() {
    return {};
  },
}

const RecordTxt = {
  props: [ 'line', 'setCondensedState', 'side', ],
  template: `
<p-line-txt v-if="line.type==='line'" :line=line :side="side" />
<p-line-block-txt v-else-if="line.type==='condensed-block'" :partBegin="line.partBegin" :partRemoved="line.partRemoved" :partEnd="line.partEnd" :side="side"  :condensedState="line.condensedState" :setCondensedState="setCondensedState" />
<div v-else class="errpr">Unrecognized line type: {{type }}</div>
`,
  components: {
    'p-line-txt': LineTxt,
    'p-line-block-txt': LineBlockTxt,
  },
  setup() {
    return {};
  },
}

const View = {
  props: [
    'filepath',
    'getTextconvOutputsLeft',
    'getTextconvOutputsRight',
    'filepathLeft',
    'filepathRight',
    'fileModeLeft',
    'fileModeRight',
    'repoStatus',
    'repoActions',
    'reloadKey',
  ],
  template: `
<div class="mdm-git-gui-diffview" @copy="onCopy">
  <div class="error">{{ error }}</div>
  <template v-if="(!hasValue(statisticsLeft.textFileSize) || !hasValue(statisticsRight.textFileSize)) && !error">Querying data, please wait...</template>
  <template v-else-if="memorysave">
    <form  @submit.prevent="memorysave=false" class="mdmreport-controls memorysave-form">
      <fieldset class="mdmreport-controls">
        <div v-if=" ! ( !!error && ( !isFinite(statisticsLeft.textLineCount) || !isFinite(statisticsRight.textLineCount) ) )"><button type="submit" class="gitgui-button-show">Click to calc diff ({{ Math.max(statisticsLeft.textLineCount,statisticsRight.textLineCount) }} lines)</button></div>
      </fieldset>
    </form>
  </template>
  <template v-else>
    <div v-if="!lines" class="note">Calculating diff...</div>
    <div class="stats">Left file: <component-format-filesize :size="statisticsLeft?.binaryFileSize" />, right file: <component-format-filesize :size="statisticsRight?.binaryFileSize" /></div>
    <div class="two-sided-view">
      <div :class="{'pane': true, 'pane-left': true, 'diff-outputs': true, 'mdm-textconv-failed': Object.keys(statisticsLeft?.textconvHeadersRecognized || {}).includes('error'),}">
        <div class="linenumber-and-content-columns">
          <div class="linenum-col">
            <p-line-num v-for="line in lines" :key="line.globalIndex" :line="line" side="lhs" :setCondensedState="function(event){line.condensedState=false}" />
          </div>
          <div class="contents">
            <p-line-txt v-for="line in lines" :key="line.globalIndex" :line="line" side="lhs" :setCondensedState="function(event){line.condensedState=false}" />
          </div>
        </div>
      </div>
      <div :class="{'pane': true, 'pane-right': true, 'diff-outputs': true, 'mdm-textconv-failed': Object.keys(statisticsRight?.textconvHeadersRecognized || {}).includes('error'),}">
        <div class="linenumber-and-content-columns">
          <div class="linenum-col">
            <p-line-num v-for="line in lines" :key="line.globalIndex" :line="line" side="rhs" :setCondensedState="function(event){line.condensedState=false}" />
          </div>
          <div class="contents">
            <p-line-txt v-for="line in lines" :key="line.globalIndex" :line="line" side="rhs" :setCondensedState="function(event){line.condensedState=false}" />
          </div>
        </div>
      </div>
    </div>
  </template>
</div>
`,
  components: {
    'p-line-num': RecordNum,
    'p-line-txt': RecordTxt,
  },
  setup(props) {

    const error = ref('');
    const linesRef = ref(undefined);
    const statisticsLeft = ref({});
    const statisticsRight = ref({});
    const memorysave = ref(true);
    const diffSettings = computed(() => ({
      ...DEFAULT_DIFF_SETTINGS,
      ...(props.repoStatus?.config?.settings?.diff || {}),
    }));
    // The "memory save" gate: a one-shot promise that resolves when the diff is
    // allowed to be computed (a small file, or the user clicked "Click to calc
    // diff"). Re-created on every run so a replay starts in the memory-save state.
    let memorySaveOffResolve = () => {};
    let memorySaveOff = Promise.resolve(true);
    function resetMemorySaveGate() {
      memorysave.value = true;
      memorySaveOff = new Promise((resolve) => { memorySaveOffResolve = resolve; });
    }
    resetMemorySaveGate();

    const hasValue = v => {
      if( v==='' )
        return true;
      if( v===0 )
        return true;
      if( Array.isArray(v) && (v.length===0) )
        return true;
      return !!v;
    }

    const lineText = (line, side) => {
      const content = (line && line[side] && line[side].content) || [];
      return content.map(piece => (piece && piece.txt) || '').join('');
    };

    const expandCondensedBlocks = (text, side) => {
      let result = text;
      const linesArr = linesRef.value || [];
      for (const line of linesArr) {
        if (line.type !== 'condensed-block' || !line.condensedState) continue;
        const removed = line.partRemoved || [];
        const placeholder = `... Show ${removed.length} more lines ...`;
        if (result.indexOf(placeholder) === -1) continue;
        const fullText = removed.map(l => lineText(l, side)).join('\n');
        result = result.replace(placeholder, fullText);
      }
      return result;
    };

    const onCopy = (event) => {
      try {
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0) return;
        const range = sel.getRangeAt(0);
        const anc = range.commonAncestorContainer;
        const ancEl = anc.nodeType === 1 ? anc : anc.parentElement;
        let pane = null;
        if (ancEl && typeof ancEl.closest === 'function') {
          pane = ancEl.closest('.pane-left, .pane-right');
        }
        if (!pane) return;
        const side = pane.classList.contains('pane-left') ? 'lhs' : 'rhs';
        const raw = sel.toString();
        // Native selection text is already accurate (including partial-line
        // offsets). Two corrections: strip the zero-width-space placeholders for
        // empty lines, and expand collapsed "... Show N more lines ..." blocks
        // into their actual hidden lines (using the exact source side).
        if (raw.indexOf('\u200b') === -1 && raw.indexOf('... Show ') === -1) return;
        let text = raw.replace(/\u200b/g, '');
        text = expandCondensedBlocks(text, side);
        if (event.clipboardData) {
          event.clipboardData.setData('text/plain', text);
          event.preventDefault();
        }
      } catch (e) {
        props.repoActions.logError(`Failed when preparing copy text: ${e}`);
      }
    };

    const fetchDataLeft = async () => {
      try {
        const contentLeft = await props.getTextconvOutputsLeft();
        const txtLeft = contentLeft.text;
        statisticsLeft.value.textconvHeaders = contentLeft.headers;
        statisticsLeft.value.textconvHeadersRecognized = contentLeft.headersRecognized;
        statisticsLeft.value.binaryFileSize = contentLeft?.headersRecognized?.bytes_consumed;
        statisticsLeft.value.textFileSize = txtLeft.length;
        return txtLeft;
      } catch(e) {
        error.value = e;
        props.repoActions.logError(`Failed when fetching contents for left file: ${e}`);
        throw e;
      }
    };
    const fetchDataRight = async () => {
      try {
        const contentRight = await props.getTextconvOutputsRight();
        const txtRight = contentRight.text;
        statisticsRight.value.textconvHeaders = contentRight.headers;
        statisticsRight.value.textconvHeadersRecognized = contentRight.headersRecognized;
        statisticsRight.value.binaryFileSize = contentRight?.headersRecognized?.bytes_consumed;
        statisticsRight.value.textFileSize = txtRight.length;
        return txtRight;
      } catch(e) {
        error.value = e;
        props.repoActions.logError(`Failed when fetching contents for reft file: ${e}`);
        throw e;
      }
    };

    const normalizeLfCr = txt => txt.replace(/\r\n|\r|\n/g, '\n');

    const prepareDiffs = async ([left,right]) => {
      try {
        const s = diffSettings.value;
        const leftNomralizedLfCr = normalizeLfCr(left);
        const rightNomralizedLfCr = normalizeLfCr(right);
        const leftLines = leftNomralizedLfCr.split('\n');
        statisticsLeft.value.textLineCount = leftLines.length;
        const rightLines = rightNomralizedLfCr.split('\n');
        statisticsRight.value.textLineCount = rightLines.length;
        const leftHash = statisticsLeft.value.textconvHeadersRecognized?.hash;
        const rightHash = statisticsRight.value.textconvHeadersRecognized?.hash;
        const forceDifference = contentHashesDiffer(leftHash, rightHash) && (leftNomralizedLfCr === rightNomralizedLfCr);
        const leftLinesOrLinePartsCount = leftLines.reduce( (count, line) => count + Math.ceil((line.length+1) / s.memorysave_chars_per_line_limit), 0 );
        const rightLinesOrLinePartsCount = rightLines.reduce( (count, line) => count + Math.ceil((line.length+1) / s.memorysave_chars_per_line_limit), 0 );
        if( (leftLinesOrLinePartsCount>s.memorysave_lines_limit) || (rightLinesOrLinePartsCount>s.memorysave_lines_limit) ) {
          memorysave.value = true;
        } else {
          memorysave.value = false;
          memorySaveOffResolve(true);
        }
        await memorySaveOff;
        await nextTick();
        await new Promise(resolve=>setTimeout(resolve,30));
        const diffLinesPatches = props.repoActions.diff(leftLines,rightLines);
        const diffLinesAllBlocks = Array.from(diffAllParts(leftLines,rightLines,diffLinesPatches));
        const lines = [];
        const linesBuf = [];
        let sequenceOfUnchangedStartedAt = 0;
        let globalCounter = 0;
        for( const block of diffLinesAllBlocks ) {
          const lineNumbersWithinBlock = Math.max( block.lhs.items.length, block.rhs.items.length );
          for( let lineNumberWithinBlock=0; lineNumberWithinBlock<lineNumbersWithinBlock; ++lineNumberWithinBlock ) {
            const lline = lineNumberWithinBlock<=block.lhs.items.length-1 ? block.lhs.items[lineNumberWithinBlock] : '';
            const rline = lineNumberWithinBlock<=block.rhs.items.length-1 ? block.rhs.items[lineNumberWithinBlock] : '';
            const llineSplitByTokens = splitByTokens(lline);
            const rlineSplitByTokens = splitByTokens(rline);
            const diffWithinLine = props.repoActions.diff(llineSplitByTokens,rlineSplitByTokens);
            const diffWithinLineParts = Array.from(diffAllParts(llineSplitByTokens,rlineSplitByTokens,diffWithinLine));
            const ltext = [];
            const rtext = [];
            for( const piece of diffWithinLineParts ) {
              if(piece.type==='keep') {
                ltext.push({'role':'keep','txt':piece.lhs.items.join(''),});
                rtext.push({'role':'keep','txt':piece.rhs.items.join(''),});
              } else if(piece.type==='patch') {
                if(piece.lhs.length>0)
                  ltext.push({'role':'del','txt':piece.lhs.items.join(''),});
                if(piece.rhs.length>0)
                  rtext.push({'role':'ins','txt':piece.rhs.items.join(''),});
              } else {
                throw new Error(`diff: within line, iterate over parts: unrecognized part type: "${piece.type}"`);
              };
            }
            const lstatus = identifyLineStatus(ltext);
            const rstatus = identifyLineStatus(rtext);
            const line = {
              lhs: {
                lineNum: 1 + block.lhs.at + Math.max(Math.min(lineNumberWithinBlock,block.lhs.items.length-1),0),
                content: ltext,
                status: lstatus,
              },
              rhs: {
                lineNum: 1 + block.rhs.at + Math.max(Math.min(lineNumberWithinBlock,block.rhs.items.length-1),0),
                content: rtext,
                status: rstatus,
              },
              type: 'line',
              globalIndex: globalCounter+1,
            };
            // detect "context" blocks to collapse, in between changed blocks
            const lchange = ( ['ins','del','mod'].includes(lstatus) ? true : ( ['blank','keep'].includes(lstatus) ? false : (()=>{throw new Error(`diff: can\'t detect line status: ${lstatus}`);})() ) );
            const rchange = ( ['ins','del','mod'].includes(rstatus) ? true : ( ['blank','keep'].includes(rstatus) ? false : (()=>{throw new Error(`diff: can\'t detect line status: ${rstatus}`);})() ) );
            const lineChanged = lchange || rchange;
            if( lineChanged ) {
              const currIndex = globalCounter;
              const countUnchangedInSequence = currIndex - sequenceOfUnchangedStartedAt;
              if( countUnchangedInSequence > 2*s.context_include_beforeafter+s.context_min_hide) {
                const contextLines = linesBuf;
                lines.push({
                  type: 'condensed-block',
                  partBegin: contextLines.slice(0,s.context_include_beforeafter),
                  partRemoved: contextLines.slice(s.context_include_beforeafter,countUnchangedInSequence-s.context_include_beforeafter),
                  partEnd: contextLines.slice(countUnchangedInSequence-s.context_include_beforeafter,countUnchangedInSequence),
                  condensedState: true,
                  globalIndex: globalCounter+1,
                });
              } else {
                lines.push(...linesBuf);
              }
              linesBuf.splice(0,linesBuf.length);
              lines.push(line);
              sequenceOfUnchangedStartedAt = currIndex;
            } else {
              linesBuf.push(line);
            }
            globalCounter++;
          }
        };
        const lineChanged = true;
        if( lineChanged ) {
          const currIndex = globalCounter;
          const countUnchangedInSequence = currIndex - sequenceOfUnchangedStartedAt;
          if( countUnchangedInSequence > 2*s.context_include_beforeafter+s.context_min_hide) {
            const contextLines = linesBuf;
            lines.push({
              type: 'condensed-block',
              partBegin: contextLines.slice(0,s.context_include_beforeafter),
              partRemoved: contextLines.slice(s.context_include_beforeafter,countUnchangedInSequence-s.context_include_beforeafter),
              partEnd: contextLines.slice(countUnchangedInSequence-s.context_include_beforeafter,countUnchangedInSequence),
              condensedState: true,
              globalIndex: globalCounter+1,
            });
          } else {
            lines.push(...linesBuf);
          }
          linesBuf.splice(0,linesBuf.length);
          sequenceOfUnchangedStartedAt = currIndex;
        }
        if( forceDifference ) {
          lines.unshift( makeContentHashTiebreakerLine(leftHash, rightHash) );
        }
        linesRef.value = lines;
      } catch(e) {
        error.value = e;
        props.repoActions.logError(`Failed when preparing diff results: ${e}`);
        throw e;
      }
    };

    async function run() {
      error.value = '';
      linesRef.value = undefined;
      statisticsLeft.value = {};
      statisticsRight.value = {};
      resetMemorySaveGate();
      try {
        await Promise.all([
          fetchDataLeft(),
          fetchDataRight(),
          (async () => { return true; })(),
        ]).then(prepareDiffs);
      } catch(e) {
        // fetchDataLeft/fetchDataRight/prepareDiffs already set `error` and reported
        // the failure; just record it here so the rejection is handled and the
        // inline status resolves to an error instead of an unhandled rejection.
        error.value = e;
      }
    }

    onMounted(run);
    watch(() => props.reloadKey, run);

    watch(memorysave,()=>{
      if(!memorysave.value)
        memorySaveOffResolve(true);
    });

    return { error, lines: linesRef, hasValue, statisticsLeft, statisticsRight, memorysave, onCopy };
  },
}

export default View;
