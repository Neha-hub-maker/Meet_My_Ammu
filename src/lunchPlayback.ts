export const FRAME_WIDTH = 450;
export const FRAME_HEIGHT = 800;

const CLIP_LENGTH = 48;
const RICE_END = CLIP_LENGTH - 1;
const PANEER_START = CLIP_LENGTH;
export const FINAL_LUNCH_FRAME = CLIP_LENGTH * 2 - 1;
const RICE_SETTLE = 0.42;
const DIP_START = 0.442;
const DISH_CHANGE = 0.474;
const DIP_END = 0.506;
const PANEER_SETTLE = 0.86;
const CACHE_LIMIT = 24;
const LOAD_LIMIT = 5;

export function lunchFrameUrl(index: number) {
  const clip = index < CLIP_LENGTH ? 'rice' : 'paneer';
  const number = String(index % CLIP_LENGTH + 1).padStart(2, '0');
  return `${import.meta.env.BASE_URL}media/lunch/${clip}/${number}.webp`;
}

function within(progress: number, start: number, end: number) {
  return Math.min(1, Math.max(0, (progress - start) / (end - start)));
}

function ease(progress: number, start: number, end: number) {
  const amount = within(progress, start, end);
  return amount * amount * (3 - 2 * amount);
}

function selectFrame(progress: number) {
  return progress < DISH_CHANGE
    ? Math.round(within(progress, 0, RICE_SETTLE) * RICE_END)
    : PANEER_START + Math.round(within(progress, DIP_END, PANEER_SETTLE) * RICE_END);
}

function composeScene(stage: HTMLElement, progress: number) {
  const push = ease(progress, 0, RICE_SETTLE);
  const pull = ease(progress, DIP_END, PANEER_SETTLE);
  const dip = ease(progress, DIP_START, DISH_CHANGE) * (1 - ease(progress, DISH_CHANGE, DIP_END));
  const handoff = ease(progress, 0.91, 1);

  stage.style.setProperty('--scene-progress', String(progress));
  stage.style.setProperty('--scene-pan', String(0.62 - 0.52 * push - 0.73 * pull));
  stage.style.setProperty('--scene-scale', String(1 + 0.09 * (push - pull)));
  stage.style.setProperty('--scene-dip', String(dip));
  stage.style.setProperty('--opening-copy', String(1 - ease(progress, 0.05, 0.24)));
  stage.style.setProperty('--pullback-copy', String(ease(progress, 0.62, 0.76) * (1 - handoff)));
  stage.style.setProperty('--menu-handoff', String(handoff));
}

export function playLunchOnScroll(story: HTMLElement, stage: HTMLElement, canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d');
  if (!context) return;
  const drawing = context;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const ready = new Map<number, HTMLImageElement>();
  const loading = new Set<number>();
  const failed = new Set<number>();
  let request = 0;
  let disposed = false;
  let lastProgress = 0;
  let direction = 1;
  let lastFrame = 0;
  let lastComposition = -1;

  function schedule() {
    if (!request && !disposed && !motion.matches) request = window.requestAnimationFrame(update);
  }

  function loadFrames(indices: number[]) {
    for (const index of indices) {
      if (loading.size >= LOAD_LIMIT) break;
      if (index <= 0 || index > FINAL_LUNCH_FRAME || ready.has(index) || loading.has(index) || failed.has(index)) continue;

      const image = new Image();
      image.src = lunchFrameUrl(index);
      loading.add(index);
      void image.decode().then(() => {
        if (disposed) return;
        ready.set(index, image);
        if (ready.size > CACHE_LIMIT) {
          const oldest = ready.keys().next().value;
          if (oldest !== undefined) ready.delete(oldest);
        }
      }, () => {
        failed.add(index);
      }).finally(() => {
        loading.delete(index);
        schedule();
      });
    }
  }

  function cachedFrame(index: number) {
    const image = ready.get(index);
    if (image) {
      ready.delete(index);
      ready.set(index, image);
    }
    return image;
  }

  function draw(frame: number) {
    if (frame === lastFrame) return true;
    if (frame === 0) {
      drawing.clearRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT);
    } else {
      const image = cachedFrame(frame);
      if (!image) return false;

      drawing.drawImage(image, 0, 0, FRAME_WIDTH, FRAME_HEIGHT);
    }
    lastFrame = frame;
    return true;
  }

  function update() {
    request = 0;
    if (motion.matches) return;
    const bounds = story.getBoundingClientRect();
    const distance = bounds.height - stage.offsetHeight;
    const progress = Math.min(1, Math.max(0, -bounds.top / Math.max(1, distance)));
    if (progress !== lastProgress) direction = progress > lastProgress ? 1 : -1;
    lastProgress = progress;

    const frame = selectFrame(progress);
    if (draw(frame) && progress !== lastComposition) {
      composeScene(stage, progress);
      lastComposition = progress;
    }
    const upcoming = [frame, frame + direction, frame + 2 * direction];
    if (progress < DIP_END + 0.12) upcoming.push(PANEER_START, RICE_END);
    if (progress > DIP_START - 0.12 && progress < DIP_END) upcoming.push(PANEER_START + 1, PANEER_START + 2);
    for (const offset of [3, 4, 5, 6, -1, -2, -3]) upcoming.push(frame + offset * direction);
    loadFrames(upcoming);
  }

  const resize = new ResizeObserver(schedule);
  resize.observe(stage);
  window.addEventListener('scroll', schedule, { passive: true });
  motion.addEventListener('change', schedule);
  schedule();

  return () => {
    disposed = true;
    window.cancelAnimationFrame(request);
    window.removeEventListener('scroll', schedule);
    motion.removeEventListener('change', schedule);
    resize.disconnect();
  };
}
