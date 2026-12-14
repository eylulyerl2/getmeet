import { useEffect, useState } from "react";
import { CalendarX, Monitor, Users, Shuffle } from "lucide-react";
import { apiRequest } from "../api";
import { toIso } from "../utils/dates";
import "./MeetingForm.css";

const TYPES = [
  { value: "online", label: "Online", text: "Video call only", icon: Monitor },
  { value: "in_person", label: "In person", text: "In a meeting room", icon: Users },
  { value: "hybrid", label: "Hybrid", text: "Room and video call", icon: Shuffle },
];

const PLATFORMS = ["Zoom", "Microsoft Teams", "Google Meet", "Other"];

// The server names some fields differently from the form
const SERVER_FIELDS = { startTime: "start", endTime: "end" };

function needsRoom(type) {
  return type === "in_person" || type === "hybrid";
}

function needsPlatform(type) {
  return type === "online" || type === "hybrid";
}

// Checks the form and returns an error message for each wrong field
function validate(values) {
  const errors = {};
  if (!values.title.trim()) errors.title = "Title is required.";
  if (!values.date) errors.date = "Choose a date.";
  if (!values.start) errors.start = "Choose a start time.";
  if (!values.end) errors.end = "Choose an end time.";
  else if (values.start && values.end <= values.start) {
    errors.end = "The meeting must end after it starts.";
  }
  if (needsPlatform(values.type) && !values.platform) errors.platform = "Choose a platform.";
  if (needsPlatform(values.type) && values.meetingLink && !/^https?:\/\//.test(values.meetingLink)) {
    errors.meetingLink = "The link must start with https://";
  }
  if (needsRoom(values.type) && !values.roomId) errors.roomId = "Choose a room.";
  return errors;
}

