import { compileExpression, type NumericFunction } from './expression';

function required<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`MathMotion studio could not find ${selector}.`);
  return element;
}

const studio = required<HTMLElement>('.studio');
const canvas = required<HTMLCanvasElement>('#plot');
const input = required<HTMLInputElement>('#equation');
const status = required<HTMLElement>('#status');
const announcement = required<HTMLElement>('#announcement');
const speed = required<HTMLInputElement>('#speed');
const zoom = required<HTMLInputElement>('#zoom');
const timeControl = required<HTMLInputElement>('#time');
const playButton = required<HTMLButtonElement>('#play');
const playIcon = required<HTMLElement>('#play-icon');
const playText = required<HTMLElement>('#play-text');
const playLabel = required<HTMLElement>('#play-label');
const resetButton = required<HTMLButtonElement>('#reset');
const liveIndicator = required<HTMLElement>('#live-indicator');
const liveLabel = required<HTMLElement>('#live-label');
const speedValue = required<HTMLOutputElement>('#speed-value');
const zoomValue = required<HTMLOutputElement>('#zoom-value');
const timeValue = required<HTMLOutputElement>('#time-value');
const recordButton = required<HTMLButtonElement>('#record');
const recordHint = required<HTMLElement>('#record-hint');
const presetButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-eq]'));
const context = canvas.getContext('2d');

if (!context) throw new Error('MathMotion studio could not create a 2D canvas context.');
const ctx: CanvasRenderingContext2D = context;

let fn: NumericFunction = compileExpression('sin(x - t)');
let activeExpression = 'sin(x - t)';
let equationError = '';
let time = 0;
let lastFrame = 0;
let playing = true;
let verticalMax = 1.5;

const RECORD_SECONDS = 5;
const RECORD_FPS = 30;
const recordingSupported = typeof MediaRecorder !== 'undefined' && typeof canvas.captureStream === 'function';
const preferredMime = selectMimeType();

type RecordingState = {
  stream: MediaStream;
  recorder: MediaRecorder;
  chunks: Blob[];
  timer: number;
  countdown: number;
  previousTime: number;
  wasPlaying: boolean;
  finished: boolean;
};

let recording: RecordingState | null = null;

function setStatus(message: string, state: 'ok' | 'error', equationInvalid = state === 'error'): void {
  status.textContent = message;
  status.dataset.state = state;
  input.setAttribute('aria-invalid', String(equationInvalid));
}

function announce(message: string): void {
  announcement.textContent = '';
  window.setTimeout(() => {
    announcement.textContent = message;
  }, 0);
}

function refreshStatus(): void {
  if (equationError) {
    setStatus(`${equationError} Showing the last valid graph.`, 'error');
    return;
  }
  const label = prettyExpression(activeExpression);
  setStatus(playing ? `Animating y = ${label}` : `Paused at t = ${time.toFixed(2)} s · y = ${label}`, 'ok');
}

function syncPresetState(source: string): void {
  presetButtons.forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.eq === source));
  });
}

function updateEquation(): void {
  const source = input.value.trim();
  syncPresetState(source);
  if (!source) {
    equationError = 'Enter an expression in x and optional t.';
    refreshStatus();
    return;
  }

  try {
    fn = compileExpression(source);
    activeExpression = source;
    equationError = '';
    refreshStatus();
  } catch (error) {
    equationError = error instanceof Error ? error.message : 'Could not read that expression.';
    refreshStatus();
  }
}

function prettyExpression(source: string): string {
  return source.replaceAll('-', '−').replaceAll('*', '·').replaceAll('/', '÷');
}

function formatTime(value: number): string {
  return `${value.toFixed(2)} s`;
}

function syncTimeControl(): void {
  const max = Number(timeControl.max);
  time = Math.min(Math.max(time, 0), max);
  timeControl.value = String(time);
  timeValue.value = formatTime(time);
}

function setTime(value: number): void {
  time = value;
  syncTimeControl();
  refreshStatus();
}

function syncPlaybackControls(): void {
  playButton.setAttribute('aria-pressed', String(playing));
  playButton.title = playing ? 'Pause animation' : 'Play animation';
  playIcon.textContent = playing ? 'Ⅱ' : '▶';
  playText.textContent = playing ? 'Pause' : 'Play';
  playLabel.textContent = playing ? 'Animation playing' : 'Animation paused';
  liveIndicator.dataset.playing = String(playing);
  liveLabel.textContent = playing ? 'LIVE' : 'PAUSED';
}

