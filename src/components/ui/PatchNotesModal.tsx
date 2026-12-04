import React, { useState, useEffect, useRef } from 'react';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import ScienceGraphic from './ScienceGraphic';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Sparkles, CheckCircle2, Rocket } from 'lucide-react';

const CURRENT_PATCH_VERSION = "v1.2.0"; // Update this to show modal to users again

const PATCH_NOTES = {
  version: "v1.2.0",
  date: new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }),
  title: "Your precision lab workspace",
  description: "A clearer workspace for sample logging, laboratory records, and connected workflows.",
  image: "/assets/images/patch_notes.jpg",
  highlights: [
    "Consistent light, dark, and system themes across all screens.",
    "Visible connection and offline queue status.",
    "Scientific illustrations and reduced-motion alternatives."
  ],
  fixes: [
    "Clearer sample identifiers and labels on narrow screens.",
    "Keyboard focus and accessible names for shared controls."
  ]
};

export default function PatchNotesModal() {
  const [isOpen, setIsOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef, isOpen, () => { setIsOpen(false); localStorage.setItem('seen_patch_version', CURRENT_PATCH_VERSION); });

  useEffect(() => {
    // Check if the user has already seen this specific patch version
    const seenVersion = localStorage.getItem('seen_patch_version');
    
    if (seenVersion !== CURRENT_PATCH_VERSION) {
      // Small delay for dramatic effect after dashboard load
      const timer = setTimeout(() => setIsOpen(true), 1500);
      return () => clearTimeout(timer);
    }
  }, []);

  const handleDismiss = () => {
    setIsOpen(false);
    localStorage.setItem('seen_patch_version', CURRENT_PATCH_VERSION);
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="ul-dialog-layer fixed inset-0 z-[100] flex items-center justify-center pointer-events-none">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="ul-backdrop absolute inset-0 pointer-events-auto"
          onClick={handleDismiss}
        />

        {/* Modal */}
        <motion.div
          ref={dialogRef} role="dialog" aria-modal="true" aria-label="Workspace update"
          initial={{ opacity: 0, y: 50, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.96 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          className="ul-dialog relative w-full max-w-2xl pointer-events-auto flex flex-col max-h-[90vh]"
        >
          {/* Header Image */}
          <div className="relative h-48 sm:h-64 w-full bg-[var(--bg-app)] overflow-hidden">
            <ScienceGraphic kind="molecule" animated className="w-full h-full text-[var(--ice)]" />
            <div className="absolute inset-0 bg-gradient-to-t from-[var(--bg-app)] to-transparent" />

            <button
              onClick={handleDismiss}
              aria-label="Close workspace update"
              className="ul-dialog__close ul-dialog__close--scrim absolute top-4 right-4 z-10"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="absolute bottom-4 left-6 right-6">
              <div className="flex items-center gap-2 mb-2">
                <span className="ul-badge ul-badge--accent uppercase tracking-wider">
                  <Sparkles className="w-3.5 h-3.5" />
                  New Update
                </span>
                <span className="text-[var(--text-2)] text-sm font-mono">{PATCH_NOTES.version}</span>
              </div>
              <h2 className="font-[family-name:var(--font-display)] text-2xl sm:text-3xl font-black text-[var(--text-1)] leading-tight drop-shadow-md">
                {PATCH_NOTES.title}
              </h2>
            </div>
          </div>

          {/* Content */}
          <div className="p-6 overflow-y-auto custom-scrollbar flex-1">
            <p className="text-[var(--text-secondary)] text-sm sm:text-base leading-relaxed mb-8">
              {PATCH_NOTES.description}
            </p>

            <div className="space-y-8">
              {/* Highlights */}
              <div>
                <h3 className="text-lg font-bold text-[var(--text-primary)] flex items-center gap-2 mb-4">
                  <Rocket className="w-5 h-5 text-[var(--ice)]" />
                  What's New
                </h3>
                <ul className="space-y-3">
                  {PATCH_NOTES.highlights.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-3 text-sm text-[var(--text-secondary)]">
                      <CheckCircle2 className="w-4.5 h-4.5 text-[var(--accent-hover)] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Fixes */}
              <div>
                <h3 className="text-lg font-bold text-[var(--text-primary)] flex items-center gap-2 mb-4">
                  <Sparkles className="w-5 h-5 text-[var(--success)]" />
                  Improvements & Fixes
                </h3>
                <ul className="space-y-3">
                  {PATCH_NOTES.fixes.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-3 text-sm text-[var(--text-secondary)]">
                      <div className="w-1.5 h-1.5 rounded-full bg-[var(--success)] shrink-0 mt-2" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="ul-dialog__footer mt-auto">
            <span className="mr-auto text-xs font-mono text-[var(--text-muted)]">
              Released on {PATCH_NOTES.date}
            </span>
            <button
              onClick={handleDismiss}
              className="ul-btn ul-btn--primary"
            >
              Got it, thanks!
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
