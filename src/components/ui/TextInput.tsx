import CustomDatePicker from './DatePicker';
import CustomTimePicker from './TimePicker';
import { useId } from 'react';

interface TextInputProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  type?: 'text' | 'email' | 'password';
  id?: string;
}

export default function TextInput({
  label,
  value,
  onChange,
  placeholder = '',
  required = false,
  type = 'text',
  id,
}: TextInputProps) {
  const generatedId = useId();
  const inputId = id || generatedId;
  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className="ul-label">
        {label}
        {required && <span className="ul-required">*</span>}
      </label>
      <input
        id={inputId}
        aria-required={required}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="ul-field w-full"
      />
    </div>
  );
}

// ===== DATE PICKER =====
export function DatePicker({
  label,
  value,
  onChange,
  required = false,
  id,
}: Omit<TextInputProps, 'type' | 'placeholder'>) {
  return (
    <CustomDatePicker
      label={label}
      value={value}
      onChange={onChange}
      required={required}
      id={id}
    />
  );
}

// ===== TIME PICKER =====
export function TimePicker({
  label,
  value,
  onChange,
  required = false,
  id,
}: Omit<TextInputProps, 'type' | 'placeholder'>) {
  return (
    <CustomTimePicker
      label={label}
      value={value}
      onChange={onChange}
      required={required}
      id={id}
    />
  );
}
