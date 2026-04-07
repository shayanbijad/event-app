from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import Optional
import sqlite3
import os

app = FastAPI(title="Event App API")

# Disable CORS. Do not remove this for full-stack development.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Allows all origins
    allow_credentials=True,
    allow_methods=["*"],  # Allows all methods
    allow_headers=["*"],  # Allows all headers
)

DB_PATH = os.environ.get("DB_PATH", "events.db")


def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


def init_db():
    conn = get_db()
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            description TEXT DEFAULT '',
            location TEXT DEFAULT '',
            event_date TEXT NOT NULL,
            event_time TEXT DEFAULT '00:00',
            category TEXT DEFAULT 'general',
            capacity INTEGER DEFAULT 0,
            attendees INTEGER DEFAULT 0,
            created_at TEXT DEFAULT (datetime('now')),
            updated_at TEXT DEFAULT (datetime('now'))
        );
        CREATE TABLE IF NOT EXISTS rsvps (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            event_id INTEGER NOT NULL,
            name TEXT NOT NULL,
            email TEXT NOT NULL,
            status TEXT DEFAULT 'confirmed',
            created_at TEXT DEFAULT (datetime('now')),
            FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
            UNIQUE(event_id, email)
        );
    """)
    conn.commit()
    conn.close()


init_db()


# --- Models ---

class EventCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    description: str = ""
    location: str = ""
    event_date: str  # YYYY-MM-DD
    event_time: str = "00:00"  # HH:MM
    category: str = "general"
    capacity: int = Field(default=0, ge=0)


class EventUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    location: Optional[str] = None
    event_date: Optional[str] = None
    event_time: Optional[str] = None
    category: Optional[str] = None
    capacity: Optional[int] = None


class RSVPCreate(BaseModel):
    name: str = Field(..., min_length=1)
    email: str = Field(..., min_length=1)


# --- Helpers ---

def row_to_dict(row):
    if row is None:
        return None
    return dict(row)


# --- Health ---

@app.get("/healthz")
async def healthz():
    return {"status": "ok"}


# --- Events CRUD ---

@app.get("/api/events")
async def list_events(category: Optional[str] = None, upcoming: bool = False):
    conn = get_db()
    query = "SELECT * FROM events"
    params = []
    conditions = []

    if category:
        conditions.append("category = ?")
        params.append(category)

    if upcoming:
        conditions.append("event_date >= date('now')")

    if conditions:
        query += " WHERE " + " AND ".join(conditions)

    query += " ORDER BY event_date ASC, event_time ASC"
    rows = conn.execute(query, params).fetchall()
    conn.close()
    return [row_to_dict(r) for r in rows]


@app.post("/api/events", status_code=201)
async def create_event(event: EventCreate):
    conn = get_db()
    cursor = conn.execute(
        """INSERT INTO events (title, description, location, event_date, event_time, category, capacity)
           VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (event.title, event.description, event.location,
         event.event_date, event.event_time, event.category, event.capacity),
    )
    event_id = cursor.lastrowid
    conn.commit()
    row = conn.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone()
    conn.close()
    return row_to_dict(row)


@app.get("/api/events/{event_id}")
async def get_event(event_id: int):
    conn = get_db()
    row = conn.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Event not found")
    event = row_to_dict(row)
    rsvps = conn.execute(
        "SELECT * FROM rsvps WHERE event_id = ? ORDER BY created_at DESC", (event_id,)
    ).fetchall()
    conn.close()
    event["rsvps"] = [row_to_dict(r) for r in rsvps]
    return event


@app.put("/api/events/{event_id}")
async def update_event(event_id: int, event: EventUpdate):
    conn = get_db()
    existing = conn.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone()
    if not existing:
        conn.close()
        raise HTTPException(status_code=404, detail="Event not found")

    updates = {}
    for field, value in event.model_dump(exclude_unset=True).items():
        if value is not None:
            updates[field] = value

    if updates:
        set_clause = ", ".join(f"{k} = ?" for k in updates)
        set_clause += ", updated_at = datetime('now')"
        values = list(updates.values()) + [event_id]
        conn.execute(f"UPDATE events SET {set_clause} WHERE id = ?", values)
        conn.commit()

    row = conn.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone()
    conn.close()
    return row_to_dict(row)


@app.delete("/api/events/{event_id}", status_code=204)
async def delete_event(event_id: int):
    conn = get_db()
    existing = conn.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone()
    if not existing:
        conn.close()
        raise HTTPException(status_code=404, detail="Event not found")
    conn.execute("DELETE FROM events WHERE id = ?", (event_id,))
    conn.commit()
    conn.close()


# --- RSVPs ---

@app.post("/api/events/{event_id}/rsvp", status_code=201)
async def create_rsvp(event_id: int, rsvp: RSVPCreate):
    conn = get_db()
    event = conn.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone()
    if not event:
        conn.close()
        raise HTTPException(status_code=404, detail="Event not found")

    event_dict = row_to_dict(event)
    if event_dict["capacity"] > 0 and event_dict["attendees"] >= event_dict["capacity"]:
        conn.close()
        raise HTTPException(status_code=400, detail="Event is at full capacity")

    try:
        conn.execute(
            "INSERT INTO rsvps (event_id, name, email) VALUES (?, ?, ?)",
            (event_id, rsvp.name, rsvp.email),
        )
        conn.execute(
            "UPDATE events SET attendees = attendees + 1 WHERE id = ?", (event_id,)
        )
        conn.commit()
    except sqlite3.IntegrityError:
        conn.close()
        raise HTTPException(status_code=409, detail="Already RSVP'd with this email")

    row = conn.execute(
        "SELECT * FROM rsvps WHERE event_id = ? AND email = ?", (event_id, rsvp.email)
    ).fetchone()
    conn.close()
    return row_to_dict(row)


@app.delete("/api/events/{event_id}/rsvp/{rsvp_id}", status_code=204)
async def cancel_rsvp(event_id: int, rsvp_id: int):
    conn = get_db()
    rsvp = conn.execute(
        "SELECT * FROM rsvps WHERE id = ? AND event_id = ?", (rsvp_id, event_id)
    ).fetchone()
    if not rsvp:
        conn.close()
        raise HTTPException(status_code=404, detail="RSVP not found")
    conn.execute("DELETE FROM rsvps WHERE id = ?", (rsvp_id,))
    conn.execute(
        "UPDATE events SET attendees = attendees - 1 WHERE id = ? AND attendees > 0",
        (event_id,),
    )
    conn.commit()
    conn.close()


# --- Stats ---

@app.get("/api/stats")
async def get_stats():
    conn = get_db()
    total_events = conn.execute("SELECT COUNT(*) as c FROM events").fetchone()["c"]
    upcoming_events = conn.execute(
        "SELECT COUNT(*) as c FROM events WHERE event_date >= date('now')"
    ).fetchone()["c"]
    total_rsvps = conn.execute("SELECT COUNT(*) as c FROM rsvps").fetchone()["c"]
    categories = conn.execute(
        "SELECT category, COUNT(*) as count FROM events GROUP BY category ORDER BY count DESC"
    ).fetchall()
    conn.close()
    return {
        "total_events": total_events,
        "upcoming_events": upcoming_events,
        "total_rsvps": total_rsvps,
        "categories": [row_to_dict(r) for r in categories],
    }
