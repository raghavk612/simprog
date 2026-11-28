// The page's two layout modes, written on <html> as data-mode and data-facing. Every stylesheet keys off them, so
// turning a phone re-lays the page with CSS alone and never re-renders.
export const COMPACT_MAX = { width: 620, height: 480 };

export function layoutMode({ width, height }) {
  const compact = width <= COMPACT_MAX.width || height <= COMPACT_MAX.height;
  return { mode: compact ? 'compact' : 'full', facing: height > width ? 'upright' : 'sideways' };
}

// Sets the modes now and on every resize or turn; returns the function that stops watching.
export function watchLayoutMode(win = window, root = document.documentElement) {
  const apply = () => {
    const { mode, facing } = layoutMode({ width: win.innerWidth, height: win.innerHeight });
    root.dataset.mode = mode;
    root.dataset.facing = facing;
  };
  apply();
  win.addEventListener('resize', apply);
  win.addEventListener('orientationchange', apply);
  return () => {
    win.removeEventListener('resize', apply);
    win.removeEventListener('orientationchange', apply);
  };
}
