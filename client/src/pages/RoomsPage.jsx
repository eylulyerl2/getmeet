import { useEffect, useState } from "react";
import { Users } from "lucide-react";
import { apiRequest } from "../api";
import "./RoomsPage.css";

const EQUIPMENT = [
  { key: "hasProjector", label: "Projector" },
  { key: "hasScreen", label: "Screen" },
  { key: "hasWhiteboard", label: "Whiteboard" },
];

// "2026-12-03" + "10:00" (local time) -> ISO string in UTC for the API
function toIso(date, time) {
  return new Date(date + "T" + time).toISOString();
}

// Does the room match the capacity and equipment filters?
function matchesFilters(room, filters) {
  if (filters.minCapacity && room.capacity < Number(filters.minCapacity)) return false;
  return EQUIPMENT.every((item) => !filters[item.key] || room[item.key]);
}

function RoomsPage() {
  const [buildings, setBuildings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [filters, setFilters] = useState({
    minCapacity: "",
    hasProjector: false,
    hasScreen: false,
    hasWhiteboard: false,
  });

  // Optional time range to check which rooms are free
  const [slot, setSlot] = useState({ date: "", start: "", end: "" });
  const [freeRoomIds, setFreeRoomIds] = useState(null); // null = no time chosen
  const [slotError, setSlotError] = useState("");

  // Load all buildings, floors and rooms once
  useEffect(() => {
    apiRequest("/api/locations")
      .then((data) => setBuildings(data.buildings))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  // When date, start and end are all filled, ask the server which rooms are free
  useEffect(() => {
    const ready = slot.date && slot.start && slot.end;
    if (!ready || slot.end <= slot.start) return;

    const query =
      "?start=" + encodeURIComponent(toIso(slot.date, slot.start)) +
      "&end=" + encodeURIComponent(toIso(slot.date, slot.end));

    apiRequest("/api/rooms/available" + query)
      .then((data) => {
        setFreeRoomIds(new Set(data.rooms.map((room) => room.id)));
        setSlotError("");
      })
      .catch((err) => setSlotError(err.message));
  }, [slot]);

  function handleFilterChange(event) {
    const { name, value, type, checked } = event.target;
    setFilters((prev) => ({ ...prev, [name]: type === "checkbox" ? checked : value }));
  }

  function handleSlotChange(event) {
    const { name, value } = event.target;
    const next = { ...slot, [name]: value };
    setSlot(next);

    // Clear the old result until the new time range is complete and valid
    setFreeRoomIds(null);
    if (next.start && next.end && next.end <= next.start) {
      setSlotError("The end time must be after the start time.");
    } else {
      setSlotError("");
    }
  }

  function clearSlot() {
    setSlot({ date: "", start: "", end: "" });
    setFreeRoomIds(null);
    setSlotError("");
  }

  if (loading) {
    return <p>Loading...</p>;
  }

  return (
    <section>
      <h1>Rooms</h1>
      <p>Find a meeting room by size and equipment, and check when it is free.</p>

      <div className="rooms-filters">
        <div className="rooms-filter">
          <label htmlFor="minCapacity">Min. capacity</label>
          <input
            id="minCapacity"
            name="minCapacity"
            type="number"
            min="1"
            className="capacity-input"
            value={filters.minCapacity}
            onChange={handleFilterChange}
          />
        </div>

        <div className="rooms-filter">
          <label>Equipment</label>
          <div className="rooms-checks">
            {EQUIPMENT.map((item) => (
              <label key={item.key}>
                <input
                  type="checkbox"
                  name={item.key}
                  checked={filters[item.key]}
                  onChange={handleFilterChange}
                />
                {item.label}
              </label>
            ))}
          </div>
        </div>

        <div className="rooms-filter">
          <label htmlFor="date">Free at (optional)</label>
          <div className="rooms-time">
            <input id="date" name="date" type="date" value={slot.date} onChange={handleSlotChange} />
            <input name="start" type="time" value={slot.start} onChange={handleSlotChange} aria-label="Start time" />
            <input name="end" type="time" value={slot.end} onChange={handleSlotChange} aria-label="End time" />
          </div>
        </div>

        {slot.date && (
          <button type="button" className="rooms-clear" onClick={clearSlot}>
            Clear time
          </button>
        )}
      </div>

      {error && <p className="rooms-error">{error}</p>}
      {slotError && <p className="rooms-error">{slotError}</p>}
      {freeRoomIds && (
        <p className="rooms-note">Showing which rooms are free in the chosen time.</p>
      )}

      {buildings.map((building) => (
        <div key={building.id} className="rooms-building">
          <h2>{building.name}</h2>
          {building.address && <p className="rooms-address">{building.address}</p>}

          {building.floors.map((floor) => {
            const rooms = floor.rooms.filter((room) => matchesFilters(room, filters));
            if (rooms.length === 0) return null;

            return (
              <div key={floor.id}>
                <p className="rooms-floor-title">Floor {floor.floorNumber}</p>
                <div className="rooms-grid">
                  {rooms.map((room) => (
                    <div key={room.id} className="room-card">
                      <div className="room-card-head">
                        <span className="room-card-name">{room.name}</span>
                        {freeRoomIds &&
                          (freeRoomIds.has(room.id) ? (
                            <span className="room-status free">Free</span>
                          ) : (
                            <span className="room-status busy">Busy</span>
                          ))}
                      </div>
                      <p className="room-card-capacity">
                        <Users size={14} /> {room.capacity} people
                      </p>
                      {EQUIPMENT.filter((item) => room[item.key]).map((item) => (
                        <span key={item.key} className="room-equipment">
                          {item.label}
                        </span>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </section>
  );
}

export default RoomsPage;