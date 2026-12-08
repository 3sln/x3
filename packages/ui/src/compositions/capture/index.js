// @3sln/ui/capture: screenshots of the app's own tab through the browser's screen-capture picker.
// `createTabCaptureSession({window})` asks once (getDisplayMedia), reuses the chosen stream for every snapshot and
// stops it on `stop()`, on an aborted signal or when the person ends sharing. `supported(window)` is feature
// detection only: whether the browser offers getDisplayMedia at all.

const canceled = () => new DOMException('Capture canceled', 'AbortError');

/** Whether this browser offers screen capture (feature detection only). */
export const supported = (win = globalThis.window) => typeof win?.navigator?.mediaDevices?.getDisplayMedia === 'function';

/**
 * A capture session: `start({signal})` (the chooser alone), `capture({signal, name}) -> Promise<File>` (one PNG per call), `stop()`. The first capture
 * shows the browser's chooser (it needs a user gesture); later ones reuse the stream. Aborting `signal` (the
 * one given to the first capture, or the latest) stops the stream, as does the person ending sharing.
 */
export function createTabCaptureSession({window: win = globalThis.window} = {}) {
  let stream, controller, boundSignal, boundAbort, busy = false, count = 0;
  const stop = () => {
    const current = stream;
    stream = null;
    controller?.abort();
    controller = null;
    if (boundSignal && boundAbort) boundSignal.removeEventListener('abort', boundAbort);
    boundSignal = boundAbort = null;
    for (const track of current?.getTracks() ?? []) track.stop();
  };
  // Under `busy`: bind the signal and, when there is no stream, show the chooser (needs a user gesture).
  const acquire = async signal => {
    controller ??= new AbortController();
    const lifetime = controller.signal;
    if (signal !== boundSignal) {
      if (boundSignal && boundAbort) boundSignal.removeEventListener('abort', boundAbort);
      boundSignal = signal;
      boundAbort = stop;
      signal?.addEventListener('abort', stop, {once: true});
    }
    if (!stream) {
      const chosen = await win.navigator.mediaDevices.getDisplayMedia({video: true, audio: false, preferCurrentTab: true, selfBrowserSurface: 'include'});
      if (lifetime.aborted) { chosen.getTracks().forEach(t => t.stop()); throw canceled(); }
      stream = chosen;
      for (const track of stream.getTracks()) track.addEventListener?.('ended', stop, {once: true});
    }
    return lifetime;
  };
  const run = async (signal, job) => {
    if (busy) throw new Error('A snapshot is already being captured.');
    if (signal?.aborted) throw canceled();
    if (!supported(win)) throw new DOMException('Screen capture is not available in this browser.', 'NotSupportedError');
    busy = true;
    try {
      return await job(await acquire(signal));
    } catch (error) {
      if (!stream) stop();
      throw error;
    } finally {
      busy = false;
    }
  };
  const capture = ({signal, name} = {}) => run(signal, async lifetime => {
    const file = await snapshot(stream, {win, signal: lifetime, name: name || `app-screenshot-${count + 1}.png`});
    count++;
    return file;
  });
  /** Show the chooser now (inside the press that asks) and keep the stream for the captures that follow. */
  const start = ({signal} = {}) => run(signal, () => {});
  return {capture, start, stop};
}

async function snapshot(stream, {win, signal, name}) {
  const video = win.document.createElement('video');
  try {
    if (signal.aborted) throw canceled();
    video.srcObject = stream;
    video.muted = true;
    await video.play();
    await new Promise((resolve, reject) => {
      let frame;
      const abort = () => {
        if (frame !== undefined) video.cancelVideoFrameCallback ? video.cancelVideoFrameCallback(frame) : win.cancelAnimationFrame?.(frame);
        reject(canceled());
      };
      const finish = () => { signal.removeEventListener('abort', abort); resolve(); };
      signal.addEventListener('abort', abort, {once: true});
      if (signal.aborted) return abort();
      frame = video.requestVideoFrameCallback ? video.requestVideoFrameCallback(finish) : win.requestAnimationFrame(finish);
    });
    if (signal.aborted) throw canceled();
    const canvas = win.document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    if (!canvas.width || !canvas.height) throw new Error('The shared view is not ready.');
    canvas.getContext('2d').drawImage(video, 0, 0);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (signal.aborted) throw canceled();
    if (!blob) throw new Error('Could not create a screenshot.');
    return new File([blob], name, {type: 'image/png'});
  } finally {
    video.srcObject = null;
  }
}