// Form for creating and editing a meeting.
// initial: start values; meetingId: set when editing (so the meeting does not block its own room)
function MeetingForm({ initial, meetingId, submitLabel, onSubmit, onCancel }) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [rooms, setRooms] = useState(null); // null = not loaded for this time yet
  const [roomsError, setRoomsError] = useState("");

  // Holiday check (proposal 3.3): only a warning, saving is still allowed.
  // Kept together with its date, so an answer for an old date is never shown.
  const [holiday, setHoliday] = useState(null); // { date, name }

  const timeReady = values.date && values.start && values.end && values.end > values.start;
  const showRooms = needsRoom(values.type);

  // Load the free rooms whenever the date or time changes (only if a room is needed)
  useEffect(() => {
    if (!showRooms || !timeReady) return;

    let query =
      "?start=" + encodeURIComponent(toIso(values.date, values.start)) +
      "&end=" + encodeURIComponent(toIso(values.date, values.end));
    if (meetingId) query += "&excludeMeetingId=" + meetingId;

    apiRequest("/api/rooms/available" + query)
      .then((data) => {
        setRooms(data.rooms);
        setRoomsError("");
        // If the chosen room is not free at the new time, clear the choice
        setValues((prev) =>
          data.rooms.some((room) => room.id === Number(prev.roomId)) ? prev : { ...prev, roomId: "" }
        );
      })
      .catch((error) => setRoomsError(error.message));
  }, [showRooms, timeReady, values.date, values.start, values.end, meetingId]);

  // Ask our server whether the chosen date is a public holiday
  useEffect(() => {
    if (!values.date) return;
    const date = values.date;
    apiRequest("/api/holidays?date=" + date)
      .then((data) => setHoliday({ date, name: data.holiday ? data.holiday.name : null }))
      // If the holiday service is not available, the form works without the warning
      .catch(() => setHoliday(null));
  }, [values.date]);

  const holidayName = holiday && holiday.date === values.date ? holiday.name : null;

  function setField(name, value) {
    setValues((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: undefined }));
    setServerError("");
    // A new date or time means the old list of free rooms is out of date
    if (name === "date" || name === "start" || name === "end") setRooms(null);
  }

  function handleChange(event) {
    setField(event.target.name, event.target.value);
  }

  async function handleSubmit(event) {
    event.preventDefault();

    const newErrors = validate(values);
    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) return;

    setSubmitting(true);
    try {
      // Only send the fields that belong to the chosen meeting type
      await onSubmit({
        title: values.title.trim(),
        description: values.description.trim() || null,
        briefing: values.briefing.trim() || null,
        startTime: toIso(values.date, values.start),
        endTime: toIso(values.date, values.end),
        type: values.type,
        platform: needsPlatform(values.type) ? values.platform : null,
        meetingLink: needsPlatform(values.type) ? values.meetingLink.trim() || null : null,
        roomId: needsRoom(values.type) ? Number(values.roomId) : null,
      });
    } catch (error) {
      // Show field errors from the server under the matching inputs
      const fieldErrors = {};
      (error.fields || []).forEach((item) => {
        fieldErrors[SERVER_FIELDS[item.field] || item.field] = item.message;
      });
      setErrors(fieldErrors);
      setServerError(error.message);
      // A 409 means the room was booked by someone else meanwhile: reload the free rooms
      if (error.status === 409) setRooms(null);
      setSubmitting(false);
    }
  }

  function fieldClass(name) {
    return errors[name] ? "mf-field has-error" : "mf-field";
  }

  return (
    <form className="mf-form" onSubmit={handleSubmit} noValidate>
      {/* ---------- Basic information ---------- */}
      <div className="mf-card">
        <h2>Details</h2>

        <div className={fieldClass("title")}>
          <label htmlFor="title">Title</label>
          <input id="title" name="title" value={values.title} onChange={handleChange} />
          {errors.title && <p className="mf-error">{errors.title}</p>}
        </div>

        <div className="mf-field">
          <label htmlFor="description">
            Description <span className="mf-optional">(optional)</span>
          </label>
          <textarea id="description" name="description" value={values.description} onChange={handleChange} />
        </div>

        <div className="mf-field">
          <label htmlFor="briefing">
            Pre-meeting briefing <span className="mf-optional">(optional)</span>
          </label>
          <textarea
            id="briefing"
            name="briefing"
            placeholder="What should participants read or prepare before the meeting?"
            value={values.briefing}
            onChange={handleChange}
          />
        </div>
      </div>

      {/* ---------- Date and time ---------- */}
      <div className="mf-card">
        <h2>Date and time</h2>
        <div className="mf-row">
          <div className={fieldClass("date")}>
            <label htmlFor="date">Date</label>
            <input id="date" name="date" type="date" value={values.date} onChange={handleChange} />
            {errors.date && <p className="mf-error">{errors.date}</p>}
          </div>
          <div className={fieldClass("start")}>
            <label htmlFor="start">Start</label>
            <input id="start" name="start" type="time" value={values.start} onChange={handleChange} />
            {errors.start && <p className="mf-error">{errors.start}</p>}
          </div>
          <div className={fieldClass("end")}>
            <label htmlFor="end">End</label>
            <input id="end" name="end" type="time" value={values.end} onChange={handleChange} />
            {errors.end && <p className="mf-error">{errors.end}</p>}
          </div>
        </div>
        {holidayName && (
          <p className="mf-holiday">
            <CalendarX size={16} />
            <span>
              This date is a public holiday in Turkey: <b>{holidayName}</b>. You can still save the meeting.
            </span>
          </p>
        )}
      </div>

      {/* ---------- Type and location ---------- */}
      <div className="mf-card">
        <h2>Where</h2>

        <div className="mf-types">
          {TYPES.map((type) => {
            const Icon = type.icon;
            return (
              <button
                key={type.value}
                type="button"
                className={values.type === type.value ? "mf-type selected" : "mf-type"}
                onClick={() => setField("type", type.value)}
              >
                <span className="mf-type-title">
                  <Icon size={16} /> {type.label}
                </span>
                <span className="mf-type-text">{type.text}</span>
              </button>
            );
          })}
        </div>

        {needsPlatform(values.type) && (
          <div className="mf-row">
            <div className={fieldClass("platform")}>
              <label htmlFor="platform">Platform</label>
              <select id="platform" name="platform" value={values.platform} onChange={handleChange}>
                <option value="">Choose a platform</option>
                {PLATFORMS.map((platform) => (
                  <option key={platform} value={platform}>
                    {platform}
                  </option>
                ))}
              </select>
              {errors.platform && <p className="mf-error">{errors.platform}</p>}
            </div>
            <div className={fieldClass("meetingLink")}>
              <label htmlFor="meetingLink">
                Meeting link <span className="mf-optional">(can be added later)</span>
              </label>
              <input
                id="meetingLink"
                name="meetingLink"
                placeholder="https://"
                value={values.meetingLink}
                onChange={handleChange}
              />
              {errors.meetingLink && <p className="mf-error">{errors.meetingLink}</p>}
            </div>
          </div>
        )}

        {showRooms && (
          <div className={fieldClass("roomId")}>
            <label>Room</label>
            {!timeReady && <p className="mf-hint">Choose the date and time first to see the free rooms.</p>}
            {timeReady && rooms === null && !roomsError && <p className="mf-hint">Looking for free rooms...</p>}
            {roomsError && <p className="mf-error">{roomsError}</p>}
            {timeReady && rooms && rooms.length === 0 && (
              <p className="mf-message info">No room is free at this time. Try another time.</p>
            )}
            {timeReady && rooms && rooms.length > 0 && (
              <div className="mf-rooms">
                {rooms.map((room) => (
                  <button
                    key={room.id}
                    type="button"
                    className={Number(values.roomId) === room.id ? "mf-room selected" : "mf-room"}
                    onClick={() => setField("roomId", String(room.id))}
                  >
                    <span className="mf-room-name">{room.name}</span>
                    <span className="mf-room-meta">
                      {room.buildingName} · Floor {room.floorNumber}
                    </span>
                    <span className="mf-room-meta">{room.capacity} people</span>
                  </button>
                ))}
              </div>
            )}
            {errors.roomId && <p className="mf-error">{errors.roomId}</p>}
          </div>
        )}
      </div>

      {serverError && <p className="mf-message error">{serverError}</p>}

      <div className="mf-actions">
        <button type="submit" className="mf-submit" disabled={submitting}>
          {submitting ? "Saving..." : submitLabel}
        </button>
        <button type="button" className="mf-cancel" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export default MeetingForm;