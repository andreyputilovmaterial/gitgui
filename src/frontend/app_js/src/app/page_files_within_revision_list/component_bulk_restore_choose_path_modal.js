

import { reactive, ref, computed, } from 'vue';

import './style_bulk_restore_form.css';


const ModalConfirmContinueIfPathsNotVerified = {
  props: [
    'resolve',
    'reject',
    'repoStatus',
    'repoActions',
  ],
  template: `
<form  @submit.prevent="handleSubmit" class="gitgui-modal-form git-repo-modal-form-bulk-restore-choose-path mdmreport-controls">
  <p>Choose a folder where you want your files saved.</p>
  <div class="mdmreport-controls-group mdmreport-controls-group-nonegmargin">
    <div class="error">{{ validationMessage }}</div>
    <component-input-filepicker v-model="formFields.dest" mode="directory" class="mdmreport-control" placeholder="Paste a folder path or browse…" />
  </div>
  <div class="bulk-restore-options">
    <label class="bulk-restore-option">
      <input class="bulk-restore-option-checkbox" type="checkbox" v-model="formFields.overwrite" />
      <span class="bulk-restore-option-text">Overwrite existing files</span>
    </label>
    <label v-if="tarfileFilterSupported" class="bulk-restore-option">
      <input class="bulk-restore-option-checkbox" type="checkbox" v-model="formFields.filterData" />
      <span class="bulk-restore-option-text">Set "filter=data" tar arg (safety constraint)</span>
    </label>
  </div>
  <div class="buttons-confirm">
    <button type="submit" class="gitgui-button-close button-confirm">Yes, restore to this folder</Button>
    <button type="button" class="gitgui-button-close button-cancel" @click.prevent="reject">No, get me back</Button>
  </div>
</form>
`,
  setup(props) {

    const formFields = reactive({
      dest: '',
      overwrite: true,
      filterData: true,
    });
    const validationMessage = ref('');
    const tarfileFilterSupported = computed(() => !!props.repoStatus?.config?.info?.tarfile_filter_supported);

    function hasValue(value) {
      if( typeof value==='number' )
        return true;
      else if( typeof value==='string' )
        return !(/^\s*$/.test(value))
      else
        return !!value;
    }

    const handleSubmit = async () => {
      try {
        if( !hasValue(formFields.dest) ) {
          validationMessage.value = 'Please choose a folder.'
          return false;
        }
        return props.resolve({
          dest: formFields.dest,
          overwrite: formFields.overwrite,
          filterData: formFields.filterData,
        })
      } catch (err) {
        props.repoActions.logError(err);
      }
    }

    return { handleSubmit, formFields, validationMessage, tarfileFilterSupported };
  },
}

export default ModalConfirmContinueIfPathsNotVerified;
