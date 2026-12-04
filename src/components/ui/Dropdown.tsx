import { useId } from 'react';
interface DropdownProps { label: string; value: string; options: readonly string[] | string[]; onChange: (value: string) => void; placeholder?: string; required?: boolean; id?: string; }
export default function Dropdown({ label, value, options, onChange, placeholder = 'Select...', required = false, id }: DropdownProps) {
 const generatedId = useId(); const controlId = id || generatedId;
 return <div className="space-y-1.5"><label htmlFor={controlId} className="ul-label">{label}{required && <span className="ul-required">*</span>}</label>
 <select id={controlId} aria-required={required} value={value} onChange={event => onChange(event.target.value)} className="ul-field w-full cursor-pointer">
 <option value="">{placeholder}</option>{options.map(option => <option key={option} value={option}>{option}</option>)}</select></div>;
}
