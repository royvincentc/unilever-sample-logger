import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, Check } from 'lucide-react';

interface MultiSelectOption {
  value: string;
  label: string;
}

interface MultiSelectProps {
  values: string[];
  onChange: (values: string[]) => void;
  options: MultiSelectOption[];
  placeholder?: string;
  className?: string;
}

export default function MultiSelect({ values, onChange, options, placeholder = "Select...", className = "" }: MultiSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const getLabel = () => {
    if (values.length === 0) return placeholder;
    if (values.includes('All')) return 'All Analysts';
    if (values.length === 1) return options.find(o => o.value === values[0])?.label || placeholder;
    return `${values.length} Selected`;
  };

  const handleToggle = (val: string) => {
    if (val === 'All') {
       onChange(['All']);
       return;
    }

    let newValues = [...values].filter(v => v !== 'All'); // if they click a specific one, remove 'All'
    if (newValues.includes(val)) {
      newValues = newValues.filter(v => v !== val);
    } else {
      newValues.push(val);
    }
    
    if (newValues.length === 0) {
       newValues = ['All']; // default fallback
    }
    onChange(newValues);
  };

  return (
    <div className={`relative ${className}`} ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="ul-field flex items-center justify-between w-full text-sm group"
        aria-expanded={isOpen}
      >
        <span className="truncate mr-4 font-semibold">
          {getLabel()}
        </span>
        <ChevronDown className={`w-4 h-4 shrink-0 text-[var(--text-3)] transition-transform duration-[240ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -5, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -5, scale: 0.95 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
            className="ul-popover absolute z-50 w-full min-w-max mt-1.5 max-h-60 overflow-y-auto hide-scrollbar"
            style={{ transformOrigin: "top" }}
          >
            <div className="p-1.5 flex flex-col gap-0.5">
              {options.map((option) => {
                const isSelected = values.includes(option.value) || (option.value === 'All' && values.length === 0);
                return (
                  <button
                    key={option.value}
                    onClick={() => handleToggle(option.value)}
                    aria-pressed={isSelected}
                    className={`ul-option justify-between text-sm ${isSelected ? 'ul-option--selected font-semibold' : 'font-medium'}`}
                  >
                    <span className="truncate pr-4">{option.label}</span>
                    <span className={`ul-check w-4 h-4 ${isSelected ? 'ul-check--on' : ''}`}>
                      {isSelected && <Check className="w-3 h-3" />}
                    </span>
                  </button>
                )
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
