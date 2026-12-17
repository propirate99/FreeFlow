export function CleanRouteTag({ isClean }: { isClean: boolean }) {
  if (!isClean) return null;
  return (
    <span className="ff-badge ff-badge--clean">
      ✨ Cleaner Route (Zero active waste hotspots)
    </span>
  );
}
