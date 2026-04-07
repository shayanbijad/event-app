from fastapi import FastAPI, HTTPException, Depends, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import Optional, List
import sqlite3
import hashlib
import secrets
import os
import math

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
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            email TEXT UNIQUE NOT NULL,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            display_name TEXT DEFAULT '',
            bio TEXT DEFAULT '',
            role TEXT DEFAULT 'attendee',
            avatar_url TEXT DEFAULT '',
            latitude REAL DEFAULT 0,
            longitude REAL DEFAULT 0,
            token TEXT UNIQUE,
            created_at TEXT DEFAULT (datetime('now'))
        );
        CREATE TABLE IF NOT EXISTS events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            organizer_id INTEGER NOT NULL,
            title TEXT NOT NULL,
            description TEXT DEFAULT '',
            location_name TEXT DEFAULT '',
            location_address TEXT DEFAULT '',
            latitude REAL DEFAULT 0,
            longitude REAL DEFAULT 0,
            event_date TEXT NOT NULL,
            event_time TEXT DEFAULT '00:00',
            category TEXT DEFAULT 'general',
            capacity INTEGER DEFAULT 0,
            image_url TEXT DEFAULT '',
            is_public INTEGER DEFAULT 1,
            created_at TEXT DEFAULT (datetime('now')),
            updated_at TEXT DEFAULT (datetime('now')),
            FOREIGN KEY (organizer_id) REFERENCES users(id)
        );
        CREATE TABLE IF NOT EXISTS join_requests (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            event_id INTEGER NOT NULL,
            user_id INTEGER NOT NULL,
            status TEXT DEFAULT 'pending',
            message TEXT DEFAULT '',
            created_at TEXT DEFAULT (datetime('now')),
            updated_at TEXT DEFAULT (datetime('now')),
            FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
            FOREIGN KEY (user_id) REFERENCES users(id),
            UNIQUE(event_id, user_id)
        );
        CREATE TABLE IF NOT EXISTS chat_messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            event_id INTEGER NOT NULL,
            user_id INTEGER NOT NULL,
            content TEXT NOT NULL,
            created_at TEXT DEFAULT (datetime('now')),
            FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
            FOREIGN KEY (user_id) REFERENCES users(id)
        );
    """)
    conn.commit()
    conn.close()


init_db()


# --- Helpers ---

def row_to_dict(row):
    if row is None:
        return None
    return dict(row)


def hash_password(password: str) -> str:
    return hashlib.sha256(password.encode()).hexdigest()


def generate_token() -> str:
    return secrets.token_hex(32)


def haversine_distance(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    R = 6371
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = math.sin(dlat / 2) ** 2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon / 2) ** 2
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return R * c


async def get_current_user(authorization: Optional[str] = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    token = authorization.split(" ", 1)[1]
    conn = get_db()
    user = conn.execute("SELECT * FROM users WHERE token = ?", (token,)).fetchone()
    conn.close()
    if not user:
        raise HTTPException(status_code=401, detail="Invalid token")
    return row_to_dict(user)


async def get_optional_user(authorization: Optional[str] = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        return None
    token = authorization.split(" ", 1)[1]
    conn = get_db()
    user = conn.execute("SELECT * FROM users WHERE token = ?", (token,)).fetchone()
    conn.close()
    if not user:
        return None
    return row_to_dict(user)


def user_response(user: dict) -> dict:
    return {
        "id": user["id"],
        "email": user["email"],
        "username": user["username"],
        "display_name": user["display_name"],
        "bio": user["bio"],
        "role": user["role"],
        "avatar_url": user["avatar_url"],
        "created_at": user["created_at"],
    }


def get_attendee_count(conn, event_id: int) -> int:
    row = conn.execute(
        "SELECT COUNT(*) as c FROM join_requests WHERE event_id = ? AND status = 'approved'",
        (event_id,),
    ).fetchone()
    return row["c"]


# --- Models ---

class UserRegister(BaseModel):
    email: str = Field(..., min_length=1)
    username: str = Field(..., min_length=1, max_length=50)
    password: str = Field(..., min_length=6)
    display_name: str = ""
    role: str = "attendee"  # "attendee" or "organizer"


class UserLogin(BaseModel):
    email: str
    password: str


class UserUpdate(BaseModel):
    display_name: Optional[str] = None
    bio: Optional[str] = None
    avatar_url: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None


class EventCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    description: str = ""
    location_name: str = ""
    location_address: str = ""
    latitude: float = 0
    longitude: float = 0
    event_date: str
    event_time: str = "18:00"
    category: str = "general"
    capacity: int = Field(default=0, ge=0)
    image_url: str = ""
    is_public: bool = True


class EventUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    location_name: Optional[str] = None
    location_address: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    event_date: Optional[str] = None
    event_time: Optional[str] = None
    category: Optional[str] = None
    capacity: Optional[int] = None
    image_url: Optional[str] = None
    is_public: Optional[bool] = None


class JoinRequestCreate(BaseModel):
    message: str = ""


class JoinRequestAction(BaseModel):
    status: str  # "approved" or "rejected"


class ChatMessageCreate(BaseModel):
    content: str = Field(..., min_length=1, max_length=2000)


# --- Health ---

@app.get("/healthz")
async def healthz():
    return {"status": "ok"}


# --- Auth ---

@app.post("/api/auth/register", status_code=201)
async def register(data: UserRegister):
    conn = get_db()
    existing = conn.execute(
        "SELECT id FROM users WHERE email = ? OR username = ?",
        (data.email, data.username),
    ).fetchone()
    if existing:
        conn.close()
        raise HTTPException(status_code=409, detail="Email or username already taken")

    token = generate_token()
    cursor = conn.execute(
        """INSERT INTO users (email, username, password_hash, display_name, role, token)
           VALUES (?, ?, ?, ?, ?, ?)""",
        (data.email, data.username, hash_password(data.password),
         data.display_name or data.username, data.role, token),
    )
    user_id = cursor.lastrowid
    conn.commit()
    user = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    conn.close()
    u = row_to_dict(user)
    return {"token": token, "user": user_response(u)}


@app.post("/api/auth/login")
async def login(data: UserLogin):
    conn = get_db()
    user = conn.execute("SELECT * FROM users WHERE email = ?", (data.email,)).fetchone()
    if not user:
        conn.close()
        raise HTTPException(status_code=401, detail="Invalid credentials")
    u = row_to_dict(user)
    if u["password_hash"] != hash_password(data.password):
        conn.close()
        raise HTTPException(status_code=401, detail="Invalid credentials")
    token = generate_token()
    conn.execute("UPDATE users SET token = ? WHERE id = ?", (token, u["id"]))
    conn.commit()
    conn.close()
    return {"token": token, "user": user_response(u)}


@app.get("/api/auth/me")
async def get_me(user: dict = Depends(get_current_user)):
    return user_response(user)


@app.put("/api/auth/me")
async def update_me(data: UserUpdate, user: dict = Depends(get_current_user)):
    conn = get_db()
    updates = {}
    for field, value in data.model_dump(exclude_unset=True).items():
        if value is not None:
            updates[field] = value
    if updates:
        set_clause = ", ".join(f"{k} = ?" for k in updates)
        values = list(updates.values()) + [user["id"]]
        conn.execute(f"UPDATE users SET {set_clause} WHERE id = ?", values)
        conn.commit()
    updated = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
    conn.close()
    return user_response(row_to_dict(updated))


@app.post("/api/auth/logout")
async def logout(user: dict = Depends(get_current_user)):
    conn = get_db()
    conn.execute("UPDATE users SET token = NULL WHERE id = ?", (user["id"],))
    conn.commit()
    conn.close()
    return {"message": "Logged out"}


# --- Events CRUD ---

@app.get("/api/events")
async def list_events(
    category: Optional[str] = None,
    upcoming: bool = False,
    lat: Optional[float] = None,
    lng: Optional[float] = None,
    radius_km: float = 50,
    search: Optional[str] = None,
    organizer_id: Optional[int] = None,
):
    conn = get_db()
    query = """SELECT e.*, u.username as organizer_username, u.display_name as organizer_name,
               (SELECT COUNT(*) FROM join_requests jr WHERE jr.event_id = e.id AND jr.status = 'approved') as attendee_count
               FROM events e JOIN users u ON e.organizer_id = u.id"""
    params: list = []
    conditions = []

    if category:
        conditions.append("e.category = ?")
        params.append(category)

    if upcoming:
        conditions.append("e.event_date >= date('now')")

    if search:
        conditions.append("(e.title LIKE ? OR e.description LIKE ? OR e.location_name LIKE ?)")
        params.extend([f"%{search}%", f"%{search}%", f"%{search}%"])

    if organizer_id:
        conditions.append("e.organizer_id = ?")
        params.append(organizer_id)

    if conditions:
        query += " WHERE " + " AND ".join(conditions)

    query += " ORDER BY e.event_date ASC, e.event_time ASC"
    rows = conn.execute(query, params).fetchall()
    conn.close()

    results = [row_to_dict(r) for r in rows]

    if lat is not None and lng is not None:
        for r in results:
            r["distance_km"] = round(haversine_distance(lat, lng, r["latitude"], r["longitude"]), 1)
        results = [r for r in results if r["distance_km"] <= radius_km]
        results.sort(key=lambda x: x["distance_km"])

    return results


@app.post("/api/events", status_code=201)
async def create_event(event: EventCreate, user: dict = Depends(get_current_user)):
    if user["role"] != "organizer":
        raise HTTPException(status_code=403, detail="Only organizers can create events")
    conn = get_db()
    cursor = conn.execute(
        """INSERT INTO events (organizer_id, title, description, location_name, location_address,
           latitude, longitude, event_date, event_time, category, capacity, image_url, is_public)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (user["id"], event.title, event.description, event.location_name,
         event.location_address, event.latitude, event.longitude,
         event.event_date, event.event_time, event.category,
         event.capacity, event.image_url, 1 if event.is_public else 0),
    )
    event_id = cursor.lastrowid
    conn.commit()
    row = conn.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone()
    conn.close()
    return row_to_dict(row)