function setPlaying(value: boolean, shouldAnnounce = true): void {
  playing = value;
  syncPlaybackControls();
  refreshStatus();
  if (shouldAnnounce) announce(playing ? 'Animation playing' : `Animation paused at ${formatTime(time)}`);
}

function togglePlayback(): void {
  if (recording) return;
  setPlaying(!playing);
}

function resetTime(): void {
  if (recording) return;
  setTime(0);
  announce('Time reset to 0 seconds');
}

function stepTime(delta: number): void {
  if (recording) return;
  setTime(time + delta);
  announce(`Time ${formatTime(time)}`);
}

function selectMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return '';
  const candidates = [
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
    'video/ogg;codecs=theora',
  ];
  return candidates.find((candidate) => MediaRecorder.isTypeSupported(candidate)) ?? '';
}

function formatDescription(mime: string): string {
  if (!mime) return 'browser default format (MIME type not reported)';
  const [type, ...parameters] = mime.split(';');
  const container = (type.split('/')[1] || type).toUpperCase();
  const codec = parameters.map((part) => part.trim()).find((part) => part.startsWith('codecs='))?.slice(7);
  return codec ? `${container} · ${codec} (${mime})` : `${container} (${mime})`;
}

function extensionForMime(mime: string): string {
  const subtype = mime.split(';')[0].split('/')[1] || '';
  if (subtype === 'x-matroska') return 'mkv';
  if (subtype === 'ogg') return 'ogv';
  return subtype || 'bin';
}

function fileSlug(source: string): string {
  return source
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]+/g, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'animation';
}

function setupRecordingControl(): void {
  if (!recordingSupported) {
    recordButton.disabled = true;
    recordHint.textContent = 'Video recording is not available in this browser. The animation preview still works.';
    return;
  }
  recordButton.disabled = false;
  recordHint.textContent = `Records ${RECORD_SECONDS} seconds locally, without audio · ${formatDescription(preferredMime)}.`;
}

function startRecording(): void {
  if (recording || !recordingSupported) return;

  const stream = canvas.captureStream(RECORD_FPS);
  let requestedMime = preferredMime;
  let recorder: MediaRecorder;
  try {
    recorder = requestedMime ? new MediaRecorder(stream, { mimeType: requestedMime }) : new MediaRecorder(stream);
  } catch {
    if (!requestedMime) {
      stream.getTracks().forEach((track) => track.stop());
      setStatus('Could not start recording in this browser.', 'error', false);
      return;
    }
    requestedMime = '';
    try {
      recorder = new MediaRecorder(stream);
    } catch {
      stream.getTracks().forEach((track) => track.stop());
      setStatus('Could not start recording in this browser.', 'error', false);
      return;
    }
  }

  const state: RecordingState = {
    stream,
    recorder,
    chunks: [],
    timer: 0,
    countdown: 0,
    previousTime: time,
    wasPlaying: playing,
    finished: false,
  };
  recording = state;

  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) state.chunks.push(event.data);
  };
  recorder.onerror = () => {
    finishRecording(state, null, 'The browser stopped the recording unexpectedly.');
  };
  recorder.onstop = () => {
    finishRecording(state, new Blob(state.chunks, { type: state.recorder.mimeType || requestedMime || undefined }), null);
  };

  time = 0;
  syncTimeControl();
  playing = true;
  syncPlaybackControls();
  setStatus(`Recording a ${RECORD_SECONDS}-second clip…`, 'ok', false);
  announce('Recording started');

  recordButton.disabled = true;
  recordButton.setAttribute('aria-busy', 'true');
  recordButton.textContent = `● Recording ${RECORD_SECONDS}s…`;

  const startedAt = performance.now();
  state.countdown = window.setInterval(() => {
    const remaining = Math.max(0, RECORD_SECONDS - Math.floor((performance.now() - startedAt) / 1000));
    recordButton.textContent = `● Recording ${remaining}s…`;
  }, 250);

  try {
    recorder.start(250);
    state.timer = window.setTimeout(() => {
      if (recorder.state !== 'inactive') recorder.stop();
    }, RECORD_SECONDS * 1000);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not start recording.';
    finishRecording(state, null, message);
  }
}

