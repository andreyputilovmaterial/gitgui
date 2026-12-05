
import './styles_popup.css';
import logErr from '../_log_error_proxy';
import mountWidgetToComponent from './component_widget_window';

function buildPopup({ value, resolve, reject, mode, validate }) {
  const backdrop = document.createElement('div');
  const popup = document.createElement('div');

  backdrop.className = 'mdm-ui-control-popup-backdrop mdm-ui-filepicker-backdrop';
  popup.className = 'mdm-ui-control-popup-window mdm-ui-filepicker-window';
  mountWidgetToComponent(popup, resolve, reject, { value, mode, validate });
  return { backdrop, popup };
}

/*
 * Center the popup in the viewport, clamped so it always stays on screen.
 * The file picker is a dialog-sized surface (unlike the small range pickers),
 * so a fixed centered layout reads most like a native file dialog.
 */
function positionPopup() {
  const minMargin = 16;
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;

  let width = Math.min(560, viewportWidth - minMargin * 2);
  let height = Math.min(480, viewportHeight - minMargin * 2);
  width = Math.max(300, width);
  height = Math.max(220, height);

  return {
    left: `${Math.round((viewportWidth - width) / 2)}px`,
    top: `${Math.round((viewportHeight - height) / 2)}px`,
    width: `${width}px`,
    height: `${height}px`,
  };
}

function showPopup({ value, inputEl, event, mode, validate }) {
  const context = {
    resolve: () => { throw new Error('promise not inited!'); },
    reject: () => { throw new Error('promise not inited!'); },
    domElements: {
      backdrop: null,
      popup: null,
    },
  };
  context.promise = new Promise((resolve, reject) => {
    context.resolve = resolve;
    context.reject = reject;
    context.domElements = buildPopup({ value, resolve, reject, mode, validate });
    document.body.append(
      context.domElements.backdrop,
      context.domElements.popup,
    );
    Object.assign(context.domElements.popup.style, positionPopup());
  });
  const cleanup = () => {
    if (!!context.domElements.backdrop) context.domElements.backdrop.remove();
    if (!!context.domElements.popup) context.domElements.popup.remove();
  };
  context.promise.finally(cleanup);
  context.promise.then(
    () => {},
    e => {
      if (e instanceof Error) {
        logErr('File picker popup widget: error in promise');
        logErr(e);
      }
      throw e;
    },
  );
  return context.promise;
}

export default showPopup;
