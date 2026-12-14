// Small helpers shared by the meeting pages

export const TYPE_LABELS = {
  online: "Online",
  in_person: "In person",
  hybrid: "Hybrid",
};

// "Room 3A, Main Office" / "Zoom" / "Room 2A, Main Office + Zoom"
export function describeLocation(meeting) {
  const room = meeting.roomName
    ? meeting.roomName + ", " + meeting.buildingName
    : meeting.room
      ? meeting.room.name + ", " + meeting.room.buildingName
      : "";
  if (meeting.type === "online") return meeting.platform;
  if (meeting.type === "in_person") return room;
  return room + " + " + meeting.platform;
}
// Status of an action item: database value and label
export const ACTION_STATUSES = [
  { value: "todo", label: "To do" },
  { value: "in_progress", label: "In progress" },
  { value: "done", label: "Done" },
];