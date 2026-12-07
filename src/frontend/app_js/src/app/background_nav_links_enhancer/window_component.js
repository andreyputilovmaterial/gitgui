

import { ref, reactive, onMounted, computed, watch, } from 'vue';

import useLoadTask from '@/common_vue_helpers/use_load_task';

import safetyUrlCheck from './safetycheck';


const Window = {
  props: [
    'resolve',
    'reject',
    'url',
  ],
  template: `
<div class="gitgui-ajax-pageview-form gitgui-modal-form">
  <form  @submit.prevent="handleSubmit" :class="\`mdmreport-controls \${isBusy ? 'mdmreport-form-busy' : ''}\`">
    <fieldset class="mdmreport-controls">
      <div class="gitgui-fetched-content">
        <div class="error" style="color: #990000;">{{ error }}</div>
        <iframe :srcdoc="content" :key="\`fetch-\${lastFetchCounter}\`"></iframe>
      </div>
      <div><button type="submit" class="mdm-btn mdm-modal-close">Close</button></div>
    </fieldset>
  </form>
</div>
`,
  setup(props) {

    const isBusy = ref(false)
    const lastFetchCounter = ref(0);
    const formFields = reactive({ })

    // Load the page content through the shared load-lifecycle wrapper.
    const loadTask = useLoadTask(async () => {
      if( !safetyUrlCheck(props.url) )
        throw new Error(`Requested to fetch non-local url: decline (${props.url})`);
      const response = await fetch(props.url);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return await response.text();
    });

    const content = computed(() => {
      if( loadTask.error.value )
        return ' ';
      return loadTask.data.value ?? 'Content is loading, please wait...';
    });
    const error = loadTask.error;
    watch(loadTask.data, () => { lastFetchCounter.value++; });

    const handleSubmit = async () => {
       try {
         isBusy.value = true;
         return props.resolve('Yes!')
       } catch (err) {
         props.repoActions.logError(`Failed submitting ajax page view form: ${e}`);
         console.error('Failed submitting ajax page view form',err);
         isBusy.value = false;
         return props.reject(err);
       } finally {
         isBusy.value = false
       }
     }


  onMounted(() => {
    loadTask.execute().catch(() => {
      // loadTask.error carries the failure for the inline display.
    });
  });

  return { formFields, handleSubmit, isBusy, content, error, lastFetchCounter }
}
}
export default Window;
