import { useEffect, useState } from "react";
import { Check, CircleHelp, Users, X } from "lucide-react";
import { apiRequest } from "../api";
import { useAuth } from "../context/auth-context";
import "./ParticipantsSection.css";

const RESPONSE_LABELS = {
  accepted: "Accepted",
  maybe: "Maybe",
  pending: "Pending",
  declined: "Declined",
};

const ANSWERS = [
  { value: "accepted", label: "Accept", icon: Check },
  { value: "maybe", label: "Maybe", icon: CircleHelp },
  { value: "declined", label: "Decline", icon: X },
];

// "Eylül Yerli" -> "EY"
function initials(name) {
  return name
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

// Participants of a meeting.
// canChange: the user is the organizer and the meeting has not started (invite and remove).
// canRespond: the meeting has not started, so invited people can still answer.
// roomCapacity: capacity of the booked room, or null for online meetings.
// onChange: called after the list changed, so other parts of the page can reload.
function ParticipantsSection({ meetingId, canChange, canRespond, roomCapacity, onChange }) {
  const { user } = useAuth();

  const [participants, setParticipants] = useState([]);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const [saving, setSaving] = useState(false);

  // Invite box
  const [search, setSearch] = useState("");
  const [results, setResults] = useState([]);
  const [selected, setSelected] = useState([]);

  useEffect(() => {
    apiRequest("/api/meetings/" + meetingId + "/participants")
      .then((data) => setParticipants(data.participants))
      .catch((err) => setError(err.message));
  }, [meetingId]);

  // Search colleagues 300 ms after the user stops typing
  // (so we do not send a request for every single letter)
  useEffect(() => {
    const text = search.trim();
    if (!text) return;
    const timer = setTimeout(() => {
      apiRequest("/api/users?search=" + encodeURIComponent(text))
        .then((data) => setResults(data.users))
        .catch(() => setResults([]));
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  function handleSearchChange(event) {
    setSearch(event.target.value);
    if (!event.target.value.trim()) setResults([]);
  }

  function updateList(newParticipants) {
    setParticipants(newParticipants);
    if (onChange) onChange();
  }

  // Runs one change and shows the server message if it fails
  async function runAction(action) {
    setError("");
    setWarning("");
    setSaving(true);
    try {
      await action();
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setSaving(false);
    }
  }

  function choose(person) {
    setSelected((prev) => [...prev, person]);
    setSearch("");
    setResults([]);
  }

  function unchoose(personId) {
    setSelected((prev) => prev.filter((person) => person.id !== personId));
  }

  function sendInvites() {
    runAction(async () => {
      const data = await apiRequest("/api/meetings/" + meetingId + "/participants", {
        method: "POST",
        body: { userIds: selected.map((person) => person.id) },
      });
      updateList(data.participants);
      setSelected([]);
      // Invited, but busy at that time: a warning for the organizer.
      // Only names: the other meeting may be private (proposal 3.11).
      if (data.conflicts.length > 0) {
        setWarning(
          "Invited, but already busy at this time: " +
            data.conflicts.map((item) => item.name).join(", ") +
            "."
        );
      }
    });
  }

  function removePerson(person) {
    if (!window.confirm("Remove " + person.name + " from this meeting?")) return;
    runAction(async () => {
      const data = await apiRequest("/api/meetings/" + meetingId + "/participants/" + person.userId, {
        method: "DELETE",
      });
      updateList(data.participants);
    });
  }

  function answer(response) {
    runAction(async () => {
      await apiRequest("/api/meetings/" + meetingId + "/response", {
        method: "PATCH",
        body: { response },
      });
      updateList(
        participants.map((person) => (person.userId === user.id ? { ...person, response } : person))
      );
    });
  }

  const me = participants.find((person) => person.userId === user.id);
  const showAnswer = canRespond && me && !me.isOrganizer;
  const coming = participants.filter((person) => person.response !== "declined").length;
  const invitedIds = new Set(participants.map((person) => person.userId));
  const chosenIds = new Set(selected.map((person) => person.id));
  const shownResults = results.filter((person) => !invitedIds.has(person.id) && !chosenIds.has(person.id));

  const counts = {};
  participants.forEach((person) => {
    counts[person.response] = (counts[person.response] || 0) + 1;
  });

  return (
    <div className="ps-card">
      <div className="ps-head">
        <h2>
          <Users size={14} /> Participants
        </h2>
        <span className="ps-summary">
          {coming} coming{roomCapacity ? " of " + roomCapacity + " seats" : ""}
          {counts.pending ? " · " + counts.pending + " pending" : ""}
        </span>
      </div>

      {error && <p className="ps-message error">{error}</p>}
      {warning && <p className="ps-message warning">{warning}</p>}

      {showAnswer && (
        <div className="ps-answer">
          <span className="ps-answer-label">Your answer:</span>
          {ANSWERS.map((item) => {
            const Icon = item.icon;
            const isSelected = me.response === item.value;
            return (
              <button
                key={item.value}
                type="button"
                className={"ps-answer-button " + item.value + (isSelected ? " selected" : "")}
                disabled={saving || isSelected}
                onClick={() => answer(item.value)}
              >
                <Icon size={14} /> {item.label}
              </button>
            );
          })}
        </div>
      )}

      <ul className="ps-list">
        {participants.map((person) => (
          <li key={person.userId} className="ps-person">
            <span className="ps-avatar">{initials(person.name)}</span>
            <div>
              <div className="ps-name">
                {person.name}
                {person.userId === user.id ? " (you)" : ""}
              </div>
              <div className="ps-dept">{person.departmentName}</div>
            </div>
            {person.isOrganizer ? (
              <span className="ps-badge organizer">Organizer</span>
            ) : (
              <span className={"ps-badge " + person.response}>{RESPONSE_LABELS[person.response]}</span>
            )}
            {canChange && !person.isOrganizer ? (
              <button
                type="button"
                className="ps-remove"
                title={"Remove " + person.name}
                onClick={() => removePerson(person)}
              >
                <X size={14} />
              </button>
            ) : (
              <span />
            )}
          </li>
        ))}
      </ul>

      {canChange && (
        <div className="ps-invite">
          <div className="ps-invite-row">
            <input
              className="ps-search"
              placeholder="Invite colleagues by name or email"
              value={search}
              onChange={handleSearchChange}
            />
            <button
              type="button"
              className="ps-send"
              disabled={selected.length === 0 || saving}
              onClick={sendInvites}
            >
              {saving ? "Sending..." : "Send invites"}
            </button>

            {search.trim() && shownResults.length > 0 && (
              <ul className="ps-results">
                {shownResults.map((person) => (
                  <li key={person.id}>
                    <button type="button" className="ps-result" onClick={() => choose(person)}>
                      <span>{person.name}</span>
                      <span className="ps-result-mail">{person.email}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {selected.length > 0 && (
            <div className="ps-chips">
              {selected.map((person) => (
                <span key={person.id} className="ps-chip">
                  {person.name}
                  <button type="button" title="Remove from the list" onClick={() => unchoose(person.id)}>
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}
          <p className="ps-hint">Choose one or more people, then send the invites together.</p>
        </div>
      )}
    </div>
  );
}

export default ParticipantsSection;