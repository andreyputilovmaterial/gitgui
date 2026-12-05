
import { makeFetchResponseErrorMessage } from '@/common_defs/helper_functions.js';

async function requestJson(url) {
  let response;
  try {
    response = await fetch(url);
  } catch (e) {
    throw new Error(`File picker request failed: ${e}`);
  }
  if (!response.ok) {
    throw new Error(await makeFetchResponseErrorMessage(response));
  }
  return response.json();
}

/*
 * Inspect a filesystem path through the backend file picker endpoint.
 *
 * Returns the backend payload:
 *   { type: 'directory', path, parent, entries: [...] }  for a folder
 *   { type: 'file'|'other', path, parent, entry: {...} }  for a non-folder
 *   throws an Error for a missing/unreadable path.
 *
 * An empty/omitted path defaults to the user's home directory. A relative path
 * is resolved against `base` (the folder currently shown in the picker).
 */
export function inspectPath(path, base) {
  const url = new URL('/componentslib/filepicker', window.location.origin);
  if (path != null && `${path}`.trim() !== '') {
    url.searchParams.set('path', `${path}`);
  }
  if (base != null && `${base}`.trim() !== '') {
    url.searchParams.set('base', `${base}`);
  }
  return requestJson(url);
}

/*
 * Quick-navigation roots: drives on Windows, "/" + home elsewhere.
 */
export function listRoots() {
  return requestJson('/componentslib/filepicker/roots');
}