@app.get("/api/events/{event_id}")
async def get_event(event_id: int, user: Optional[dict] = Depends(get_optional_user)):
    conn = get_db()
    row = conn.execute(
        """SELECT e.*, u.username as organizer_username, u.display_name as organizer_name
           FROM events e JOIN users u ON e.organizer_id = u.id WHERE e.id = ?""",
        (event_id,),
    ).fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Event not found")
    event = row_to_dict(row)

    event["attendee_count"] = get_attendee_count(conn, event_id)

    attendees = conn.execute(
        """SELECT u.id, u.username, u.display_name, u.avatar_url, jr.status, jr.created_at
           FROM join_requests jr JOIN users u ON jr.user_id = u.id
           WHERE jr.event_id = ? AND jr.status = 'approved'
           ORDER BY jr.created_at DESC""",
        (event_id,),
    ).fetchall()
    event["attendees"] = [row_to_dict(a) for a in attendees]

    if user:
        my_request = conn.execute(
            "SELECT * FROM join_requests WHERE event_id = ? AND user_id = ?",
            (event_id, user["id"]),
        ).fetchone()
        event["my_join_status"] = row_to_dict(my_request)["status"] if my_request else None
        event["is_organizer"] = user["id"] == event["organizer_id"]
    else:
        event["my_join_status"] = None
        event["is_organizer"] = False

    conn.close()
    return event