function finishRecording(state: RecordingState, blob: Blob | null, error: string | null): void {
  if (state.finished) return;
  state.finished = true;
  window.clearTimeout(state.timer);
  window.clearInterval(state.countdown);
  if (state.recorder.state !== 'inactive') state.recorder.stop();
  state.stream.getTracks().forEach((track) => track.stop());

  time = state.previousTime;
  syncTimeControl();
  playing = state.wasPlaying;
  syncPlaybackControls();
  recordButton.disabled = !recordingSupported;
  recordButton.removeAttribute('aria-busy');
  recordButton.textContent = '● Record 5s clip';
  recording = null;

  if (error || !blob || blob.size === 0) {
    const message = error ?? 'No video data was recorded.';
    setStatus(`Recording failed: ${message}`, 'error', false);
    announce(`Recording failed. ${message}`);
    setupRecordingControl();
    return;
  }

  const actualMime = state.recorder.mimeType || '';
  const format = formatDescription(actualMime);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const filename = `mathmotion-${fileSlug(activeExpression)}-${stamp}.${extensionForMime(actualMime)}`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);

  setStatus(`Saved ${filename} · ${format}.`, 'ok', false);
  recordHint.textContent = `Last export: ${format}. Recording stays on your device.`;
  announce(`Video saved as ${filename}. Format ${format}.`);
}

function niceStep(value: number): number {
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const normalized = value / magnitude;
  const step = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  return step * magnitude;
}

function drawAxes(
  center: { x: number; y: number },
  area: { left: number; top: number; width: number; height: number },
  range: number,
  yMax: number,
): void {
  const xStep = niceStep(range / 5);
  const yStep = niceStep(yMax / 3);
  const xScale = area.width / (2 * range);
  const yScale = (area.height / 2 - 8) / yMax;

  ctx.save();
  ctx.font = '10px Inter, ui-sans-serif, system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#3d4a41';
  ctx.fillStyle = '#c9d1c9';

  for (let x = -range; x <= range + 1e-9; x += xStep) {
    const px = center.x + x * xScale;
    ctx.beginPath();
    ctx.moveTo(px, area.top);
    ctx.lineTo(px, area.top + area.height);
    ctx.stroke();
    if (Math.abs(x) > 1e-9) {
      ctx.textAlign = 'center';
      ctx.fillText(formatTick(x), px, area.top + area.height + 13);
    }
  }

  for (let y = -yMax; y <= yMax + 1e-9; y += yStep) {
    const py = center.y - y * yScale;
    ctx.beginPath();
    ctx.moveTo(area.left, py);
    ctx.lineTo(area.left + area.width, py);
    ctx.stroke();
    if (Math.abs(y) > 1e-9) {
      ctx.textAlign = 'right';
      ctx.fillText(formatTick(y), center.x - 7, py);
    }
  }

  ctx.strokeStyle = '#8fa296';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(area.left, center.y);
  ctx.lineTo(area.left + area.width, center.y);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(center.x, area.top);
  ctx.lineTo(center.x, area.top + area.height);
  ctx.stroke();

  ctx.fillStyle = '#eef1ee';
  ctx.textAlign = 'right';
  ctx.fillText('x', area.left + area.width + 2, center.y - 9);
  ctx.textAlign = 'left';
  ctx.fillText('y', center.x + 7, area.top + 6);
  ctx.fillText('0', center.x + 6, center.y + 11);
  ctx.restore();
}

function formatTick(value: number): string {
  if (Math.abs(value) >= 100 || Number.isInteger(value)) return String(Math.round(value * 100) / 100);
  return String(Number(value.toFixed(2)));
}

