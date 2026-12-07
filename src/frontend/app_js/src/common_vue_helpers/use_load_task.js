import { ref, computed } from 'vue';

// A minimal, uniform wrapper around one load-and-prepare operation (`run`).
//
// It owns nothing about *how* run obtains its data — run may be a single
// `fetch()`, a streamed `cat-file | textconv` pipe with several promises, or
// `Promise.all([...]).then(prepare)`. It only standardizes the component-facing
// lifecycle around that operation:
//
//   execute(...args)  -> call run(...args), store the result, track busy/error
//   reset()           -> clear back to "not loaded yet"
//
// The args are forwarded to run, so "replay with different parameters" is just
// calling execute again with different args.
//
// `hasRun` (and `notReady`) distinguishes "not loaded yet" from "loaded, but
// the result is empty/falsy" — the pages previously used `!data`, which conflates
// the two. `notReady` is true only before the first successful run and when no
// error is set.
//
// Usage: const task = useLoadTask(repoActions.catFileTextconv);
//        await task.execute(resourceSpec, filename, params);
function useLoadTask(run) {
  if (typeof run !== 'function')
    throw new Error('useLoadTask: run must be a function');

  const data = ref(undefined);
  const error = ref('');
  const isBusy = ref(false);
  const hasRun = ref(false);
  const notReady = computed(() => !hasRun.value && !error.value);

  async function execute(...args) {
    error.value = '';
    isBusy.value = true;
    try {
      const result = await run(...args);
      data.value = result;
      hasRun.value = true;
      return result;
    } catch (e) {
      error.value = e;
      throw e; // the caller is responsible for reporting (repoActions.logError)
    } finally {
      isBusy.value = false;
    }
  }

  function reset() {
    data.value = undefined;
    error.value = '';
    hasRun.value = false;
    isBusy.value = false;
  }

  return { data, error, isBusy, hasRun, notReady, execute, reset };
}

export default useLoadTask;
