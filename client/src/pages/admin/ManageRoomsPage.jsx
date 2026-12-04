import { useEffect, useState } from "react";
import { apiRequest } from "../../api";
import "./ManageRoomsPage.css";

const EMPTY_ROOM = {
  name: "",
  capacity: "",
  hasProjector: false,
  hasScreen: false,
  hasWhiteboard: false,
};

// Shows the equipment of a room as small tags
function Equipment({ room }) {
  const items = [];
  if (room.hasProjector) items.push("Projector");
  if (room.hasScreen) items.push("Screen");
  if (room.hasWhiteboard) items.push("Whiteboard");
  if (items.length === 0) return <span className="empty-text">None</span>;
  return items.map((item) => (
    <span key={item} className="tag">
      {item}
    </span>
  ));
}

// Form for a room: used both for adding a new room and for editing one
function RoomForm({ initial, submitLabel, onSubmit, onCancel }) {
  const [values, setValues] = useState(initial);
  const [saving, setSaving] = useState(false);

  function handleChange(event) {
    const { name, value, type, checked } = event.target;
    setValues((prev) => ({ ...prev, [name]: type === "checkbox" ? checked : value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    const ok = await onSubmit({ ...values, capacity: Number(values.capacity) });
    setSaving(false);
    // After adding a room, empty the form for the next one
    if (ok && !onCancel) setValues(EMPTY_ROOM);
  }

  return (
    <form className="inline-form" onSubmit={handleSubmit}>
      <input
        type="text"
        name="name"
        placeholder="Room name"
        value={values.name}
        onChange={handleChange}
        required
      />
      <input
        type="number"
        name="capacity"
        className="input-small"
        placeholder="Capacity"
        min="1"
        value={values.capacity}
        onChange={handleChange}
        required
      />
      <label className="check">
        <input type="checkbox" name="hasProjector" checked={values.hasProjector} onChange={handleChange} />
        Projector
      </label>
      <label className="check">
        <input type="checkbox" name="hasScreen" checked={values.hasScreen} onChange={handleChange} />
        Screen
      </label>
      <label className="check">
        <input type="checkbox" name="hasWhiteboard" checked={values.hasWhiteboard} onChange={handleChange} />
        Whiteboard
      </label>
      <button type="submit" className="btn btn-teal" disabled={saving}>
        {submitLabel}
      </button>
      {onCancel && (
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
      )}
    </form>
  );
}

function ManageRoomsPage() {
  const [buildings, setBuildings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [reloadCount, setReloadCount] = useState(0);
  const [editingRoomId, setEditingRoomId] = useState(null);

  // Form values for "add building" and "add floor"
  const [newBuilding, setNewBuilding] = useState({ name: "", address: "" });
  const [newFloors, setNewFloors] = useState({}); // building id -> floor number text

  // Load all buildings, floors and rooms. Runs again whenever reloadCount changes.
  useEffect(() => {
    apiRequest("/api/locations")
      .then((data) => setBuildings(data.buildings))
      .catch((error) => setMessage(error.message))
      .finally(() => setLoading(false));
  }, [reloadCount]);

  function reload() {
    setReloadCount((count) => count + 1);
  }

  // Runs one admin action; on success reloads the list, on error shows the server message
  async function runAction(action) {
    setMessage("");
    try {
      await action();
      reload();
      return true;
    } catch (error) {
      setMessage(error.message);
      return false;
    }
  }

  async function addBuilding(event) {
    event.preventDefault();
    const ok = await runAction(() =>
      apiRequest("/api/admin/buildings", { method: "POST", body: newBuilding })
    );
    if (ok) setNewBuilding({ name: "", address: "" });
  }

  function deleteBuilding(building) {
    if (!window.confirm("Delete " + building.name + " with all its floors and rooms?")) return;
    runAction(() => apiRequest("/api/admin/buildings/" + building.id, { method: "DELETE" }));
  }

  async function addFloor(event, buildingId) {
    event.preventDefault();
    const ok = await runAction(() =>
      apiRequest("/api/admin/floors", {
        method: "POST",
        body: { buildingId, floorNumber: Number(newFloors[buildingId]) },
      })
    );
    if (ok) setNewFloors((prev) => ({ ...prev, [buildingId]: "" }));
  }

  function deleteFloor(floor) {
    if (!window.confirm("Delete floor " + floor.floorNumber + " with all its rooms?")) return;
    runAction(() => apiRequest("/api/admin/floors/" + floor.id, { method: "DELETE" }));
  }

  function addRoom(floorId, room) {
    return runAction(() =>
      apiRequest("/api/admin/rooms", { method: "POST", body: { ...room, floorId } })
    );
  }

  async function saveRoom(floorId, roomId, room) {
    const ok = await runAction(() =>
      apiRequest("/api/admin/rooms/" + roomId, { method: "PUT", body: { ...room, floorId } })
    );
    if (ok) setEditingRoomId(null);
    return ok;
  }

  function deleteRoom(room) {
    if (!window.confirm("Delete " + room.name + "?")) return;
    runAction(() => apiRequest("/api/admin/rooms/" + room.id, { method: "DELETE" }));
  }

  if (loading) {
    return <p>Loading...</p>;
  }

  return (
    <section>
      <div className="manage-header">
        <h1>Manage Rooms</h1>
        <p>Add and edit the buildings, floors and meeting rooms of the company.</p>
      </div>

      {message && <p className="manage-message">{message}</p>}

      <div className="add-building">
        <p className="section-title">Add a building</p>
        <form className="inline-form" onSubmit={addBuilding}>
          <input
            type="text"
            placeholder="Building name"
            value={newBuilding.name}
            onChange={(e) => setNewBuilding((prev) => ({ ...prev, name: e.target.value }))}
            required
          />
          <input
            type="text"
            placeholder="Address (optional)"
            value={newBuilding.address}
            onChange={(e) => setNewBuilding((prev) => ({ ...prev, address: e.target.value }))}
          />
          <button type="submit" className="btn btn-teal">
            Add building
          </button>
        </form>
      </div>

      {buildings.length === 0 && <p className="empty-text">No buildings yet.</p>}

      {buildings.map((building) => (
        <article key={building.id} className="building-card">
          <div className="building-head">
            <div>
              <h2>{building.name}</h2>
              {building.address && <p className="building-address">{building.address}</p>}
            </div>
            <button type="button" className="btn btn-danger" onClick={() => deleteBuilding(building)}>
              Delete building
            </button>
          </div>

          <form className="inline-form" onSubmit={(e) => addFloor(e, building.id)}>
            <input
              type="number"
              className="input-small"
              placeholder="Floor no."
              value={newFloors[building.id] || ""}
              onChange={(e) => setNewFloors((prev) => ({ ...prev, [building.id]: e.target.value }))}
              required
            />
            <button type="submit" className="btn">
              Add floor
            </button>
          </form>

          {building.floors.length === 0 && <p className="empty-text">No floors yet.</p>}

          {building.floors.map((floor) => (
            <div key={floor.id} className="floor">
              <div className="floor-head">
                <h3>Floor {floor.floorNumber}</h3>
                <button type="button" className="btn btn-danger" onClick={() => deleteFloor(floor)}>
                  Delete floor
                </button>
              </div>

              {floor.rooms.length === 0 ? (
                <p className="empty-text">No rooms on this floor yet.</p>
              ) : (
                <table className="room-table">
                  <thead>
                    <tr>
                      <th>Room</th>
                      <th>Capacity</th>
                      <th>Equipment</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {floor.rooms.map((room) =>
                      editingRoomId === room.id ? (
                        <tr key={room.id}>
                          <td colSpan="4">
                            <RoomForm
                              initial={room}
                              submitLabel="Save"
                              onSubmit={(values) => saveRoom(floor.id, room.id, values)}
                              onCancel={() => setEditingRoomId(null)}
                            />
                          </td>
                        </tr>
                      ) : (
                        <tr key={room.id}>
                          <td>{room.name}</td>
                          <td>{room.capacity} people</td>
                          <td>
                            <Equipment room={room} />
                          </td>
                          <td>
                            <div className="room-actions">
                              <button type="button" className="btn" onClick={() => setEditingRoomId(room.id)}>
                                Edit
                              </button>
                              <button type="button" className="btn btn-danger" onClick={() => deleteRoom(room)}>
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    )}
                  </tbody>
                </table>
              )}

              <div className="add-row">
                <RoomForm
                  initial={EMPTY_ROOM}
                  submitLabel="Add room"
                  onSubmit={(values) => addRoom(floor.id, values)}
                />
              </div>
            </div>
          ))}
        </article>
      ))}
    </section>
  );
}

export default ManageRoomsPage;