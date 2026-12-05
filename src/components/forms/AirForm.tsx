import { localDateString } from '../../utils/date';
import { useState } from 'react';
import { motion } from 'framer-motion';
import { panelTransition } from '../../design/motion';
import { ArrowLeft, Save } from 'lucide-react';
import type { AirFormData } from '../../types';
import type { SampleCatalog } from '../../data/sampleCatalog';
import DatePicker from '../ui/DatePicker';
import TimePicker from '../ui/TimePicker';
import Dropdown from '../ui/Dropdown';
import ComboBox from '../ui/ComboBox';
import MultiSelectGroup from '../ui/MultiSelectGroup';
import Button from '../ui/Button';
import { usePersonnel } from '../../hooks/usePersonnel';
import { STATUS_OPTIONS } from '../../data/constants';

interface AirFormProps {
  catalog: Pick<SampleCatalog, 'airMethods' | 'airPoints'>;
  onSubmit: (data: AirFormData) => Promise<void>;
  onBack: () => void;
}

const fadeUp = {
  hidden: { opacity: 0, y: 15 },
  show: { opacity: 1, y: 0, transition: panelTransition }
};

export default function AirForm({ catalog, onSubmit, onBack }: AirFormProps) {
  const { lists } = usePersonnel();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [form, setForm] = useState<AirFormData>({
    method: '',
    samplingPoints: [],
    dateSampled: localDateString(),
    timeSampled: '',
    performedBy: '',
    status: 'ON GOING',
    remarks: ''
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.samplingPoints.length === 0) return;
    setIsSubmitting(true);
    try {
      await onSubmit({ ...form, samplingPoints: catalog.airPoints.filter(point => form.samplingPoints.includes(point)) });
    } finally {
      setIsSubmitting(false);
    }
  };


const stagger = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.05 } },
};

  return (
    <form onSubmit={handleSubmit}>
      <motion.div
        variants={stagger}
        initial="hidden"
        animate="show"
        className="space-y-6"
      >
        <motion.div variants={fadeUp} className="flex items-center justify-between mb-6">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>Back to types</span>
          </button>
        </motion.div>

        <motion.div variants={fadeUp} className="ul-form-section ul-form-section--air space-y-4">
          <h4 className="ul-form-label">Method & Location</h4>
          <div className="grid grid-cols-1 gap-4">
            <Dropdown
              label="Method"
              value={form.method}
              options={catalog.airMethods}
              onChange={(v: string) => setForm({ ...form, method: v })}
              placeholder="Select method..."
              required
            />
          </div>
          <div className="mt-4">
            <MultiSelectGroup
              label="Sampling Points"
              options={catalog.airPoints}
              values={form.samplingPoints}
              onChange={(vals: string[]) => setForm(prev => ({ ...prev, samplingPoints: vals }))}
              required
            />
          </div>
        </motion.div>

        <motion.div variants={fadeUp} className="ul-form-section space-y-4">
          <h4 className="ul-form-label">Time & Place</h4>
          <div className="ul-form-grid">
            <DatePicker label="Date Performed" value={form.dateSampled} onChange={(v: string) => setForm({ ...form, dateSampled: v })} required />
            <TimePicker label="Time" value={form.timeSampled} onChange={(v: string) => setForm({ ...form, timeSampled: v })} required />
          </div>
        </motion.div>

        <motion.div variants={fadeUp} className="ul-form-section space-y-4">
          <h4 className="ul-form-label">Details</h4>
          <div className="ul-form-grid">
            <ComboBox
              label="Performed By"
              value={form.performedBy}
              options={lists.air}
              onChange={(v: string) => setForm({ ...form, performedBy: v })}
              required
            />
            <Dropdown
              label="Status"
              value={form.status}
              options={STATUS_OPTIONS}
              onChange={(v: string) => setForm({ ...form, status: v as any })}
            />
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

        <motion.div variants={fadeUp} className="pt-4">
          <Button
            type="submit"
            size="lg"
            className="w-full"
            loading={isSubmitting}
            icon={<Save className="w-5 h-5" />}
          >
            Submit Air Sample
          </Button>
        </motion.div>
      </motion.div>
    </form>
  );
}