@app.put("/api/events/{event_id}")
async def update_event(event_id: int, event: EventUpdate, user: dict = Depends(get_current_user)):
    conn = get_db()
    existing = conn.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone()
    if not existing:
        conn.close()
        raise HTTPException(status_code=404, detail="Event not found")
    if row_to_dict(existing)["organizer_id"] != user["id"]:
        conn.close()
        raise HTTPException(status_code=403, detail="Not your event")

    updates = {}
    for field, value in event.model_dump(exclude_unset=True).items():
        if value is not None:
            if field == "is_public":
                updates[field] = 1 if value else 0
            else:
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
async def delete_event(event_id: int, user: dict = Depends(get_current_user)):
    conn = get_db()
    existing = conn.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone()
    if not existing:
        conn.close()
        raise HTTPException(status_code=404, detail="Event not found")
    if row_to_dict(existing)["organizer_id"] != user["id"]:
        conn.close()
        raise HTTPException(status_code=403, detail="Not your event")
    conn.execute("DELETE FROM events WHERE id = ?", (event_id,))
    conn.commit()
    conn.close()


# --- Join Requests ---

@app.post("/api/events/{event_id}/join", status_code=201)
async def request_join(event_id: int, data: JoinRequestCreate, user: dict = Depends(get_current_user)):
    conn = get_db()
    event = conn.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone()
    if not event:
        conn.close()
        raise HTTPException(status_code=404, detail="Event not found")

    ev = row_to_dict(event)
    if ev["organizer_id"] == user["id"]:
        conn.close()
        raise HTTPException(status_code=400, detail="Organizers cannot join their own events")

    count = get_attendee_count(conn, event_id)
    if ev["capacity"] > 0 and count >= ev["capacity"]:
        conn.close()
        raise HTTPException(status_code=400, detail="Event is at full capacity")

    try:
        conn.execute(
            "INSERT INTO join_requests (event_id, user_id, status, message) VALUES (?, ?, 'pending', ?)",
            (event_id, user["id"], data.message),
        )
        conn.commit()
    except sqlite3.IntegrityError:
        conn.close()
        raise HTTPException(status_code=409, detail="Already requested to join")

    row = conn.execute(
        "SELECT * FROM join_requests WHERE event_id = ? AND user_id = ?",
        (event_id, user["id"]),
    ).fetchone()
    conn.close()
    return row_to_dict(row)


