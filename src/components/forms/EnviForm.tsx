import { localDateString } from '../../utils/date';
import { useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import { panelTransition } from '../../design/motion';
import { Send, ArrowLeft } from 'lucide-react';
import { DatePicker, TimePicker } from '../ui/TextInput';
import Dropdown from '../ui/Dropdown';
import ComboBox from '../ui/ComboBox';
import MultiSelectGroup from '../ui/MultiSelectGroup';
import CollapsibleGroup from '../ui/CollapsibleGroup';
import Button from '../ui/Button';
import { getEnviCatalogGroups, type EnviCatalogCategory } from '../../data/sampleCatalog';
import { usePersonnel } from '../../hooks/usePersonnel';
import { STATUS_OPTIONS } from '../../data/constants';
import type { EnviFormData } from '../../types';

interface EnviFormProps {
  catalog: EnviCatalogCategory[];
  onSubmit: (data: EnviFormData) => Promise<void>;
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

export default function EnviForm({ catalog, onSubmit, onBack }: EnviFormProps) {
  const { lists } = usePersonnel();
  const [loading, setLoading] = useState(false);
  const [customOtherInput, setCustomOtherInput] = useState('');
  const [customOtherSamples, setCustomOtherSamples] = useState<string[]>([]);
  const [form, setForm] = useState<EnviFormData>({
    dateSampled: localDateString(),
    timeSampled: '',
    categories: [],
    selectedSamples: [],
    swabbedBy: '',
    dateAnalyzed: '',
    analyzedBy: '',
    status: '',
    remarks: '',
  });

  const equipmentGroups = getEnviCatalogGroups(catalog, form.categories);
  const allowsCustomPoints = catalog.some(category => category.custom && form.categories.includes(category.label));

  const handleAddCustomOther = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (customOtherInput.trim()) {
        const val = customOtherInput.trim();
        if (!customOtherSamples.includes(val)) {
          setCustomOtherSamples((prev) => [...prev, val]);
          if (!form.selectedSamples.includes(val)) {
            setForm((prev) => ({
              ...prev,
              selectedSamples: [...prev.selectedSamples, val],
            }));
          }
        }
        setCustomOtherInput('');
      }
    }
  };

  const handleToggleSample = useCallback((sample: string) => {
    setForm((prev) => ({
      ...prev,
      selectedSamples: prev.selectedSamples.includes(sample)
        ? prev.selectedSamples.filter((s) => s !== sample)
        : [...prev.selectedSamples, sample],
    }));
  }, []);

  const handleToggleAll = useCallback((samples: string[], selected: boolean) => {
    setForm((prev) => {
      const current = new Set(prev.selectedSamples);
      if (selected) {
        samples.forEach((s) => current.add(s));
      } else {
        samples.forEach((s) => current.delete(s));
      }
      return { ...prev, selectedSamples: Array.from(current) };
    });
  }, []);

  const allAvailableSamples = [...new Set([
    ...equipmentGroups.flatMap((g) => g.samples),
    ...(allowsCustomPoints ? customOtherSamples : []),
  ])];
  const allSamplesSelected = allAvailableSamples.length > 0 && 
    allAvailableSamples.every(s => form.selectedSamples.includes(s));

  const handleGlobalToggleAll = useCallback(() => {
    if (allSamplesSelected) {
      setForm(prev => ({ ...prev, selectedSamples: [] }));
    } else {
      setForm(prev => ({ ...prev, selectedSamples: [...allAvailableSamples] }));
    }
  }, [allSamplesSelected, allAvailableSamples]);

  const handleCategoriesChange = (cats: string[]) => {
    setForm((prev) => ({
      ...prev,
      categories: catalog.filter(category => cats.includes(category.label)).map(category => category.label),
      selectedSamples: [], // Reset selected samples when categories change to prevent invalid state
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.selectedSamples.length === 0) return;
    setLoading(true);
    try {
      await onSubmit({ ...form, selectedSamples: allAvailableSamples.filter(sample => form.selectedSamples.includes(sample)) });
    } finally {
      setLoading(false);
    }
  };

  const isValid = form.dateSampled && form.timeSampled && form.categories.length > 0 && form.selectedSamples.length > 0 && form.swabbedBy;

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
            <span className="lab-sample-marker envi" aria-hidden="true">E</span>
            <div>
              <h3 className="ul-form-title">ENVI Sample</h3>
              <p className="text-sm text-[var(--text-secondary)]">Environmental swab logging</p>
            </div>
          </div>
        </motion.div>

        {/* Date & Time */}
        <motion.div variants={fadeUp} className="ul-form-section space-y-4">
          <h4 className="ul-form-label">Collection Info</h4>
          <div className="ul-form-grid">
            <DatePicker label="Date Sampled" value={form.dateSampled} onChange={(v) => setForm({ ...form, dateSampled: v })} required />
            <TimePicker label="Time Sampled" value={form.timeSampled} onChange={(v) => setForm({ ...form, timeSampled: v })} required />
          </div>
        </motion.div>

        {/* Category */}
        <motion.div variants={fadeUp} className="ul-form-section space-y-4">
          <h4 className="ul-form-label">Categories</h4>
          <MultiSelectGroup
            label="Select categories"
            values={form.categories}
            options={catalog.map(category => category.label)}
            onChange={handleCategoriesChange}
            required
          />
        </motion.div>

        {/* Equipment & Samples */}
        {(equipmentGroups.length > 0 || allowsCustomPoints) && (
          <motion.div variants={fadeUp} className="ul-form-section space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="ul-form-label">
                Samples
              </h4>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleGlobalToggleAll}
                  className="ul-form-link text-xs font-semibold cursor-pointer"
                >
                  {allSamplesSelected ? 'Deselect All' : 'Select All'}
                </button>
                <span className="text-xs text-[var(--text-secondary)] font-medium bg-[var(--bg-input)] px-2 py-1 rounded-md border border-[var(--border-color)]">
                  {form.selectedSamples.length} selected
                </span>
              </div>
            </div>
            <div className="space-y-2">
              {equipmentGroups.map((group) => (
                <CollapsibleGroup
                  key={group.id}
                  id={group.id}
                  label={group.label}
                  samples={group.samples}
                  selectedSamples={form.selectedSamples}
                  onToggleSample={handleToggleSample}
                  onToggleAll={handleToggleAll}
                />
              ))}

              {allowsCustomPoints && (
                <div className="space-y-3 pt-2">
                  <h5 className="text-sm font-medium text-[var(--text-primary)]">Custom Swab Points</h5>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={customOtherInput}
                      onChange={(e) => setCustomOtherInput(e.target.value)}
                      onKeyDown={handleAddCustomOther}
                      placeholder="Type a custom swab point and press Enter"
                      className="ul-field flex-1 px-4 py-3"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddCustomOther({ key: 'Enter', preventDefault: () => {} } as React.KeyboardEvent<HTMLInputElement>)}
                      disabled={!customOtherInput.trim()}
                      className="ul-btn ul-btn--secondary"
                    >
                      Add
                    </button>
                  </div>
                  {customOtherSamples.length > 0 && (
                    <CollapsibleGroup
                      id="custom-other"
                      label="Custom Swab Points"
                      samples={customOtherSamples}
                      selectedSamples={form.selectedSamples}
                      onToggleSample={handleToggleSample}
                      onToggleAll={handleToggleAll}
                    />
                  )}
                </div>
              )}
            </div>
          </motion.div>
        )}

        {/* Personnel & Status */}
        <motion.div variants={fadeUp} className="ul-form-section space-y-4">
          <h4 className="ul-form-label">Details</h4>
          <div className="ul-form-grid">
            <ComboBox label="Swabbed By" value={form.swabbedBy} options={lists.envi} onChange={(v) => setForm({ ...form, swabbedBy: v })} required />
            <DatePicker label="Date Analyzed" value={form.dateAnalyzed} onChange={(v) => setForm({ ...form, dateAnalyzed: v })} />
            <ComboBox label="Analyzed By" value={form.analyzedBy} options={lists.enviAnalyst} onChange={(v) => setForm({ ...form, analyzedBy: v })} />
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
            Submit {form.selectedSamples.length > 0 ? `(${form.selectedSamples.length} samples)` : ''}
          </Button>
        </motion.div>
      </motion.div>
    </form>
  );
}
