interface EmergencyToggleProps {
  enabled: boolean;
  onChange: (enabled: boolean) => void;
}

export function EmergencyToggle({ enabled, onChange }: EmergencyToggleProps) {
  return (
    <label className={`ff-emergency-toggle ${enabled ? "is-active" : ""}`}>
      <input
        type="checkbox"
        checked={enabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>🚑 Emergency Mode (3x Blockage Avoidance)</span>
    </label>
  );
}
