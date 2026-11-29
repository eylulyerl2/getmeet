-- ==========================================================
-- GetMeet sample data (PostgreSQL)
-- Run this file after schema.sql.
-- Every sample user has the password: password123
-- Meeting times are relative to today, so the dashboard always
-- has meetings to show during development and the demo.
-- ==========================================================

-- ---------- Departments ----------

INSERT INTO departments (name) VALUES
  ('Sales'),
  ('Marketing'),
  ('Finance'),
  ('Product'),
  ('Human Resources'),
  ('IT');

-- ---------- Users ----------
-- password_hash is the bcrypt hash of "password123"

INSERT INTO users (name, email, password_hash, role, department_id)
SELECT v.name, v.email,
       '$2b$10$CI4X6iYLxH6CK/.cVaN.BumABfU2t.EXJeBlwpjxXU9PflQE4xeCi',
       v.role, d.id
FROM (VALUES
  ('Admin User',    'admin@acme.com',  'admin',    'IT'),
  ('Eylül Yerli',   'eylul@acme.com',  'employee', 'Sales'),
  ('Nazlı Mutlu',   'nazli@acme.com',  'employee', 'Product'),
  ('Yashar Zamani', 'yashar@acme.com', 'employee', 'IT'),
  ('Mehmet Demir',  'mehmet@acme.com', 'employee', 'Sales'),
  ('Ayşe Kaya',     'ayse@acme.com',   'employee', 'Sales'),
  ('Can Öztürk',    'can@acme.com',    'employee', 'Sales'),
  ('Zeynep Arslan', 'zeynep@acme.com', 'employee', 'Product'),
  ('Elif Şahin',    'elif@acme.com',   'employee', 'Finance'),
  ('Burak Yıldız',  'burak@acme.com',  'employee', 'Sales')
) AS v(name, email, role, department)
JOIN departments d ON d.name = v.department;

-- ---------- Buildings, floors and rooms ----------

INSERT INTO buildings (name, address) VALUES
  ('Main Office', 'Büyükdere Avenue 100, Istanbul'),
  ('Annex',       'Büyükdere Avenue 102, Istanbul');

INSERT INTO floors (building_id, floor_number)
SELECT b.id, v.floor_number
FROM (VALUES
  ('Main Office', 1),
  ('Main Office', 2),
  ('Main Office', 3),
  ('Annex',       1)
) AS v(building, floor_number)
JOIN buildings b ON b.name = v.building;

INSERT INTO rooms (floor_id, name, capacity, has_projector, has_screen, has_whiteboard)
SELECT f.id, v.name, v.capacity, v.has_projector, v.has_screen, v.has_whiteboard
FROM (VALUES
  ('Main Office', 1, 'Room 1A',          6,  FALSE, FALSE, TRUE),
  ('Main Office', 1, 'Room 1B',          4,  FALSE, TRUE,  FALSE),
  ('Main Office', 2, 'Room 2A',          10, TRUE,  TRUE,  FALSE),
  ('Main Office', 2, 'Room 2B',          6,  FALSE, FALSE, TRUE),
  ('Main Office', 3, 'Room 3A',          8,  TRUE,  FALSE, FALSE),
  ('Main Office', 3, 'Room 3B',          12, FALSE, TRUE,  TRUE),
  ('Annex',       1, 'Conference Hall',  30, TRUE,  TRUE,  FALSE)
) AS v(building, floor_number, name, capacity, has_projector, has_screen, has_whiteboard)
JOIN buildings b ON b.name = v.building
JOIN floors f ON f.building_id = b.id AND f.floor_number = v.floor_number;

-- ---------- Meetings ----------
-- day_offset: 0 = today, 1 = tomorrow, -1 = yesterday
-- Times are Istanbul local time.

INSERT INTO meetings (title, description, briefing, organizer_id, start_time, end_time,
                      type, platform, meeting_link, room_id, notes)
SELECT v.title, v.description, v.briefing, u.id,
       ((CURRENT_DATE + v.day_offset) + v.start_at) AT TIME ZONE 'Europe/Istanbul',
       ((CURRENT_DATE + v.day_offset) + v.end_at)   AT TIME ZONE 'Europe/Istanbul',
       v.type, v.platform, v.meeting_link, r.id, v.notes
FROM (VALUES
  ('Daily Stand-up',
   'Short daily update of the sales team.',
   NULL,
   'can@acme.com', 0, TIME '09:30', TIME '10:00',
   'online', 'Google Meet', 'https://meet.google.com/abc-defg-hij', NULL, NULL),

  ('Q4 Sales Review',
   'Review Q4 results and agree on Q1 targets.',
   'Please look at last quarter''s figures before the meeting and bring one idea to increase repeat sales.',
   'mehmet@acme.com', 0, TIME '10:00', TIME '11:00',
   'in_person', NULL, NULL, 'Room 3B', NULL),

  ('Product Roadmap Sync',
   'Align product and sales on the roadmap for next quarter.',
   NULL,
   'zeynep@acme.com', 0, TIME '14:00', TIME '15:00',
   'hybrid', 'Microsoft Teams', NULL, 'Room 2A', NULL),

  ('Budget Planning 2027',
   'First draft of the 2027 department budgets.',
   'Each team lead should bring their expected costs for 2027.',
   'elif@acme.com', 3, TIME '11:00', TIME '12:00',
   'in_person', NULL, NULL, 'Room 3A', NULL),

  ('Website Redesign Kick-off',
   'Start of the website redesign project.',
   NULL,
   'zeynep@acme.com', 4, TIME '15:00', TIME '16:00',
   'online', 'Zoom', 'https://zoom.us/j/1234567890', NULL, NULL),

  ('Weekly Sales Sync',
   'Weekly check-in of the sales team.',
   NULL,
   'mehmet@acme.com', -1, TIME '16:00', TIME '16:30',
   'in_person', NULL, NULL, 'Room 1A',
   'Q4 numbers look strong. The client contact list is out of date and needs an update before Q1 campaigns start.')
) AS v(title, description, briefing, organizer_email, day_offset, start_at, end_at,
       type, platform, meeting_link, room_name, notes)
