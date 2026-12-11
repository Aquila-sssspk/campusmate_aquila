/** "12 of 40 seats left" / "Full" pill. */
export default function SeatsBadge({ item }) {
  if (!item.seat_limit) return null;
  if (!item.registration_enabled) {
    return <span className="seats-badge">{item.seat_limit} seats</span>;
  }
  if (item.seats_left === 0) return <span className="seats-badge full">Full</span>;
  const low = item.seats_left <= Math.max(3, Math.ceil(item.seat_limit * 0.1));
  return (
    <span className={`seats-badge${low ? " low" : ""}`}>
      {item.seats_left} of {item.seat_limit} seats left
    </span>
  );
}
