import type { SampleStatus } from '../../types';

// Tone per status. The text label and dot carry the meaning; the tone only reinforces it.
const statusTone: Record<string, string> = {
  'ONGOING': 'accent',
  'ON GOING': 'accent',
  'PENDING RELEASE': 'warning',
  'RELEASED': 'success',
  'COMPLETED': 'success',
  '': 'neutral',
};

export default function StatusBadge({ status }: { status: SampleStatus | string }) {
  const tone = statusTone[status] ?? 'neutral';
  return (
    <span className={`ul-badge ul-badge--${tone}`}>
      <span className="ul-badge__dot" aria-hidden="true" />
      {status}
    </span>
  );
}
