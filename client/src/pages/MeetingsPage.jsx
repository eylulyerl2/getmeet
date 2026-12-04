import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { MapPin, Plus } from "lucide-react";
import { apiRequest } from "../api";
import { formatDate, formatTimeRange } from "../utils/dates";
import { TYPE_LABELS, describeLocation } from "../utils/meetings";
import "./MeetingsPage.css";

const TABS = [
  { key: "upcoming", label: "Upcoming" },
  { key: "past", label: "Past" },
  { key: "cancelled", label: "Cancelled" },
];

// Which tab does a meeting belong to?
function tabOf(meeting, now) {
  if (meeting.status === "cancelled") return "cancelled";
  return new Date(meeting.endTime) < now ? "past" : "upcoming";
}

function MeetingsPage() {
  const [meetings, setMeetings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("upcoming");

  useEffect(() => {
    apiRequest("/api/meetings")
      .then((data) => setMeetings(data.meetings))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <p>Loading...</p>;
  }

  const now = new Date();
  let shown = meetings.filter((meeting) => tabOf(meeting, now) === tab);
  // Past meetings: newest first. Upcoming and cancelled: soonest first (the API order).
  if (tab === "past") shown = [...shown].reverse();

  return (
    <section>
      <div className="meetings-head">
        <div>
          <h1>My Meetings</h1>
          <p>Meetings you organize or are invited to.</p>
        </div>
        <Link to="/meetings/new" className="meetings-new">
          <Plus size={16} /> New meeting
        </Link>
      </div>

      {error && <p className="meetings-error">{error}</p>}

      <div className="meetings-tabs">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            className={tab === item.key ? "meetings-tab active" : "meetings-tab"}
            onClick={() => setTab(item.key)}
          >
            {item.label}
            <span className="meetings-count">
              {meetings.filter((meeting) => tabOf(meeting, now) === item.key).length}
            </span>
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <p className="meetings-empty">No meetings here.</p>
      ) : (
        <div className="meetings-list">
          {shown.map((meeting) => (
            <Link
              key={meeting.id}
              to={"/meetings/" + meeting.id}
              className={meeting.status === "cancelled" ? "meeting-row cancelled" : "meeting-row"}
            >
              <div>
                <div className="meeting-when-date">{formatDate(meeting.startTime)}</div>
                <div className="meeting-when-time">
                  {formatTimeRange(meeting.startTime, meeting.endTime)}
                </div>
              </div>

              <div>
                <div className="meeting-title">{meeting.title}</div>
                <div className="meeting-where">
                  <MapPin size={14} /> {describeLocation(meeting)}
                </div>
              </div>

              <div className="meeting-badges">
                {meeting.status === "cancelled" && <span className="badge badge-cancelled">Cancelled</span>}
                {meeting.isOrganizer && <span className="badge badge-organizer">Organizer</span>}
                <span className={"badge badge-" + meeting.type}>{TYPE_LABELS[meeting.type]}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

export default MeetingsPage;