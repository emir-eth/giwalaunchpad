export function RouteLoading({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="glass p-8">
      <p className="eyebrow">Giwa Launchpad</p>
      <p className="font-display text-2xl mt-2 mb-3">{label}</p>
      <div className="route-skeleton" />
    </div>
  );
}
