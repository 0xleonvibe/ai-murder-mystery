/** An empty place for a card of the tray, marked in chalk. `label` is what belongs here: 「空位」 */
export function CardSlot({ label }: { label: string }) {
  return <span className="card-slot">{label}</span>;
}
