import { localDateString } from '../../utils/date';
import { useState } from 'react';
import { motion } from 'framer-motion';
import { panelTransition } from '../../design/motion';
import { Send, ArrowLeft } from 'lucide-react';
import { DatePicker, TimePicker } from '../ui/TextInput';
import Dropdown from '../ui/Dropdown';
import ComboBox from '../ui/ComboBox';
import Button from '../ui/Button';
import { usePersonnel } from '../../hooks/usePersonnel';
import { STATUS_OPTIONS } from '../../data/constants';
import type { WaterFormData } from '../../types';

interface WaterFormProps {
  sources: string[];
  onSubmit: (data: WaterFormData) => Promise<void>;
  onBack: () => void;
}

const stagger = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.05 } },
};
const fadeUp = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: panelTransition },
};

export default function WaterForm({ sources, onSubmit, onBack }: WaterFormProps) {
  const { lists } = usePersonnel();
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState<WaterFormData>({
    dateSampled: localDateString(),
    timeSampled: '',
    waterSource: '',
    sampledBy: '',
    dateAnalyzed: '',
    analyzedBy: '',
    status: '',
    remarks: '',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await onSubmit(form);
    } finally {
      setLoading(false);
    }
  };

  const isValid = form.dateSampled && form.timeSampled && form.waterSource && form.sampledBy;

  return (
    <form onSubmit={handleSubmit}>
      <motion.div variants={stagger} initial="hidden" animate="show" className="space-y-6">
        {/* Back button */}
        <motion.div variants={fadeUp}>
          <button type="button" onClick={onBack} className="flex items-center gap-2 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer">
            <ArrowLeft className="w-4 h-4" /> Back to sample type
          </button>
        </motion.div>

        {/* Header */}
        <motion.div variants={fadeUp}>
          <div className="flex items-center gap-3">
            <span className="lab-sample-marker water" aria-hidden="true">W</span>
            <div>
              <h3 className="ul-form-title">WATER Sample</h3>
              <p className="text-sm text-[var(--text-secondary)]">Process water logging</p>
            </div>
          </div>
        </motion.div>

        {/* Details */}
        <motion.div variants={fadeUp} className="ul-form-section space-y-4">
          <h4 className="ul-form-label">Sample Details</h4>
          <div className="ul-form-grid">
            <DatePicker label="Date Sampled" value={form.dateSampled} onChange={(v) => setForm({ ...form, dateSampled: v })} required />
            <TimePicker label="Time Sampled" value={form.timeSampled} onChange={(v) => setForm({ ...form, timeSampled: v })} required />
            <Dropdown
              label="Water Source"
              value={form.waterSource}
              options={sources}
              onChange={(v) => setForm({ ...form, waterSource: v })}
              required
            />
            <ComboBox label="Sampled By" value={form.sampledBy} options={lists.waterSampler} onChange={(v) => setForm({ ...form, sampledBy: v })} required />
          </div>
        </motion.div>

        {/* Analysis */}
        <motion.div variants={fadeUp} className="ul-form-section space-y-4">
          <h4 className="ul-form-label">Analysis Info</h4>
          <div className="ul-form-grid">
            <DatePicker label="Date Analyzed" value={form.dateAnalyzed} onChange={(v) => setForm({ ...form, dateAnalyzed: v })} />
            <ComboBox label="Analyzed By" value={form.analyzedBy} options={lists.waterAnalyst} onChange={(v) => setForm({ ...form, analyzedBy: v })} />
            <Dropdown label="Status" value={form.status} options={STATUS_OPTIONS} onChange={(v) => setForm({ ...form, status: v as any })} />
          </div>
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-[var(--text-secondary)]">Remarks</label>
            <textarea aria-label="Remarks"
              value={form.remarks || ''}
              onChange={(e) => setForm({ ...form, remarks: e.target.value })}
              placeholder="Optional remarks or notes..."
              rows={3}
              className="ul-field w-full px-4 py-3 resize-none"
            />
          </div>
        </motion.div>

        {/* Submit */}
        <motion.div variants={fadeUp}>
          <Button
            type="submit"
            size="lg"
            loading={loading}
            disabled={!isValid}
            icon={<Send className="w-4 h-4" />}
            className="w-full"
          >
            Submit Sample
          </Button>
        </motion.div>
      </motion.div>
    </form>
  );
}
