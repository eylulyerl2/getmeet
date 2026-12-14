import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import { toTimeInput } from "../utils/dates";
import { TYPE_LABELS } from "../utils/meetings";
import "./MeetingCard.css";

// Where the meeting happens: "Main Office · Floor 3 · Room 3B", "Zoom" or both
function placeText(meeting) {
  const room = meeting.room
    ? meeting.room.buildingName + " · Floor " + meeting.room.floorNumber + " · " + meeting.room.name
    : "";
  if (meeting.type === "online") return meeting.platform;
  if (meeting.type === "in_person") return room;
  return room + " + " + meeting.platform;
}

// MeetingCard (proposal 3.8): summary of a meeting with its readiness indicators.
// meeting: one meeting from GET /api/dashboard
function MeetingCard({ meeting }) {
  const ready = meeting.readiness;
  const needsLink = meeting.type !== "in_person";
  const presenting = ready.myPresentations;
  const allMaterials = ready.materialCount === ready.agendaCount;

  return (
    <Link to={"/meetings/" + meeting.id} className={presenting.length > 0 ? "mc-card presenting" : "mc-card"}>
      <div className="mc-time">
        <span className="mc-start">{toTimeInput(meeting.startTime)}</span>
        <span className="mc-until">until {toTimeInput(meeting.endTime)}</span>
        <span className={"mc-type " + meeting.type}>{TYPE_LABELS[meeting.type]}</span>
      </div>

      <div className="mc-body">
        <h3>{meeting.title}</h3>
        <p className="mc-place">
          {placeText(meeting)} · organised by {meeting.isOrganizer ? "you" : meeting.organizerName}
        </p>

        {/* Readiness indicators, calculated by the server from existing data */}
        <div className="mc-chips">
          {presenting.map((item) => (
            <span key={item.title} className="mc-chip presenting">
              You are presenting: {item.title}, {item.durationMin} min
            </span>
          ))}

          {needsLink &&
            (ready.linkAdded ? (
              <span className="mc-chip ok">
                <Check size={13} /> Link added
              </span>
            ) : (
              <span className="mc-chip warn">! Link not added yet</span>
            ))}

          {ready.agendaCount > 0 && (
            <span className={allMaterials ? "mc-chip ok" : "mc-chip warn"}>
              {ready.materialCount} of {ready.agendaCount} materials added
            </span>
          )}

          {ready.hasBriefing && <span className="mc-chip info">Briefing to read</span>}

          <span className="mc-chip info">
            {ready.acceptedCount} of {ready.invitedCount} accepted
          </span>

          {/* My own answer, if I have not accepted yet */}
          {meeting.myResponse === "pending" && <span className="mc-chip warn">You have not answered</span>}
          {meeting.myResponse === "maybe" && <span className="mc-chip info">You answered Maybe</span>}
        </div>
      </div>
    </Link>
  );
}

export default MeetingCard;