function draw(timestamp: number): void {
  const ratio = Math.max(1, Math.min(window.devicePixelRatio || 1, 2));
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) {
    requestAnimationFrame(draw);
    return;
  }

  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#252d27';
  ctx.fillRect(0, 0, width, height);

  const area = { left: 32, top: 12, width: Math.max(1, width - 44), height: Math.max(1, height - 38) };
  const center = { x: area.left + area.width / 2, y: area.top + area.height / 2 };
  const range = Number(zoom.value);
  const xScale = area.width / (2 * range);
  const samples: { px: number; y: number }[] = [];
  const magnitudes: number[] = [];

  for (let px = area.left; px <= area.left + area.width; px += 1) {
    const x = (px - center.x) / xScale;
    let y: number;
    try {
      y = fn({ x, t: time });
    } catch {
      y = Number.NaN;
    }
    if (Number.isFinite(y) && Math.abs(y) < 1e12) {
      samples.push({ px, y });
      magnitudes.push(Math.abs(y));
    } else {
      samples.push({ px, y: Number.NaN });
    }
  }

  magnitudes.sort((a, b) => a - b);
  const percentile = magnitudes.length ? magnitudes[Math.floor((magnitudes.length - 1) * 0.95)] : 1;
  const targetMax = Math.min(1e6, Math.max(1, niceStep(percentile)));
  verticalMax += (targetMax - verticalMax) * 0.12;
  const yMax = verticalMax;
  const yScale = (area.height / 2 - 8) / yMax;

  drawAxes(center, area, range, yMax);

  ctx.save();
  ctx.beginPath();
  ctx.rect(area.left, area.top, area.width, area.height);
  ctx.clip();
  ctx.strokeStyle = '#eefa94';
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(238, 250, 148, 0.45)';
  ctx.shadowBlur = 8;
  ctx.beginPath();

  let drawing = false;
  let previousY = Number.NaN;
  let previousPy = 0;
  for (const sample of samples) {
    const py = center.y - sample.y * yScale;
    const valid = Number.isFinite(sample.y) && Number.isFinite(py) && Math.abs(py - center.y) <= area.height * 1.5;
    const jump = drawing && Math.abs(py - previousPy) > area.height * 0.4;
    const pole = drawing && Math.sign(sample.y) !== Math.sign(previousY) && Math.abs(sample.y - previousY) > yMax;
    if (!valid || jump || pole) {
      drawing = false;
      previousY = sample.y;
      previousPy = py;
      continue;
    }
    if (!drawing) {
      ctx.moveTo(sample.px, py);
      drawing = true;
    } else {
      ctx.lineTo(sample.px, py);
    }
    previousY = sample.y;
    previousPy = py;
  }
  ctx.stroke();
  ctx.restore();

  if (lastFrame && playing) {
    time += Math.min((timestamp - lastFrame) / 1000, 0.05) * Number(speed.value);
    if (time > Number(timeControl.max)) time = 0;
    syncTimeControl();
  }
  lastFrame = timestamp;

  requestAnimationFrame(draw);
}

input.addEventListener('input', () => {
  if (recording) return;
  updateEquation();
});
presetButtons.forEach((button) => {
  button.addEventListener('click', () => {
    if (recording) return;
    input.value = button.dataset.eq ?? '';
    updateEquation();
  });
});
speed.addEventListener('input', () => {
  if (recording) return;
  speedValue.value = `${Number(speed.value).toFixed(1)}×`;
});
zoom.addEventListener('input', () => {
  if (recording) return;
  zoomValue.value = `±${zoom.value}`;
});
timeControl.addEventListener('input', () => {
  if (recording) return;
  setTime(Number(timeControl.value));
});
timeControl.addEventListener('change', () => {
  announce(`Time ${formatTime(time)}`);
});
playButton.addEventListener('click', togglePlayback);
resetButton.addEventListener('click', resetTime);
recordButton.addEventListener('click', startRecording);

document.addEventListener('keydown', (event) => {
  if (recording || event.altKey || event.ctrlKey || event.metaKey) return;
  const target = event.target instanceof HTMLElement ? event.target : null;
  if (target && target !== document.body && !studio.contains(target)) return;

  const editable = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement || Boolean(target?.isContentEditable);
  if (editable) return;
  const slider = target instanceof HTMLInputElement && target.type === 'range';

  if (event.code === 'Space' && !slider && !(target instanceof HTMLButtonElement)) {
    event.preventDefault();
    togglePlayback();
    return;
  }
  if (event.key.toLowerCase() === 'r' && !slider) {
    event.preventDefault();
    resetTime();
    return;
  }
  if (!slider && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
    event.preventDefault();
    stepTime(event.key === 'ArrowLeft' ? -0.25 : 0.25);
  }
});

syncPlaybackControls();
syncTimeControl();
updateEquation();
setupRecordingControl();
requestAnimationFrame(draw);
