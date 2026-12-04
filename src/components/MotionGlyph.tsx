import type { CSSProperties, ReactNode } from 'react';
import { useWorkspaceMotion } from '../motion';

export type GlyphName = 'home' | 'new' | 'queue' | 'history' | 'incubation' | 'calendar' | 'live' | 'logbook' | 'reports' | 'boards' | 'whiteboard' | 'settings';

/** Animation delay for one part of a glyph; the CSS in glyph.css turns it into animation-delay. */
const delay = (seconds: string) => ({ '--d': seconds } as CSSProperties);

// 24-unit grid, stroke 1.6. Each glyph's resting pose is its static frame; `mg-*` classes animate only inside `.is-live`.
const GLYPHS: Record<GlyphName, ReactNode> = {
  home: <>
    <circle cx="12" cy="12" r="9" />
    <circle className="mg-dot" style={delay('0s')} cx="7.6" cy="9.4" r="1.8" />
    <circle className="mg-dot" style={delay('0.25s')} cx="12.4" cy="7.4" r="0.9" />
    <circle className="mg-dot" style={delay('0.5s')} cx="15" cy="13.6" r="2.2" />
    <circle className="mg-dot mg-ice" style={delay('0.75s')} cx="9.4" cy="15.8" r="1.1" />
  </>,
  new: <>
    <path d="M8.5 3.5h7M9 3.5v8.5l3 3 3-3V3.5" />
    <path className="mg-drop mg-ice" d="M12 17.8c0 0 2.2 2.6 2.2 4a2.2 2.2 0 0 1-4.4 0c0-1.4 2.2-4 2.2-4z" />
  </>,
  queue: <g className="mg-orbit">
    <path d="M5.5 8.25A7.5 7.5 0 0 1 18.5 8.25" />
    <path d="M16.2 6.6l2.3 1.65.4-3.05" />
    <path className="mg-ice" d="M18.5 15.75A7.5 7.5 0 0 1 5.5 15.75" />
    <path className="mg-ice" d="M7.8 17.4l-2.3-1.65-.4 3.05" />
  </g>,
  history: <>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 12l3.5 2.2" />
    <g className="mg-sweep"><path className="mg-ice" d="M12 12V5.5" /></g>
  </>,
  incubation: <>
    <circle className="mg-ring mg-ice" cx="12" cy="12" r="10" />
    <circle cx="12" cy="12" r="5.5" />
    <circle className="mg-dot" cx="10.4" cy="11" r=".9" />
    <circle className="mg-dot" cx="13.6" cy="13.1" r=".9" />
  </>,
  calendar: <>
    <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
    <path d="M3.5 10h17M8 3.5v3M16 3.5v3" />
    <rect className="mg-cell mg-ice-fill" x="12.5" y="13.5" width="3" height="3" rx=".6" />
  </>,
  live: <>
    <rect x="3.5" y="3.5" width="17" height="17" rx="2.5" />
    <path d="M3.5 8.5h17M3.5 13h17M3.5 17.5h17M10 3.5v17" />
    <rect className="mg-scan mg-band" x="4.5" y="9.25" width="5.5" height="3" rx="1" />
  </>,
  logbook: <>
    <path d="M3.5 6.5c2.8-1.4 5.8-1.4 8.5.6v13.4c-2.7-2-5.7-2-8.5-.6z" />
    <path d="M20.5 6.5c-2.8-1.4-5.8-1.4-8.5.6v13.4c2.7-2 5.7-2 8.5-.6z" />
    <path className="mg-page mg-ice" d="M12 7.1c2.7-2 5.7-2 8.5-.6v13.4c-2.8-1.4-5.8-1.4-8.5.6z" />
  </>,
  reports: <>
    <path d="M6.5 3.5H14l4.5 4.5v11.5a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 5 19.5v-14a2 2 0 0 1 1.5-2z" />
    <path d="M14 3.5V8h4.5" />
    <path className="mg-line" pathLength="1" style={delay('0s')} d="M8.5 12.5h7" />
    <path className="mg-line" pathLength="1" style={delay('0.4s')} d="M8.5 15.8h7" />
    <path className="mg-line mg-ice" pathLength="1" style={delay('0.8s')} d="M8.5 19h4" />
  </>,
  boards: <>
    <rect className="mg-card-a" x="3.5" y="6" width="8" height="12" rx="1.6" />
    <rect className="mg-card-b mg-ice" x="12.5" y="6" width="8" height="12" rx="1.6" />
  </>,
  whiteboard: <>
    <rect x="3" y="4" width="18" height="13" rx="2" />
    <path d="M12 17v3.5M8.5 20.5h7" />
    <path className="mg-stroke mg-ice" pathLength="1" d="M6.5 11.5c2-3.2 3.6-3.2 5 0s3 3.2 5.5-.4" />
  </>,
  settings: <>
    <g className="mg-gear">
      <path d="M18.15 9.59L20.88 10.52L20.88 13.48L18.15 14.41L18.05 14.64L19.32 17.23L17.23 19.32L14.64 18.05L14.41 18.15L13.48 20.88L10.52 20.88L9.59 18.15L9.36 18.05L6.77 19.32L4.68 17.23L5.95 14.64L5.85 14.41L3.12 13.48L3.12 10.52L5.85 9.59L5.95 9.36L4.68 6.77L6.77 4.68L9.36 5.95L9.59 5.85L10.52 3.12L13.48 3.12L14.41 5.85L14.64 5.95L17.23 4.68L19.32 6.77L18.05 9.36Z" />
      <path className="mg-ice" d="M12 9.6V7.2" />
    </g>
    <circle cx="12" cy="12" r="2.4" />
  </>,
};

/** Route glyph for the top bar: decorative 24px line art. Loops only while motion is on and the tab is visible. */
export function MotionGlyph({ name }: { name: GlyphName }) {
  const { animate, visible } = useWorkspaceMotion();
  return <svg className={`motion-glyph${animate && visible ? ' is-live' : ''}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    {GLYPHS[name]}
  </svg>;
}
