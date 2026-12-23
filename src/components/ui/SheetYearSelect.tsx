import { getSheetYears } from '../../utils/sheetMapping';

/** Picks which year's sheets to show. Hidden while only one year exists. */
export default function SheetYearSelect({ value, onChange }: { value: number; onChange: (year: number) => void }) {
  const years = getSheetYears();
  if (years.length < 2) return null;
  return (
    <label className="flex items-center gap-2 text-sm font-bold text-[var(--text-secondary)]">
      Year
      <select className="ul-field text-sm" value={value} onChange={e => onChange(Number(e.target.value))}>
        {years.map(year => <option key={year} value={year}>{year}</option>)}
      </select>
    </label>
  );
}
