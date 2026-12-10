import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ExternalLink, ListOrdered, Pencil, Trash2, User } from "lucide-react";
import { apiRequest } from "../api";
import "./AgendaSection.css";

const EMPTY_ITEM = { title: "", durationMin: "", presenterId: "", materialUrl: "" };

// Small form used for adding a new item and for editing one
function AgendaForm({ initial, people, submitLabel, onSubmit, onCancel }) {
    const [values, setValues] = useState(initial);
    const [saving, setSaving] = useState(false);

    function handleChange(event) {
        const { name, value } = event.target;
        setValues((prev) => ({ ...prev, [name]: value }));
    }

    async function handleSubmit(event) {
        event.preventDefault();
        setSaving(true);
        const ok = await onSubmit({
            title: values.title.trim(),
            durationMin: Number(values.durationMin),
            presenterId: values.presenterId ? Number(values.presenterId) : null,
            materialUrl: values.materialUrl.trim() || null,
        });
        setSaving(false);
        // After adding, empty the form for the next item
        if (ok && !onCancel) setValues(EMPTY_ITEM);
    }

    return (
        <form className="ag-form" onSubmit={handleSubmit}>
            <input
                name="title"
                className="ag-input-title"
                placeholder="Topic"
                value={values.title}
                onChange={handleChange}
                required
            />
            <input
                name="durationMin"
                type="number"
                min="1"
                className="ag-input-min"
                placeholder="Minutes"
                value={values.durationMin}
                onChange={handleChange}
                required
            />
            <select name="presenterId" value={values.presenterId} onChange={handleChange}>
                <option value="">No presenter</option>
                {people.map((person) => (
                    <option key={person.userId} value={person.userId}>
                        {person.name}
                    </option>
                ))}
            </select>
            <input
                name="materialUrl"
                className="ag-input-url"
                placeholder="Material link (optional)"
                value={values.materialUrl}
                onChange={handleChange}
            />
            <button type="submit" className="ag-button primary" disabled={saving}>
                {submitLabel}
            </button>
            {onCancel && (
                <button type="button" className="ag-button" onClick={onCancel}>
                    Cancel
                </button>
            )}
        </form>
    );
}

