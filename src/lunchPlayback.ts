export const FRAME_WIDTH = 450;
export const FRAME_HEIGHT = 800;

const CLIP_LENGTH = 48;
const RICE_END = CLIP_LENGTH - 1;
const PANEER_START = CLIP_LENGTH;
export const FINAL_LUNCH_FRAME = CLIP_LENGTH * 2 - 1;
const FADE_START = 0.46;
const FADE_END = 0.53;
const CACHE_LIMIT = 24;
const LOAD_LIMIT = 5;

export function lunchFrameUrl(index: number) {
  const clip = index < CLIP_LENGTH ? 'rice' : 'paneer';
  const number = String(index % CLIP_LENGTH + 1).padStart(2, '0');
  return `${import.meta.env.BASE_URL}media/lunch/${clip}/${number}.webp`;
}

type Selection = { frame: number; fade: number };

function selectFrame(progress: number): Selection {
  if (progress <= FADE_START) {
    return { frame: Math.round(progress / FADE_START * RICE_END), fade: 0 };
  }
  if (progress < FADE_END) {
    const fraction = (progress - FADE_START) / (FADE_END - FADE_START);
    return { frame: RICE_END, fade: fraction * fraction * (3 - 2 * fraction) };
  }
  const paneerProgress = (progress - FADE_END) / (1 - FADE_END);
  return { frame: PANEER_START + Math.round(paneerProgress * (CLIP_LENGTH - 1)), fade: 0 };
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
  let lastDraw: Selection = { frame: 0, fade: 0 };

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

  function draw(selection: Selection) {
    const { frame, fade } = selection;
    if (frame === lastDraw.frame && fade === lastDraw.fade) return;
    if (frame === 0) {
      drawing.clearRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT);
    } else {
      const image = cachedFrame(frame);
      const overlay = fade > 0 ? cachedFrame(PANEER_START) : undefined;
      if (!image || (fade > 0 && !overlay)) return;

      drawing.drawImage(image, 0, 0, FRAME_WIDTH, FRAME_HEIGHT);
      if (overlay) {
        drawing.globalAlpha = fade;
        drawing.drawImage(overlay, 0, 0, FRAME_WIDTH, FRAME_HEIGHT);
        drawing.globalAlpha = 1;
      }
    }
    lastDraw = selection;
  }

  function update() {
    request = 0;
    if (motion.matches) return;
    const bounds = story.getBoundingClientRect();
    const distance = bounds.height - stage.offsetHeight;
    const progress = Math.min(1, Math.max(0, -bounds.top / Math.max(1, distance)));
    if (progress !== lastProgress) direction = progress > lastProgress ? 1 : -1;
    lastProgress = progress;

    const selection = selectFrame(progress);
    draw(selection);
    const { frame, fade } = selection;
    const upcoming = [frame, frame + direction, frame + 2 * direction];
    if (fade > 0 || progress < FADE_END) upcoming.push(PANEER_START, RICE_END);
    if (progress > FADE_START - 0.12 && progress < FADE_END) {
      upcoming.push(PANEER_START + 1, PANEER_START + 2, PANEER_START + 3);
    }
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