@app.get("/api/events/{event_id}/join-requests")
async def list_join_requests(event_id: int, user: dict = Depends(get_current_user)):
    conn = get_db()
    event = conn.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone()
    if not event:
        conn.close()
        raise HTTPException(status_code=404, detail="Event not found")
    if row_to_dict(event)["organizer_id"] != user["id"]:
        conn.close()
        raise HTTPException(status_code=403, detail="Only the organizer can view join requests")

    rows = conn.execute(
        """SELECT jr.*, u.username, u.display_name, u.email, u.avatar_url
           FROM join_requests jr JOIN users u ON jr.user_id = u.id
           WHERE jr.event_id = ? ORDER BY jr.created_at DESC""",
        (event_id,),
    ).fetchall()
    conn.close()
    return [row_to_dict(r) for r in rows]


@app.put("/api/events/{event_id}/join-requests/{request_id}")
async def handle_join_request(
    event_id: int, request_id: int, action: JoinRequestAction,
    user: dict = Depends(get_current_user),
):
    conn = get_db()
    event = conn.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone()
    if not event:
        conn.close()
        raise HTTPException(status_code=404, detail="Event not found")
    if row_to_dict(event)["organizer_id"] != user["id"]:
        conn.close()
        raise HTTPException(status_code=403, detail="Only the organizer can manage join requests")

    if action.status not in ("approved", "rejected"):
        conn.close()
        raise HTTPException(status_code=400, detail="Status must be 'approved' or 'rejected'")

    jr = conn.execute("SELECT * FROM join_requests WHERE id = ? AND event_id = ?", (request_id, event_id)).fetchone()
    if not jr:
        conn.close()
        raise HTTPException(status_code=404, detail="Join request not found")

    conn.execute(
        "UPDATE join_requests SET status = ?, updated_at = datetime('now') WHERE id = ?",
        (action.status, request_id),
    )
    conn.commit()
    row = conn.execute("SELECT * FROM join_requests WHERE id = ?", (request_id,)).fetchone()
    conn.close()
    return row_to_dict(row)


# --- Chat ---

@app.get("/api/events/{event_id}/chat")
async def get_chat(event_id: int, user: dict = Depends(get_current_user)):
    conn = get_db()
    event = conn.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone()
    if not event:
        conn.close()
        raise HTTPException(status_code=404, detail="Event not found")

    ev = row_to_dict(event)
    is_organizer = ev["organizer_id"] == user["id"]
    is_attendee = conn.execute(
        "SELECT id FROM join_requests WHERE event_id = ? AND user_id = ? AND status = 'approved'",
        (event_id, user["id"]),
    ).fetchone()

    if not is_organizer and not is_attendee:
        conn.close()
        raise HTTPException(status_code=403, detail="Only approved attendees and organizers can view chat")

    rows = conn.execute(
        """SELECT cm.*, u.username, u.display_name, u.avatar_url
           FROM chat_messages cm JOIN users u ON cm.user_id = u.id
           WHERE cm.event_id = ? ORDER BY cm.created_at ASC""",
        (event_id,),
    ).fetchall()
    conn.close()
    return [row_to_dict(r) for r in rows]


