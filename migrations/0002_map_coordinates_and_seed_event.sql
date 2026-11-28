ALTER TABLE events ADD COLUMN latitude REAL;
ALTER TABLE events ADD COLUMN longitude REAL;
ALTER TABLE events ADD COLUMN location_precision TEXT NOT NULL DEFAULT 'unspecified'
  CHECK (location_precision IN ('exact','venue','city','unspecified'));

CREATE INDEX IF NOT EXISTS idx_events_map_coordinates
  ON events(status, starts_at, latitude, longitude);

INSERT OR IGNORE INTO events
(id,slug,title,summary,city,state_code,venue_name,public_address,starts_at,ends_at,timezone,organizer_name,source_url,source_label,status,verified_at,last_checked_at,published_at,created_at,updated_at,latitude,longitude,location_precision)
VALUES
('seed-gardaworld-surprise-2026-12-05','march-against-gardaworld-surprise-2026-12-05',
'March Against GardaWorld: Protest at Surprise ICE Warehouse',
'Public organizer listing: participants are asked to be ready to march at 10:30 a.m. local time; the rally is scheduled for 11:00 a.m. The organizer says the exact meeting and parking location is shared with people who RSVP, so this directory does not publish or infer a street address. The map marker represents the city of Surprise only, not the meeting point.',
'Surprise','AZ',NULL,NULL,'2026-12-05T10:30:00-07:00',NULL,'America/Phoenix','Northwest Valley Indivisible',
'https://www.mobilize.us/standindivisibleaz/','Mobilize — Stand Indivisible AZ','verified',
'2026-11-28T00:00:00.000Z','2026-11-28T00:00:00.000Z','2026-11-28T00:00:00.000Z','2026-11-28T00:00:00.000Z','2026-11-28T00:00:00.000Z',
33.6292,-112.3679,'city');

INSERT OR IGNORE INTO event_audit_log
(id,event_id,action,previous_status,new_status,note,actor,created_at)
VALUES
('audit-gardaworld-surprise-2026-12-05','seed-gardaworld-surprise-2026-12-05','created',NULL,'verified',
'Reviewed against the public Mobilize organizer listing on 2026-11-28. Exact meetup location is withheld by organizer; map coordinate is city-level approximate only.','editor','2026-11-28T00:00:00.000Z');
