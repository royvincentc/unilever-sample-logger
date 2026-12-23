import type { SampleType } from '../types';

const FIRST_SHEET_YEAR = 2026;

/** Years that have tabs, newest first. */
export function getSheetYears(now = new Date()): number[] {
  const latest = Math.max(now.getFullYear(), FIRST_SHEET_YEAR);
  return Array.from({ length: latest - FIRST_SHEET_YEAR + 1 }, (_, i) => latest - i);
}

/**
 * Get the sheet tab name for a given sample type and optional subtype.
 * Subtype is used to distinguish between RM and SFG/FG for RawMats.
 */
export function getSheetTabName(sampleType: SampleType, subType?: string, overrideDate?: Date): string {
  const date = overrideDate || new Date();
  const yearStr = date.getFullYear().toString();
  
  if (sampleType === 'ENVI') return `SWAB ${yearStr}`;
  if (sampleType === 'WATER') return `WATER ${yearStr}`;
  if (sampleType === 'AIR') return `AIR/PERSONNEL ${yearStr}`;
  
  if (sampleType === 'RawMats') {
    return `RM,FG,SFG ${yearStr}`;
  }
  
  return '';
}

/**
 * Kept for backward compatibility if any legacy code calls this.
 * The new system does not rely on dates for tab names.
 */
export function getYearShort(dateStr: string): string {
  const date = new Date(dateStr);
  return String(date.getFullYear()).slice(-2);
}