@app.post("/api/events/{event_id}/chat", status_code=201)
async def send_chat(event_id: int, msg: ChatMessageCreate, user: dict = Depends(get_current_user)):
    conn = get_db()
    event = conn.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone()
    if not event:
        conn.close()
        raise HTTPException(status_code=404, detail="Event not found")

    ev = row_to_dict(event)
    is_organizer = ev["organizer_id"] == user["id"]
    is_attendee = conn.execute(
        "SELECT id FROM join_requests WHERE event_id = ? AND user_id = ? AND status = 'approved'",
        (event_id, user["id"]),
    ).fetchone()

    if not is_organizer and not is_attendee:
        conn.close()
        raise HTTPException(status_code=403, detail="Only approved attendees and organizers can chat")

    cursor = conn.execute(
        "INSERT INTO chat_messages (event_id, user_id, content) VALUES (?, ?, ?)",
        (event_id, user["id"], msg.content),
    )
    conn.commit()
    row = conn.execute(
        """SELECT cm.*, u.username, u.display_name, u.avatar_url
           FROM chat_messages cm JOIN users u ON cm.user_id = u.id
           WHERE cm.id = ?""",
        (cursor.lastrowid,),
    ).fetchone()
    conn.close()
    return row_to_dict(row)


# --- My Events (for attendees) ---

@app.get("/api/my/events")
async def my_events(user: dict = Depends(get_current_user)):
    conn = get_db()
    rows = conn.execute(
        """SELECT e.*, u.username as organizer_username, u.display_name as organizer_name,
           jr.status as join_status,
           (SELECT COUNT(*) FROM join_requests jr2 WHERE jr2.event_id = e.id AND jr2.status = 'approved') as attendee_count
           FROM join_requests jr
           JOIN events e ON jr.event_id = e.id
           JOIN users u ON e.organizer_id = u.id
           WHERE jr.user_id = ?
           ORDER BY e.event_date ASC""",
        (user["id"],),
    ).fetchall()
    conn.close()
    return [row_to_dict(r) for r in rows]


# --- Organizer Dashboard ---

@app.get("/api/organizer/events")
async def organizer_events(user: dict = Depends(get_current_user)):
    if user["role"] != "organizer":
        raise HTTPException(status_code=403, detail="Not an organizer")
    conn = get_db()
    rows = conn.execute(
        """SELECT e.*,
           (SELECT COUNT(*) FROM join_requests jr WHERE jr.event_id = e.id AND jr.status = 'approved') as attendee_count,
           (SELECT COUNT(*) FROM join_requests jr WHERE jr.event_id = e.id AND jr.status = 'pending') as pending_requests
           FROM events e WHERE e.organizer_id = ?
           ORDER BY e.event_date ASC""",
        (user["id"],),
    ).fetchall()
    conn.close()
    return [row_to_dict(r) for r in rows]


# --- Stats ---

@app.get("/api/stats")
async def get_stats():
    conn = get_db()
    total_events = conn.execute("SELECT COUNT(*) as c FROM events").fetchone()["c"]
    upcoming_events = conn.execute(
        "SELECT COUNT(*) as c FROM events WHERE event_date >= date('now')"
    ).fetchone()["c"]
    total_users = conn.execute("SELECT COUNT(*) as c FROM users").fetchone()["c"]
    total_join_requests = conn.execute(
        "SELECT COUNT(*) as c FROM join_requests WHERE status = 'approved'"
    ).fetchone()["c"]
    categories = conn.execute(
        "SELECT category, COUNT(*) as count FROM events GROUP BY category ORDER BY count DESC"
    ).fetchall()
    conn.close()
    return {
        "total_events": total_events,
        "upcoming_events": upcoming_events,
        "total_users": total_users,
        "total_attendees": total_join_requests,
        "categories": [row_to_dict(r) for r in categories],
    }
