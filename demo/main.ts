import Chaimu, { type AudioPlayer } from "../src/index";

const AUDIO_URL = "https://s3.toil.cc/vot/translated.mp3";
const MAX_VOLUME = 200;
const DEFAULT_VIDEO_VOLUME = 10;
const COPY_RESET_MS = 1600;

// Selecting a package manager only swaps the command, never the copy UI state.
const INSTALL_COMMANDS = { npm: "npm install chaimu", bun: "bun add chaimu" } as const;
type Manager = keyof typeof INSTALL_COMMANDS;

function q<T extends HTMLElement>(selector: string): T {
  const node = document.querySelector<T>(selector);
  if (!node) {
    throw new Error(`demo: ${selector} is missing from the page`);
  }

  return node;
}

const playerEl = q<HTMLElement>("#player");
const video = q<HTMLVideoElement>("#video");
const coverBtn = q<HTMLButtonElement>("#cover");
const playBtn = q<HTMLButtonElement>("#play");
const seekEl = q<HTMLInputElement>("#seek");
const elapsedEl = q<HTMLElement>("#elapsed");
const durationEl = q<HTMLElement>("#duration");
const fullscreenBtn = q<HTMLButtonElement>("#fullscreen");
const errorEl = q<HTMLElement>("#error");
const webRadio = q<HTMLInputElement>('input[name=output][value="web"]');
const nativeRadio = q<HTMLInputElement>('input[name=output][value="native"]');
const volumeEl = q<HTMLInputElement>("#volume");
const volumeValueEl = q<HTMLOutputElement>("#volume-value");
const muteBtn = q<HTMLButtonElement>("#mute");
const videoVolumeEl = q<HTMLInputElement>("#video-volume");
const videoMuteBtn = q<HTMLButtonElement>("#video-mute");
const boostEl = q<HTMLInputElement>("#boost");
const boostNoteEl = q<HTMLElement>("#boost-note");
const speedEl = q<HTMLSelectElement>("#speed");
const copyBtn = q<HTMLButtonElement>("#copy");
const copyLabelEl = q<HTMLElement>("#copy-label");
const exampleEl = q<HTMLElement>("#example");
const managerRadios = [
  q<HTMLInputElement>('input[name=manager][value="npm"]'),
  q<HTMLInputElement>('input[name=manager][value="bun"]'),
];
const installCommandEl = q<HTMLElement>("#install-command");
const copyInstallBtn = q<HTMLButtonElement>("#copy-install");
const copyInstallLabelEl = q<HTMLElement>("#copy-install-label");

// preferAudio keeps the plain AudioPlayer, the one that owns setNativeOutput().
const chaimu = new Chaimu({ video, url: AUDIO_URL, preferAudio: true });
const player = chaimu.player as AudioPlayer;

let volume = 100; // audible percent; the slider max carries the boost range
let muted = false;
// The video element owns its own mix, so only its last audible level is kept.
let videoRestore = DEFAULT_VIDEO_VOLUME;
let playbackRequested = false;
let watchedAudio: HTMLAudioElement | undefined;
let customRateOption: HTMLOptionElement | undefined;

const usesNative = () => nativeRadio.checked;
const maxVolume = () => (boostEl.checked && !usesNative() ? MAX_VOLUME : 100);

function report(message: string) {
  errorEl.textContent = message;
  errorEl.hidden = !message;
}

const MEDIA_FAILURES: Record<number, string> = {
  [MediaError.MEDIA_ERR_ABORTED]: "loading was interrupted",
  [MediaError.MEDIA_ERR_NETWORK]: "couldn't be downloaded, check your connection",
  [MediaError.MEDIA_ERR_DECODE]: "couldn't be decoded",
  [MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED]: "source is unavailable",
};

function mediaFailure(element: HTMLMediaElement, label: string) {
  const reason = MEDIA_FAILURES[element.error?.code ?? 0] ?? "failed to load";
  return `${label} ${reason}.`;
}

// The player clears its own element with src="", which is not a real failure.
// A cold load while offline is not news either: only speak up after a play request.
function checkAudio() {
  const failed = Boolean(player.audio.error && player.audio.getAttribute("src"));
  if (playbackRequested) {
    report(failed ? mediaFailure(player.audio, "Translated audio") : "");
  }
}

// The player replaces its audio element when the output path changes.
function watchAudioErrors() {
  watchedAudio?.removeEventListener("error", checkAudio);
  watchedAudio = player.audio;
  watchedAudio.addEventListener("error", checkAudio);
}

