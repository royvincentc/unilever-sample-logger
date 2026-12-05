import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, Check, Minus } from 'lucide-react';

interface CollapsibleGroupProps {
  id: string;
  label: string;
  samples: string[];
  selectedSamples: string[];
  onToggleSample: (sample: string) => void;
  onToggleAll: (samples: string[], selected: boolean) => void;
}

export default function CollapsibleGroup({
  id,
  label,
  samples,
  selectedSamples,
  onToggleSample,
  onToggleAll,
}: CollapsibleGroupProps) {
  const [expanded, setExpanded] = useState(false);

  const selectedCount = samples.filter((s) => selectedSamples.includes(s)).length;
  const allSelected = selectedCount === samples.length;
  const someSelected = selectedCount > 0 && !allSelected;

  const handleHeaderToggle = () => {
    if (allSelected) {
      onToggleAll(samples, false);
    } else {
      onToggleAll(samples, true);
    }
  };

  return (
    <motion.div
      layout
      className="ul-group"
    >
      {/* Header */}
      <div className="ul-group__head flex items-center gap-3 px-4 py-3">
        {/* Checkbox */}
        <button
          type="button"
          onClick={handleHeaderToggle}
          aria-label={`${allSelected ? 'Deselect' : 'Select'} all ${label} samples`} aria-pressed={allSelected}
          className={`ul-check w-5 h-5 cursor-pointer ${allSelected ? 'ul-check--on' : someSelected ? 'ul-check--mixed' : ''}`}
        >
          {allSelected && <Check className="w-3 h-3" />}
          {someSelected && <Minus className="w-3 h-3" />}
        </button>

        {/* Label + count */}
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          aria-expanded={expanded} aria-controls={`samples-${id}`}
          className="flex-1 flex items-center justify-between cursor-pointer"
        >
          <span className="text-sm font-semibold text-[var(--text-primary)]">
            {label}
            {selectedCount > 0 && (
              <span className="ul-group__count ml-2 text-xs">
                {selectedCount}/{samples.length}
              </span>
            )}
          </span>
          <motion.span
            animate={{ rotate: expanded ? 180 : 0 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          >
            <ChevronDown className="w-4 h-4 text-[var(--text-3)]" />
          </motion.span>
        </button>
      </div>

      {/* Samples list */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            id={`samples-${id}`}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeInOut' }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-3 space-y-0.5">
              {samples.map((sample) => {
                const isSelected = selectedSamples.includes(sample);
                return (
                  <button
                    key={`${id}-${sample}`}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onToggleSample(sample)}
                    className={`ul-option text-sm ${isSelected ? 'ul-option--selected font-medium' : ''}`}
                  >
                    <span className={`ul-check w-4 h-4 ${isSelected ? 'ul-check--on' : ''}`}>
                      {isSelected && <Check className="w-2.5 h-2.5" />}
                    </span>
                    <span>
                      {sample}
                    </span>
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
