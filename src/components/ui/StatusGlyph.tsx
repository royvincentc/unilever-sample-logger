import type { ReactNode } from 'react';
import { useWorkspaceMotion } from '../../motion';

export type StatusGlyphState = 'busy' | 'download' | 'done';

// 24-unit grid, same stroke style as MotionGlyph. Resting pose is the static frame.
const SHAPES: Record<StatusGlyphState, ReactNode> = {
  busy: <>
    <circle className="sg-track" cx="12" cy="12" r="8.5" />
    <path className="sg-arc" d="M12 3.5a8.5 8.5 0 0 1 8.5 8.5" />
  </>,
  download: <>
    <path d="M4.5 15.5v3a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5v-3" />
    <path className="sg-arrow" d="M12 4v10M8 10.5l4 4 4-4" />
  </>,
  done: <>
    <circle cx="12" cy="12" r="9" />
    <path className="sg-check" pathLength="1" d="M8 12.3l2.7 2.7 5.3-5.6" />
  </>,
};

/** Decorative status icon for work in progress. Size and colour come from className, like a lucide icon. */
export function StatusGlyph({ state, className = 'w-4 h-4' }: { state: StatusGlyphState; className?: string }) {
  const { animate, visible } = useWorkspaceMotion();
  return <svg className={`status-glyph${animate && visible ? ' is-live' : ''} ${className}`} data-state={state} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    {SHAPES[state]}
  </svg>;
}