JOIN users u ON u.email = v.organizer_email
LEFT JOIN rooms r ON r.name = v.room_name;

-- ---------- Participants ----------
-- The organiser is also listed as a participant with the answer "accepted".

INSERT INTO meeting_participants (meeting_id, user_id, response)
SELECT m.id, u.id, v.response
FROM (VALUES
  ('Daily Stand-up', 'can@acme.com',    'accepted'),
  ('Daily Stand-up', 'eylul@acme.com',  'accepted'),
  ('Daily Stand-up', 'mehmet@acme.com', 'accepted'),
  ('Daily Stand-up', 'ayse@acme.com',   'accepted'),
  ('Daily Stand-up', 'burak@acme.com',  'pending'),

  ('Q4 Sales Review', 'mehmet@acme.com', 'accepted'),
  ('Q4 Sales Review', 'eylul@acme.com',  'accepted'),
  ('Q4 Sales Review', 'ayse@acme.com',   'accepted'),
  ('Q4 Sales Review', 'can@acme.com',    'accepted'),
  ('Q4 Sales Review', 'zeynep@acme.com', 'accepted'),
  ('Q4 Sales Review', 'nazli@acme.com',  'accepted'),
  ('Q4 Sales Review', 'yashar@acme.com', 'accepted'),
  ('Q4 Sales Review', 'elif@acme.com',   'maybe'),
  ('Q4 Sales Review', 'burak@acme.com',  'pending'),

  ('Product Roadmap Sync', 'zeynep@acme.com', 'accepted'),
  ('Product Roadmap Sync', 'eylul@acme.com',  'accepted'),
  ('Product Roadmap Sync', 'nazli@acme.com',  'accepted'),
  ('Product Roadmap Sync', 'yashar@acme.com', 'accepted'),
  ('Product Roadmap Sync', 'elif@acme.com',   'declined'),

  ('Budget Planning 2027', 'elif@acme.com',   'accepted'),
  ('Budget Planning 2027', 'mehmet@acme.com', 'accepted'),
  ('Budget Planning 2027', 'eylul@acme.com',  'pending'),

  ('Website Redesign Kick-off', 'zeynep@acme.com', 'accepted'),
  ('Website Redesign Kick-off', 'nazli@acme.com',  'accepted'),
  ('Website Redesign Kick-off', 'yashar@acme.com', 'maybe'),
  ('Website Redesign Kick-off', 'eylul@acme.com',  'pending'),

  ('Weekly Sales Sync', 'mehmet@acme.com', 'accepted'),
  ('Weekly Sales Sync', 'eylul@acme.com',  'accepted'),
  ('Weekly Sales Sync', 'ayse@acme.com',   'accepted'),
  ('Weekly Sales Sync', 'can@acme.com',    'accepted')
) AS v(meeting_title, user_email, response)
JOIN meetings m ON m.title = v.meeting_title
JOIN users u ON u.email = v.user_email;

-- ---------- Agenda items ----------

INSERT INTO agenda_items (meeting_id, title, presenter_id, duration_min, material_url, order_no)
SELECT m.id, v.title, u.id, v.duration_min, v.material_url, v.order_no
FROM (VALUES
  ('Q4 Sales Review', 'Q4 sales results',          'eylul@acme.com',  15, 'https://example.com/q4-sales-results.pdf', 1),
  ('Q4 Sales Review', 'Regional breakdown',        'ayse@acme.com',   20, NULL, 2),
  ('Q4 Sales Review', 'Q1 targets and next steps', 'mehmet@acme.com', 20, NULL, 3),

  ('Product Roadmap Sync', 'Roadmap review', 'zeynep@acme.com', 30, 'https://example.com/roadmap.pdf', 1),
  ('Product Roadmap Sync', 'Open questions', 'nazli@acme.com',  20, NULL, 2),

  ('Weekly Sales Sync', 'Pipeline update', 'can@acme.com', 15, NULL, 1),
  ('Weekly Sales Sync', 'Client list',     'ayse@acme.com', 15, NULL, 2)
) AS v(meeting_title, title, presenter_email, duration_min, material_url, order_no)
JOIN meetings m ON m.title = v.meeting_title
JOIN users u ON u.email = v.presenter_email;

-- ---------- Action items ----------

INSERT INTO action_items (meeting_id, description, assignee_id, due_date, status)
SELECT m.id, v.description, u.id, CURRENT_DATE + v.due_in_days, v.status
FROM (VALUES
  ('Weekly Sales Sync', 'Send Q4 figures to finance',      'eylul@acme.com', 1, 'in_progress'),
  ('Weekly Sales Sync', 'Update client contact list',      'eylul@acme.com', 4, 'todo'),
  ('Weekly Sales Sync', 'Prepare regional sales report',   'ayse@acme.com',  3, 'todo'),
  ('Weekly Sales Sync', 'Share pipeline sheet with team',  'can@acme.com',   0, 'done')
) AS v(meeting_title, description, assignee_email, due_in_days, status)
JOIN meetings m ON m.title = v.meeting_title
JOIN users u ON u.email = v.assignee_email;