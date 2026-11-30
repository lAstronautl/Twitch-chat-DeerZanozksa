const CAPTURE_WIDTH = 640;
const CAPTURE_HEIGHT = 360;
const CANVAS_MARGIN = 12;
const CANVAS_SCALE = 3;
const IDLE_STOP_DELAY = 5000;

let captureVideo = null;
let captureStream = null;
let captureDisplay = null;
let drawTimer;
let idleStopTimer = 0;
let capturePending = false;
let capturedKey;
let captureGeneration = 0;
let captureKind = '';
const RESTART_DELAY = 1500;

const glassWanted = () => OVERLAY && S.theme === 'glass2';

function syncGlass(item) {
  const canvas = item.querySelector('canvas.gl');
  if (glassWanted() && !canvas) item.prepend(createEl('canvas', 'gl'));
  else if (!glassWanted() && canvas) canvas.remove();
}

function ensureGlass() {
  if (glassWanted() && chat.children.length) startCapture();
}

function updateGlass() {
  if (!OVERLAY) return;
  const key = `${S.gsrc}|${S.gwin}|${S.gfps}`;
  if ((captureStream || capturePending) && (!glassWanted() || capturedKey !== key)) stopCapture();
  capturedKey = key;
  ensureGlass();
}

async function startCapture() {
  if (capturePending || captureStream) return;
  capturePending = true;
  const generation = captureGeneration;
  try {
    const source = await api.glassSource({ kind: S.gsrc, name: S.gwin });
    captureDisplay = await api.display();
    if (!source || !captureDisplay) throw new Error(L('нет данных об экране'));
    const sourceId = source.id;
    captureKind = source.kind;
    // Whole-screen capture sees the glass itself: no colour boost there, so the reflection settles instead of growing.
    document.body.classList.toggle('gl-flat', captureKind === 'screen');
    if (S.gsrc === 'window' && captureKind === 'screen') setStatus(L('Liquid Glass: окно для фона не найдено, беру весь экран'));
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        mandatory: {
          chromeMediaSource: 'desktop',
          chromeMediaSourceId: sourceId,
          maxWidth: CAPTURE_WIDTH,
          maxHeight: CAPTURE_HEIGHT,
          maxFrameRate: S.gfps
        }
      }
    });
    // settings changed while the capture was starting: this stream is already out of date
    if (generation !== captureGeneration) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    captureStream = stream;
    captureVideo = document.createElement('video');
    captureVideo.muted = true;
    captureVideo.srcObject = captureStream;
    // the chosen window was closed: pick a background again (falls back to the top window)
    captureStream.getVideoTracks()[0].addEventListener('ended', () => {
      stopCapture();
      setTimeout(ensureGlass, RESTART_DELAY);
    });
    await captureVideo.play();
    if (!glassWanted()) {
      stopCapture();
      return;
    }
    drawTimer = setInterval(drawGlass, 1000 / S.gfps);
  } catch (error) {
    setStatus(L('Захват экрана не удался: ') + error.message);
    releaseCapture(); // no restart loop on a persistent error
  } finally {
    capturePending = false;
    // a restart was requested while this one was pending
    if (generation !== captureGeneration && glassWanted()) setTimeout(ensureGlass, 0);
  }
}

function stopCapture() {
  captureGeneration += 1;
  releaseCapture();
}

function releaseCapture() {
  clearInterval(drawTimer);
  if (captureStream) captureStream.getTracks().forEach((track) => track.stop());
  captureStream = null;
  captureVideo = null;
}

function drawGlass() {
  if (!captureVideo || !captureVideo.videoWidth) return;
  if (!chat.children.length) {
    if (!idleStopTimer) {
      idleStopTimer = setTimeout(() => {
        idleStopTimer = 0;
        if (!chat.children.length) stopCapture();
      }, IDLE_STOP_DELAY);
    }
    return;
  }

  const videoWidth = captureVideo.videoWidth;
  const videoHeight = captureVideo.videoHeight;
  const lens = S.glens / 100;
  const originX = screenX - captureDisplay.x;
  const originY = screenY - captureDisplay.y;

  for (const item of chat.children) {
    const canvas = item.querySelector('canvas.gl');
    if (!canvas) continue;
    const rect = item.getBoundingClientRect();
    const x = rect.left - CANVAS_MARGIN;
    const y = rect.top - CANVAS_MARGIN;
    const width = rect.width + 2 * CANVAS_MARGIN;
    const height = rect.height + 2 * CANVAS_MARGIN;
    const canvasWidth = Math.max(8, Math.floor(width / CANVAS_SCALE));
    const canvasHeight = Math.max(8, Math.floor(height / CANVAS_SCALE));
    if (canvas.width !== canvasWidth) canvas.width = canvasWidth;
    if (canvas.height !== canvasHeight) canvas.height = canvasHeight;
    canvas.getContext('2d').drawImage(
      captureVideo,
      ((originX + x + (width * lens) / 2) / captureDisplay.width) * videoWidth,
      ((originY + y + (height * lens) / 2) / captureDisplay.height) * videoHeight,
      ((width * (1 - lens)) / captureDisplay.width) * videoWidth,
      ((height * (1 - lens)) / captureDisplay.height) * videoHeight,
      0,
      0,
      canvasWidth,
      canvasHeight
    );
  }
}
