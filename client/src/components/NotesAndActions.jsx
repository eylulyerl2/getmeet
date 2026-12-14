import { useEffect, useState } from "react";
import { ClipboardList, NotebookPen } from "lucide-react";
import { apiRequest } from "../api";
import { useAuth } from "../context/auth-context";
import ActionItemList from "./ActionItemList.jsx";
import "./NotesAndActions.css";

const EMPTY_ACTION = { description: "", assigneeId: "", dueDate: "" };

// Meeting notes and action items on the meeting page (proposal 3.2).
// meeting: the meeting from the API
// canEdit: the user is the organizer, the meeting is scheduled and has started
// hasStarted: notes and action items can only be added after the start
// refreshKey: goes up when the participants change, so the assignee list reloads
function NotesAndActions({ meeting, canEdit, hasStarted, refreshKey }) {
  const { user } = useAuth();

  // ---------- Notes ----------
  const [notes, setNotes] = useState(meeting.notes || "");
  const [savedNotes, setSavedNotes] = useState(meeting.notes || "");
  const [notesMessage, setNotesMessage] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);

  // ---------- Action items ----------
  const [actions, setActions] = useState([]);
  const [participants, setParticipants] = useState([]);
  const [newAction, setNewAction] = useState(EMPTY_ACTION);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    apiRequest("/api/meetings/" + meeting.id + "/actions")
      .then((data) => setActions(data.actions))
      .catch((err) => setError(err.message));
  }, [meeting.id]);

  // People who can get a task: everyone invited who did not decline
  useEffect(() => {
    if (!canEdit) return;
    apiRequest("/api/meetings/" + meeting.id + "/participants")
      .then((data) => setParticipants(data.participants.filter((person) => person.response !== "declined")))
      .catch(() => setParticipants([]));
  }, [meeting.id, canEdit, refreshKey]);

  async function saveNotes(event) {
    event.preventDefault();
    setSavingNotes(true);
    setNotesMessage("");
    try {
      const data = await apiRequest("/api/meetings/" + meeting.id + "/notes", {
        method: "PUT",
        body: { notes },
      });
      setNotes(data.notes || "");
      setSavedNotes(data.notes || "");
      setNotesMessage("Notes saved.");
    } catch (err) {
      setNotesMessage(err.message);
    } finally {
      setSavingNotes(false);
    }
  }

  function setActionField(event) {
    const { name, value } = event.target;
    setNewAction((prev) => ({ ...prev, [name]: value }));
    setError("");
  }

  async function addAction(event) {
    event.preventDefault();
    if (!newAction.description.trim()) {
      setError("Describe the task.");
      return;
    }
    setAdding(true);
    setError("");
    try {
      const data = await apiRequest("/api/meetings/" + meeting.id + "/actions", {
        method: "POST",
        body: {
          description: newAction.description.trim(),
          assigneeId: newAction.assigneeId ? Number(newAction.assigneeId) : null,
          dueDate: newAction.dueDate || null,
        },
      });
      setActions((prev) => [...prev, data.action]);
      setNewAction(EMPTY_ACTION);
    } catch (err) {
      setError(err.message);
    } finally {
      setAdding(false);
    }
  }

  async function changeStatus(item, status) {
    setBusyId(item.id);
    setError("");
    try {
      // Only the status is sent: the assignee may change nothing else
      const data = await apiRequest("/api/meetings/" + meeting.id + "/actions/" + item.id, {
        method: "PUT",
        body: { status },
      });
      setActions((prev) => prev.map((action) => (action.id === item.id ? data.action : action)));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function deleteAction(item) {
    if (!window.confirm("Delete this action item?")) return;
    setBusyId(item.id);
    setError("");
    try {
      const data = await apiRequest("/api/meetings/" + meeting.id + "/actions/" + item.id, {
        method: "DELETE",
      });
      setActions(data.actions);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  // The organizer can change every status, everyone else only their own tasks
  function canChangeStatus(item) {
    if (meeting.status !== "scheduled") return false;
    return canEdit || (item.assignee && item.assignee.id === user.id);
  }

  return (
    <div className="na-grid">
      {/* ---------- Notes ---------- */}
      <div className="na-card">
        <h2>
          <NotebookPen size={14} /> Meeting notes
        </h2>

        {canEdit ? (
          <form onSubmit={saveNotes}>
            <textarea
              className="na-notes"
              value={notes}
              placeholder="What was discussed and decided?"
              onChange={(event) => {
                setNotes(event.target.value);
                setNotesMessage("");
              }}
            />
            <div className="na-row">
              <button type="submit" className="na-button" disabled={savingNotes || notes === savedNotes}>
                {savingNotes ? "Saving..." : "Save notes"}
              </button>
              {notesMessage && <span className="na-message">{notesMessage}</span>}
            </div>
          </form>
        ) : savedNotes ? (
          <p className="na-text">{savedNotes}</p>
        ) : (
          <p className="na-empty">
            {hasStarted ? "No notes yet." : "Notes can be added once the meeting has started."}
          </p>
        )}
      </div>

      {/* ---------- Action items ---------- */}
      <div className="na-card">
        <h2>
          <ClipboardList size={14} /> Action items
        </h2>

        {error && <p className="na-error">{error}</p>}

        {!hasStarted && actions.length === 0 ? (
          <p className="na-empty">Action items can be added once the meeting has started.</p>
        ) : (
          <ActionItemList
            items={actions}
            canChangeStatus={canChangeStatus}
            onStatusChange={changeStatus}
            onDelete={canEdit ? deleteAction : null}
            showAssignee
            busyId={busyId}
          />
        )}

        {canEdit && (
          <form className="na-add" onSubmit={addAction}>
            <input
              name="description"
              placeholder="New task, e.g. Send the budget table to finance"
              value={newAction.description}
              onChange={setActionField}
            />
            <div className="na-row">
              <select name="assigneeId" value={newAction.assigneeId} onChange={setActionField} aria-label="Assignee">
                <option value="">Assign to...</option>
                {participants.map((person) => (
                  <option key={person.userId} value={person.userId}>
                    {person.name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                name="dueDate"
                value={newAction.dueDate}
                onChange={setActionField}
                aria-label="Due date"
              />
              <button type="submit" className="na-button" disabled={adding}>
                {adding ? "Adding..." : "Add"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export default NotesAndActions;