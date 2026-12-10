import ScienceGraphic from '../components/ui/ScienceGraphic';
import PageIntro from '../components/ui/PageIntro';
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { RotateCcw, Trash2, RefreshCw, AlertCircle, Clock, Inbox } from 'lucide-react';
import Header from '../components/Layout/Header';
import Button from '../components/ui/Button';
import { StatusGlyph } from '../components/ui/StatusGlyph';
import { useToast } from '../components/ui/Toast';
import { getQueueItems, removeFromQueue, updateQueueItem, addToHistory } from '../utils/db';
import { sendToWebhook } from '../utils/api';
import type { QueueItem } from '../types';
import { historyFromQueuedSample } from '../utils/queueHistory';


interface Props {
  onQueueUpdate: () => void;
}

// tone feeds data-tone (row and icon colour) and the ul-badge modifier; it is never the only cue, the label text stays.
const cfg: Record<string, { icon: any; tone: string; label: string }> = {
  queued:  { icon: Clock, tone: 'warning', label: 'Queued' },
  sending: { icon: null, tone: 'accent', label: 'Sending' },
  success: { icon: null, tone: 'success', label: 'Sent' },
  failed:  { icon: AlertCircle, tone: 'critical', label: 'Failed' },
};

export default function SubmissionQueue({ onQueueUpdate }: Props) {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [retrying, setRetrying] = useState<string | null>(null);
  const [retryingAll, setRetryingAll] = useState(false);
  const { showToast } = useToast();

  const refresh = async () => { const all = await getQueueItems(); setItems(all); onQueueUpdate(); };
  useEffect(() => { refresh(); }, []);

  const handleRetry = async (item: QueueItem) => {
    setRetrying(item.id);
    await updateQueueItem({ ...item, status: 'sending', lastAttempt: new Date().toISOString() });
    await refresh();
    const ep = item.sampleType === 'ENVI' ? 'envi' as const : item.sampleType === 'WATER' ? 'water' as const : item.sampleType === 'AIR' ? 'air' as const : 'rawmats' as const;
    const r = await sendToWebhook(ep, item.formData as unknown as Record<string, unknown>);
    if (r.success) {
      const historyEntry = historyFromQueuedSample(item, r.controlNumber);
      // Persist server acceptance before writing history so a cloud failure
      // cannot turn an accepted submission into a duplicate retry.
      await updateQueueItem({ ...item, status: 'success', errorMessage: undefined, controlNumber: historyEntry.controlNumber });
      try {
        await addToHistory(historyEntry);
        await removeFromQueue(item.id);
        showToast('success', 'Sent!', `${item.sampleType} succeeded`);
      } catch {
        showToast('info', 'Sent; history sync pending', 'The confirmed record is retained on this device. Refresh history when the connection is available.');
      }
    } else {
      await updateQueueItem({ ...item, status: 'failed', errorMessage: r.error, lastAttempt: new Date().toISOString() });
      showToast('error', 'Failed', r.error || 'Unknown');
    }
    setRetrying(null);
    await refresh();
  };

  const handleDelete = async (id: string) => {
    await removeFromQueue(id);
    showToast('info', 'Removed');
    await refresh();
  };

  const handleRetryAll = async () => {
    setRetryingAll(true);
    for (const i of items.filter(i => i.status === 'queued' || i.status === 'failed')) await handleRetry(i);
    setRetryingAll(false);
  };

  const pending = items.filter(i => i.status === 'queued' || i.status === 'failed').length;

  return (
    <div>
      <Header title="Queue" />
      <div className="ul-page-queue lab-page-content px-4 lg:px-8 max-w-3xl mx-auto space-y-4 py-4">
        <PageIntro title="Your offline queue" description="Review saved submissions, retry failed records, and track what is waiting to sync." kind="offline" />
        {pending > 0 && (
          <Button variant="primary" size="sm" loading={retryingAll} icon={<RefreshCw className="w-4 h-4" />} onClick={handleRetryAll}>
            Retry All ({pending})
          </Button>
        )}
        {items.length === 0 ? (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="ul-queue-empty">
            <ScienceGraphic kind="offline" className="w-40 h-28 mx-auto mb-3" />
            <p className="text-sm text-[var(--text-secondary)]">Queue is empty</p>
          </motion.div>
        ) : (
          <AnimatePresence>
            {items.map(item => {
              const c = cfg[item.status]; const Icon = c.icon;
              return (
                <motion.div key={item.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -100 }} className="ul-queue-row" data-tone={c.tone}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="ul-queue-row__icon">
                        {item.status === 'sending' ? <StatusGlyph state="busy" className="w-5 h-5" /> : item.status === 'success' ? <StatusGlyph state="done" className="w-5 h-5" /> : <Icon className="w-5 h-5" />}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="ul-badge ul-badge--neutral ul-queue-type" data-cat={item.sampleType.toLowerCase()}>{item.sampleType}</span>
                          <span className={`ul-badge ul-badge--${c.tone}`}>{c.label}</span>
                        </div>
                        <p className="text-sm font-semibold text-[var(--text-primary)] mt-2 break-words">{item.sampleName || item.sampleType}</p><p className="text-xs font-mono text-[var(--text-secondary)] mt-1">{item.controlNumber || "Number assigned on submission"}</p><p className="text-xs text-[var(--text-muted)] mt-1">{new Date(item.createdAt).toLocaleString()}</p>
                        {item.errorMessage && <p className="ul-queue-error text-xs mt-1">{item.errorMessage}</p>}
                        {item.status === 'success' && <p className="text-xs text-[var(--text-secondary)] mt-2">Server accepted this record. A confirmed copy is retained here while history sync is unavailable.</p>}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {(item.status === 'queued' || item.status === 'failed') && (
                        <>
                          <motion.button whileTap={{ scale: 0.98 }} aria-label={`Retry ${item.sampleName || item.sampleType}`} onClick={() => handleRetry(item)} disabled={retrying === item.id}
                            className="ul-btn ul-btn--secondary">
                            <RotateCcw className={`w-4 h-4 ${retrying === item.id ? 'animate-spin' : ''}`} />Retry
                          </motion.button>
                          <motion.button whileTap={{ scale: 0.98 }} aria-label={`Delete queued ${item.sampleName || item.sampleType}`} onClick={() => handleDelete(item.id)}
                            className="ul-btn ul-btn--danger">
                            <Trash2 className="w-4 h-4" />Delete
                          </motion.button>
                        </>
                      )}
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        )}
      </div>
    </div>
  );
}