function formatTime(seconds: number) {
  const total = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

// Transport, progress and fullscreen. Time updates only ever touch this half.
function renderPlayback() {
  const total = Number.isFinite(video.duration) ? video.duration : 0;
  const time = Math.max(video.currentTime, 0);
  const ratio = total > 0 ? Math.min(time / total, 1) : 0;
  const playing = !video.paused && !video.ended;
  const fullscreen = Boolean(document.fullscreenElement);

  playerEl.dataset.playing = String(playing);
  playerEl.dataset.fullscreen = String(fullscreen);
  playerEl.style.setProperty("--progress", `${(ratio * 100).toFixed(2)}%`);
  elapsedEl.textContent = formatTime(time);
  durationEl.textContent = formatTime(total);
  playBtn.ariaLabel = playing ? "Pause" : "Play";
  coverBtn.ariaLabel = playing ? "Pause video" : "Play video";
  fullscreenBtn.ariaLabel = fullscreen ? "Exit fullscreen" : "Enter fullscreen";

  // Without a duration there is nothing to map a position onto.
  seekEl.disabled = total === 0;
  seekEl.max = String(total);
  if (total > 0) {
    seekEl.value = String(Math.min(time, total));
  }
}

// Both volume controls share one contract: .value is the audible percent,
// .max the range limit and --level the bar fill as a fraction of that limit.
// The readout is optional: the video mix keeps its level in a tooltip instead.
function renderSlider(
  slider: HTMLInputElement,
  output: HTMLOutputElement | null,
  level: number,
  max: number,
  isMuted: boolean,
) {
  slider.max = String(max);
  slider.value = String(level);
  slider.style.setProperty("--level", `${(level / max) * 100}%`);
  slider.ariaValueText = isMuted ? `${level}% muted` : `${level}%`;

  if (output) {
    output.textContent = `${level}%`;
  }
}

function renderMuteButton(button: HTMLButtonElement, isMuted: boolean, track: string) {
  button.ariaPressed = String(isMuted);
  button.ariaLabel = isMuted ? `Unmute ${track}` : `Mute ${track}`;
}

// Translation mix, boost switch and the writes into the library's player.
function renderAudio() {
  const max = maxVolume();
  const level = Math.min(volume, max);

  renderSlider(volumeEl, volumeValueEl, level, max, muted);
  // At zero the button restores a usable level, so it reads as Unmute.
  renderMuteButton(muteBtn, muted || level === 0, "translation");

  // Native output has no gain node, so boost stays off there.
  const native = usesNative();
  boostEl.disabled = native;
  boostNoteEl.textContent = native ? "Requires Web Audio" : `Raise the limit to ${MAX_VOLUME}%`;

  player.audio.muted = muted;
  player.volume = level / 100;
}

// The video element is the source of truth for its own mix: this only mirrors
// it into the controls, so a change made anywhere else lands in the UI too.
function renderVideoVolume() {
  const level = Math.round(Math.min(Math.max(video.volume, 0), 1) * 100);

  if (level > 0) {
    videoRestore = level;
  }

  renderSlider(videoVolumeEl, null, level, 100, video.muted);
  // The transport has no room for the readout, so the level rides in the tooltip.
  videoVolumeEl.title = `Video volume: ${level}%`;
  renderMuteButton(videoMuteBtn, video.muted || level === 0, "video");
}

// Same rule for the rate: show whatever the element actually plays at.
function renderRate() {
  const rate = video.playbackRate;

  customRateOption?.remove();
  customRateOption = undefined;

  const preset = [...speedEl.options].find((option) => Number(option.value) === rate);
  if (preset) {
    preset.selected = true;
    return;
  }

  // A rate set from outside the preset list gets one temporary entry.
  const option = new Option(`${Number(rate.toFixed(3))}×`, String(rate));
  speedEl.add(option);
  customRateOption = option;
  speedEl.value = String(rate);
}

async function togglePlayback() {
  playbackRequested = true;

  if (!video.paused && !video.ended) {
    video.pause();
    return;
  }

  try {
    await video.play();
    // The audio track may have failed while loading, before this click.
    checkAudio();
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return;
    }

    report(
      video.error
        ? mediaFailure(video, "Video")
        : "Playback couldn't start. Check your connection and try again.",
    );
  }
}

async function toggleFullscreen() {
  try {
    await (document.fullscreenElement ? document.exitFullscreen() : playerEl.requestFullscreen());
  } catch {
    report("Fullscreen isn't available in this browser.");
  }
}

async function setOutput() {
  const requestedNative = usesNative();

  try {
    await player.setNativeOutput(requestedNative);
  } catch {
    report("Output couldn't be switched.");
  }

  // Report the mode the library actually settled on: a failed or superseded
  // switch must not leave the radios showing the click instead of reality.
  const native = !chaimu.audioContext;
  if (!requestedNative && native) {
    report("Web Audio isn't available here, so playback stays on native output.");
  }

  nativeRadio.checked = native;
  webRadio.checked = !native;
  if (native) {
    // Boost runs through the gain node, which only exists on the Web Audio path.
    boostEl.checked = false;
  }

  volume = Math.min(volume, maxVolume());
  watchAudioErrors();
  renderAudio();
}

