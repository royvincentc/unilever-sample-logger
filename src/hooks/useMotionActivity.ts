import { useEffect, useRef, useState } from 'react';
import { useWorkspaceMotion } from '../motion';

/** Scientific loops run only while visible, in view, and motion is permitted (system setting and the app's Interface motion toggle). */
export function useMotionActivity(enabled = true) {
  const ref = useRef<HTMLDivElement>(null);
  const { animate, visible } = useWorkspaceMotion();
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting));
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return { ref, active: enabled && animate && visible && inView };
}
