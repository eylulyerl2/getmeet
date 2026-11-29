-- ==========================================================
-- GetMeet database schema (PostgreSQL)
-- Running this file again resets all tables (development only).
-- ==========================================================

DROP TABLE IF EXISTS action_items CASCADE;
DROP TABLE IF EXISTS agenda_items CASCADE;
DROP TABLE IF EXISTS meeting_participants CASCADE;
DROP TABLE IF EXISTS meetings CASCADE;
DROP TABLE IF EXISTS rooms CASCADE;
DROP TABLE IF EXISTS floors CASCADE;
DROP TABLE IF EXISTS buildings CASCADE;
DROP TABLE IF EXISTS users CASCADE;
DROP TABLE IF EXISTS departments CASCADE;

-- ---------- People ----------

CREATE TABLE departments (
  id         SERIAL PRIMARY KEY,
  name       VARCHAR(100) NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE users (
  id            SERIAL PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role          VARCHAR(20)  NOT NULL DEFAULT 'employee'
                CHECK (role IN ('admin', 'employee')),
  department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------- Locations ----------

CREATE TABLE buildings (
  id      SERIAL PRIMARY KEY,
  name    VARCHAR(100) NOT NULL UNIQUE,
  address VARCHAR(255)
);

CREATE TABLE floors (
  id           SERIAL PRIMARY KEY,
  building_id  INTEGER NOT NULL REFERENCES buildings(id) ON DELETE CASCADE,
  floor_number INTEGER NOT NULL,
  UNIQUE (building_id, floor_number)
);

CREATE TABLE rooms (
  id             SERIAL PRIMARY KEY,
  floor_id       INTEGER NOT NULL REFERENCES floors(id) ON DELETE CASCADE,
  name           VARCHAR(50) NOT NULL,
  capacity       INTEGER NOT NULL CHECK (capacity > 0),
  has_projector  BOOLEAN NOT NULL DEFAULT FALSE,
  has_screen     BOOLEAN NOT NULL DEFAULT FALSE,
  has_whiteboard BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (floor_id, name)
);

-- ---------- Meetings ----------

CREATE TABLE meetings (
  id           SERIAL PRIMARY KEY,
  title        VARCHAR(150) NOT NULL,
  description  TEXT,
  briefing     TEXT,
  organizer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  start_time   TIMESTAMPTZ NOT NULL,
  end_time     TIMESTAMPTZ NOT NULL,
  type         VARCHAR(20) NOT NULL
               CHECK (type IN ('online', 'in_person', 'hybrid')),
  platform     VARCHAR(30)
               CHECK (platform IN ('Zoom', 'Microsoft Teams', 'Google Meet', 'Other')),
  meeting_link TEXT,
  room_id      INTEGER REFERENCES rooms(id) ON DELETE RESTRICT,
  notes        TEXT,
  status       VARCHAR(20) NOT NULL DEFAULT 'scheduled'
               CHECK (status IN ('scheduled', 'cancelled')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- A meeting must end after it starts
  CHECK (end_time > start_time),

  -- Each meeting type needs the right location fields
  CHECK (
    (type = 'online'    AND room_id IS NULL     AND platform IS NOT NULL) OR
    (type = 'in_person' AND room_id IS NOT NULL AND platform IS NULL AND meeting_link IS NULL) OR
    (type = 'hybrid'    AND room_id IS NOT NULL AND platform IS NOT NULL)
  )
);

CREATE TABLE meeting_participants (
  meeting_id INTEGER NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  response   VARCHAR(20) NOT NULL DEFAULT 'pending'
             CHECK (response IN ('pending', 'accepted', 'declined', 'maybe')),
  PRIMARY KEY (meeting_id, user_id)
);

CREATE TABLE agenda_items (
  id           SERIAL PRIMARY KEY,
  meeting_id   INTEGER NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  title        VARCHAR(150) NOT NULL,
  presenter_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  duration_min INTEGER NOT NULL CHECK (duration_min > 0),
  material_url TEXT,
  order_no     INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE action_items (
  id          SERIAL PRIMARY KEY,
  meeting_id  INTEGER NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  assignee_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  due_date    DATE,
  status      VARCHAR(20) NOT NULL DEFAULT 'todo'
              CHECK (status IN ('todo', 'in_progress', 'done')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------- Indexes for the conflict checks ----------

CREATE INDEX idx_meetings_room_time ON meetings (room_id, start_time, end_time);
CREATE INDEX idx_participants_user  ON meeting_participants (user_id);