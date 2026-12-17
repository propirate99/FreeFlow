import { DEPARTMENTS } from '../../config/categories';
import type { Department } from '../../core/types';

interface AssignDropdownProps {
  value: Department | null;
  disabled?: boolean;
  onChange: (department: Department) => void;
}

export function AssignDropdown({
  value,
  disabled = false,
  onChange,
}: AssignDropdownProps) {
  return (
    <select
      aria-label="Assign department"
      value={value ?? ''}
      disabled={disabled}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => {
        const next = e.target.value as Department | '';
        if (next) onChange(next);
      }}
      className="glass-control text-primary-ink w-full min-w-[146px] cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium outline-none disabled:cursor-not-allowed disabled:opacity-50"
    >
      <option value="" disabled>
        Assign dept…
      </option>
      {DEPARTMENTS.map((dept) => (
        <option key={dept} value={dept} className="text-slate-900">
          {dept}
        </option>
      ))}
    </select>
  );
}