// Each copy button owns its label and timer, so the two never reset each other.
function createCopyAction(label: HTMLElement, text: () => string) {
  const idle = label.textContent ?? "Copy";
  let timer: ReturnType<typeof setTimeout> | undefined;
  let run = 0;

  const reset = () => {
    run += 1;
    clearTimeout(timer);
    timer = undefined;
    label.textContent = idle;
  };

  const copy = async () => {
    const attempt = (run += 1);
    let feedback = "Copied";

    try {
      await navigator.clipboard.writeText(text());
    } catch {
      feedback = "Copy failed";
    }

    // A superseded attempt, from a second click or a reset, must not speak.
    if (attempt !== run) {
      return;
    }

    label.textContent = feedback;
    clearTimeout(timer);
    timer = setTimeout(() => {
      label.textContent = idle;
    }, COPY_RESET_MS);
  };

  return { copy, reset };
}

// The copied text is read at click time, so switching the manager stays honest.
const copyUsage = createCopyAction(copyLabelEl, () => exampleEl.textContent?.trim() ?? "");
const copyInstall = createCopyAction(
  copyInstallLabelEl,
  () => installCommandEl.textContent?.trim() ?? "",
);

function selectedManager(): Manager {
  return managerRadios.some((radio) => radio.checked && radio.value === "bun") ? "bun" : "npm";
}

function renderInstall() {
  installCommandEl.textContent = INSTALL_COMMANDS[selectedManager()];
}

function wireEvents() {
  coverBtn.addEventListener("click", () => void togglePlayback());
  playBtn.addEventListener("click", () => void togglePlayback());

  for (const type of [
    "play",
    "pause",
    "ended",
    "timeupdate",
    "durationchange",
    "loadedmetadata",
    "seeking",
    "seeked",
  ]) {
    video.addEventListener(type, renderPlayback);
  }
  // External writes to the element, from the browser or another script, show up here.
  video.addEventListener("volumechange", renderVideoVolume);
  video.addEventListener("ratechange", renderRate);
  video.addEventListener("playing", () => {
    checkAudio();
    renderPlayback();
  });
  video.addEventListener("error", () => {
    if (playbackRequested) {
      report(mediaFailure(video, "Video"));
    }
  });

  seekEl.addEventListener("input", () => {
    if (video.duration > 0) {
      video.currentTime = Math.min(Number(seekEl.value), video.duration);
    }
    renderPlayback();
  });

  volumeEl.addEventListener("input", () => {
    volume = Number(volumeEl.value);
    if (volume > 0) {
      muted = false;
    }
    renderAudio();
  });

  muteBtn.addEventListener("click", () => {
    if (volume === 0) {
      // The level is already silent, so the button restores a usable volume.
      volume = 100;
      muted = false;
    } else {
      muted = !muted;
    }
    renderAudio();
  });

  boostEl.addEventListener("change", () => {
    // Leaving boost must not keep the gain above the new limit.
    volume = Math.min(volume, maxVolume());
    renderAudio();
  });

  videoVolumeEl.addEventListener("input", () => {
    const level = Math.min(Math.max(Number(videoVolumeEl.value), 0), 100);
    video.volume = level / 100;
    if (level > 0) {
      // Raising the slider is also the unmute gesture, so the two controls agree.
      video.muted = false;
    }
    renderVideoVolume();
  });

  videoMuteBtn.addEventListener("click", () => {
    if (video.volume === 0) {
      // Nothing audible to unmute, so come back to the last chosen level.
      video.volume = videoRestore / 100;
      video.muted = false;
    } else {
      // Muting keeps the level, so unmuting returns to it without a restore step.
      video.muted = !video.muted;
    }
    renderVideoVolume();
  });

  for (const radio of [webRadio, nativeRadio]) {
    radio.addEventListener("change", () => {
      if (radio.checked) {
        void setOutput();
      }
    });
  }

  speedEl.addEventListener("change", () => {
    const rate = Number(speedEl.value);
    if (rate > 0) {
      // ratechange propagates to the translated audio inside the library.
      video.playbackRate = rate;
    }
  });

  fullscreenBtn.addEventListener("click", () => void toggleFullscreen());
  document.addEventListener("fullscreenchange", renderPlayback);
  copyBtn.addEventListener("click", () => void copyUsage.copy());
  copyInstallBtn.addEventListener("click", () => void copyInstall.copy());

  for (const radio of managerRadios) {
    radio.addEventListener("change", () => {
      if (!radio.checked) {
        return;
      }

      // The visible command is about to change, so stale feedback goes away.
      copyInstall.reset();
      renderInstall();
    });
  }
}

async function main() {
  // The demo's default mix is written once; after this the element is in charge.
  video.volume = DEFAULT_VIDEO_VOLUME / 100;
  video.muted = false;

  // Without Web Audio the page starts on native output, where boost is unavailable.
  if (!chaimu.audioContext) {
    nativeRadio.checked = true;
    webRadio.checked = false;
  }

  wireEvents();
  renderPlayback();
  renderAudio();
  renderVideoVolume();
  renderRate();
  renderInstall();

  try {
    await chaimu.init();
  } catch {
    // Keep the poster and the settings usable, but say what is missing.
    report("The audio track couldn't be prepared, so the video plays without it.");
  }

  watchAudioErrors();
}

void main();