// Agenda of a meeting.
// canEdit: the user is the organizer and the meeting can still be changed.
// lengthMin: length of the meeting, to show how much of it the agenda fills.
// refreshKey: when it changes (for example after the participants change), the agenda is loaded again.
function AgendaSection({ meetingId, canEdit, lengthMin, refreshKey }) {
    const [items, setItems] = useState([]);
    const [totalMin, setTotalMin] = useState(0);
    const [people, setPeople] = useState([]);
    const [error, setError] = useState("");
    const [editingId, setEditingId] = useState(null);
    const [reloadCount, setReloadCount] = useState(0);

    // Load the agenda
    useEffect(() => {
        apiRequest("/api/meetings/" + meetingId + "/agenda")
            .then((data) => {
                setItems(data.items);
                setTotalMin(data.totalMin);
            })
            .catch((err) => setError(err.message));
    }, [meetingId, reloadCount, refreshKey]);

    // The organizer needs the participants to choose a presenter
    useEffect(() => {
        if (!canEdit) return;
        apiRequest("/api/meetings/" + meetingId + "/participants")
            .then((data) => setPeople(data.participants.filter((person) => person.response !== "declined")))
            .catch(() => setPeople([]));
    }, [meetingId, canEdit, refreshKey]);

    // Runs one change; on success reloads the agenda, on error shows the server message
    async function runAction(action) {
        setError("");
        try {
            await action();
            setReloadCount((count) => count + 1);
            return true;
        } catch (err) {
            setError(err.message);
            return false;
        }
    }

    function addItem(values) {
        return runAction(() =>
            apiRequest("/api/meetings/" + meetingId + "/agenda", { method: "POST", body: values })
        );
    }

    async function saveItem(itemId, values) {
        const ok = await runAction(() =>
            apiRequest("/api/meetings/" + meetingId + "/agenda/" + itemId, { method: "PUT", body: values })
        );
        if (ok) setEditingId(null);
        return ok;
    }

    function deleteItem(item) {
        if (!window.confirm("Remove \"" + item.title + "\" from the agenda?")) return;
        runAction(() =>
            apiRequest("/api/meetings/" + meetingId + "/agenda/" + item.id, { method: "DELETE" })
        );
    }

    function moveItem(item, direction) {
        runAction(() =>
            apiRequest("/api/meetings/" + meetingId + "/agenda/" + item.id + "/move", {
                method: "PATCH",
                body: { direction },
            })
        );
    }

    const percent = lengthMin > 0 ? Math.min(100, Math.round((totalMin / lengthMin) * 100)) : 0;
    const freeMin = lengthMin - totalMin;

    return (
        <div className="ag-card">
            <div className="ag-head">
                <h2>
                    <ListOrdered size={14} /> Agenda
                </h2>
                <span className={freeMin <= 0 ? "ag-total full" : "ag-total"}>
                    {totalMin} of {lengthMin} min
                </span>
            </div>
            <div className="ag-bar">
                <div className="ag-bar-fill" style={{ width: percent + "%" }} />
            </div>

            {error && <p className="ag-error">{error}</p>}

            {items.length === 0 ? (
                <p className="ag-empty">No agenda items yet.</p>
            ) : (
                <ol className="ag-list">
                    {items.map((item, index) =>
                        editingId === item.id ? (
                            <li key={item.id}>
                                <AgendaForm
                                    initial={{
                                        title: item.title,
                                        durationMin: String(item.durationMin),
                                        presenterId: item.presenter ? String(item.presenter.id) : "",
                                        materialUrl: item.materialUrl || "",
                                    }}
                                    people={people}
                                    submitLabel="Save"
                                    onSubmit={(values) => saveItem(item.id, values)}
                                    onCancel={() => setEditingId(null)}
                                />
                            </li>
                        ) : (
                            <li key={item.id} className="ag-item">
                                <span className="ag-no">{index + 1}</span>
                                <div>
                                    <div className="ag-title">{item.title}</div>
                                    <div className="ag-meta">
                                        <span>{item.durationMin} min</span>
                                        {item.presenter && (
                                            <span>
                                                <User size={12} /> {item.presenter.name}
                                            </span>
                                        )}
                                        {item.materialUrl && (
                                            <a href={item.materialUrl} target="_blank" rel="noreferrer">
                                                Material <ExternalLink size={12} />
                                            </a>
                                        )}
                                    </div>
                                </div>
                                {canEdit && (
                                    <div className="ag-actions">
                                        <button
                                            type="button"
                                            className="ag-icon"
                                            title="Move up"
                                            disabled={index === 0}
                                            onClick={() => moveItem(item, "up")}
                                        >
                                            <ArrowUp size={14} />
                                        </button>
                                        <button
                                            type="button"
                                            className="ag-icon"
                                            title="Move down"
                                            disabled={index === items.length - 1}
                                            onClick={() => moveItem(item, "down")}
                                        >
                                            <ArrowDown size={14} />
                                        </button>
                                        <button type="button" className="ag-icon" title="Edit" onClick={() => setEditingId(item.id)}>
                                            <Pencil size={14} />
                                        </button>
                                        <button type="button" className="ag-icon danger" title="Remove" onClick={() => deleteItem(item)}>
                                            <Trash2 size={14} />
                                        </button>
                                    </div>
                                )}
                            </li>
                        )
                    )}
                </ol>
            )}

            {canEdit && (
                <AgendaForm initial={EMPTY_ITEM} people={people} submitLabel="Add item" onSubmit={addItem} />
            )}
        </div>
    );
}

export default AgendaSection;