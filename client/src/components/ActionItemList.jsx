import { Link } from "react-router-dom";
import { CalendarClock, Trash2, User } from "lucide-react";
import { ACTION_STATUSES } from "../utils/meetings";
import "./ActionItemList.css";

// "2026-12-20" -> "20 Dec 2026". The date has no time, so it is read as a local date.
function formatDueDate(text) {
  const [year, month, day] = text.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

// Is the due date before today (and the task not done yet)?
function isOverdue(item) {
  if (!item.dueDate || item.status === "done") return false;
  const [year, month, day] = item.dueDate.split("-").map(Number);
  const due = new Date(year, month - 1, day);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return due < today;
}

// ActionItemList (proposal 3.8): lists tasks with assignee, due date and status.
// items: action items from the API
// canChangeStatus(item): may this user change the status of this item?
// onStatusChange(item, status), onDelete(item): what to do on a change (onDelete is optional)
// showMeeting: show which meeting the task comes from (My Action Items page)
// showAssignee: show who the task is assigned to (meeting page)
function ActionItemList({ items, canChangeStatus, onStatusChange, onDelete, showMeeting, showAssignee, busyId }) {
  if (items.length === 0) {
    return <p className="ai-empty">No action items.</p>;
  }

  return (
    <ul className="ai-list">
      {items.map((item) => (
        <li key={item.id} className={item.status === "done" ? "ai-item done" : "ai-item"}>
          <div className="ai-main">
            <p className="ai-text">{item.description}</p>
            <p className="ai-meta">
              {showAssignee && (
                <span>
                  <User size={13} /> {item.assignee ? item.assignee.name : "Nobody yet"}
                </span>
              )}
              {item.dueDate && (
                <span className={isOverdue(item) ? "ai-overdue" : ""}>
                  <CalendarClock size={13} /> Due {formatDueDate(item.dueDate)}
                  {isOverdue(item) ? " (overdue)" : ""}
                </span>
              )}
              {showMeeting && item.meeting && (
                <Link to={"/meetings/" + item.meeting.id} className="ai-meeting">
                  {item.meeting.title}
                </Link>
              )}
            </p>
          </div>

          <div className="ai-actions">
            {canChangeStatus(item) ? (
              <select
                className={"ai-status " + item.status}
                value={item.status}
                disabled={busyId === item.id}
                onChange={(event) => onStatusChange(item, event.target.value)}
                aria-label="Status"
              >
                {ACTION_STATUSES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            ) : (
              <span className={"ai-status-badge " + item.status}>
                {ACTION_STATUSES.find((option) => option.value === item.status).label}
              </span>
            )}
            {onDelete && (
              <button
                type="button"
                className="ai-delete"
                onClick={() => onDelete(item)}
                disabled={busyId === item.id}
                aria-label="Delete action item"
              >
                <Trash2 size={15} />
              </button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

export default ActionItemList;