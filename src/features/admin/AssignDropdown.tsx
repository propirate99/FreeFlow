const DEPARTMENTS = [
  "Sanitation",
  "Parks/Horticulture",
  "Traffic police",
  "Public works",
  "Police permissions",
  "Civic maintenance",
];

interface AssignDropdownProps {
  value: string;
  onChange: (department: string) => void;
}

export function AssignDropdown({ value, onChange }: AssignDropdownProps) {
  return (
    <select
      aria-label="Assign department"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="ff-select"
    >
      {DEPARTMENTS.map((dept) => (
        <option key={dept} value={dept}>
          {dept}
        </option>
      ))}
    </select>
  );
}
