import { useState, useEffect, useCallback, useRef } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useNavigate, Link } from 'react-router-dom'
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import './App.css'
import {
  Calendar, MapPin, Users, Plus, Trash2, Clock, X,
  LogOut, Send, Search, CheckCircle, XCircle, MessageCircle,
  LayoutDashboard, Globe, User, Shield
} from 'lucide-react'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
delete (L.Icon.Default.prototype as any)._getIconUrl
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
})

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

interface UserData {
  id: number; email: string; username: string; display_name: string
  bio: string; role: string; avatar_url: string; created_at: string
}

interface EventData {
  id: number; organizer_id: number; title: string; description: string
  location_name: string; location_address: string; latitude: number; longitude: number
  event_date: string; event_time: string; category: string; capacity: number
  image_url: string; is_public: number; created_at: string; updated_at: string
  organizer_username?: string; organizer_name?: string; attendee_count?: number
  pending_requests?: number; my_join_status?: string | null; is_organizer?: boolean
  attendees?: Attendee[]; distance_km?: number; join_status?: string
}

interface Attendee {
  id: number; username: string; display_name: string; avatar_url: string
  status: string; created_at: string
}

interface JoinRequest {
  id: number; event_id: number; user_id: number; status: string; message: string
  username: string; display_name: string; email: string; avatar_url: string; created_at: string
}

interface ChatMessage {
  id: number; event_id: number; user_id: number; content: string
  username: string; display_name: string; avatar_url: string; created_at: string
}

const CATEGORIES = ['general', 'music', 'tech', 'sports', 'food', 'art', 'networking', 'workshop']
const CATEGORY_COLORS: Record<string, string> = {
  general: 'bg-gray-100 text-gray-700', music: 'bg-purple-100 text-purple-700',
  tech: 'bg-blue-100 text-blue-700', sports: 'bg-green-100 text-green-700',
  food: 'bg-orange-100 text-orange-700', art: 'bg-pink-100 text-pink-700',
  networking: 'bg-cyan-100 text-cyan-700', workshop: 'bg-yellow-100 text-yellow-700',
}

function apiFetch(path: string, options: RequestInit = {}) {
  const token = localStorage.getItem('token')
  const headers: Record<string, string> = { ...(options.headers as Record<string, string> || {}) }
  if (token) headers['Authorization'] = `Bearer ${token}`
  if (options.body) headers['Content-Type'] = 'application/json'
  return fetch(`${API_URL}${path}`, { ...options, headers })
}

function formatDate(dateStr: string) {
  const d = new Date(dateStr + 'T00:00:00')
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
}

function LoginPage({ onAuth }: { onAuth: (user: UserData) => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const navigate = useNavigate()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    const res = await apiFetch('/api/auth/login', {
      method: 'POST', body: JSON.stringify({ email, password }),
    })
    if (res.ok) {
      const data = await res.json()
      localStorage.setItem('token', data.token)
      onAuth(data.user)
      navigate(data.user.role === 'organizer' ? '/organizer' : '/feed')
    } else {
      const err = await res.json()
      setError(err.detail || 'Login failed')
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 to-purple-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-lg w-full max-w-md p-8">
        <div className="flex items-center gap-2 mb-6 justify-center">
          <Calendar className="w-8 h-8 text-indigo-600" />
          <h1 className="text-2xl font-bold text-gray-900">Event App</h1>
        </div>
        <h2 className="text-lg font-semibold text-center mb-6">Sign In</h2>
        {error && <div className="bg-red-50 text-red-600 text-sm p-3 rounded-lg mb-4">{error}</div>}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
            <input type="email" required value={email} onChange={e => setEmail(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
            <input type="password" required value={password} onChange={e => setPassword(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500" />
          </div>
          <button type="submit" className="w-full bg-indigo-600 text-white py-2.5 rounded-lg hover:bg-indigo-700 font-medium text-sm">
            Sign In
          </button>
        </form>
        <p className="text-sm text-center mt-4 text-gray-500">
          Don&apos;t have an account? <Link to="/register" className="text-indigo-600 hover:underline font-medium">Sign Up</Link>
        </p>
      </div>
    </div>
  )
}

function RegisterPage({ onAuth }: { onAuth: (user: UserData) => void }) {
  const [form, setForm] = useState({ email: '', username: '', password: '', display_name: '', role: 'attendee' })
  const [error, setError] = useState('')
  const navigate = useNavigate()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    const res = await apiFetch('/api/auth/register', {
      method: 'POST', body: JSON.stringify(form),
    })
    if (res.ok) {
      const data = await res.json()
      localStorage.setItem('token', data.token)
      onAuth(data.user)
      navigate(data.user.role === 'organizer' ? '/organizer' : '/feed')
    } else {
      const err = await res.json()
      setError(err.detail || 'Registration failed')
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 to-purple-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-lg w-full max-w-md p-8">
        <div className="flex items-center gap-2 mb-6 justify-center">
          <Calendar className="w-8 h-8 text-indigo-600" />
          <h1 className="text-2xl font-bold text-gray-900">Event App</h1>
        </div>
        <h2 className="text-lg font-semibold text-center mb-6">Create Account</h2>
        {error && <div className="bg-red-50 text-red-600 text-sm p-3 rounded-lg mb-4">{error}</div>}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
            <input type="email" required value={form.email} onChange={e => setForm({ ...form, email: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Username</label>
            <input type="text" required value={form.username} onChange={e => setForm({ ...form, username: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Display Name</label>
            <input type="text" value={form.display_name} onChange={e => setForm({ ...form, display_name: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
            <input type="password" required minLength={6} value={form.password} onChange={e => setForm({ ...form, password: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">I want to</label>
            <div className="grid grid-cols-2 gap-3">
              <button type="button" onClick={() => setForm({ ...form, role: 'attendee' })}
                className={`p-3 rounded-lg border-2 text-sm font-medium transition-all ${form.role === 'attendee' ? 'border-indigo-600 bg-indigo-50 text-indigo-700' : 'border-gray-200 text-gray-600 hover:border-gray-300'}`}>
                <User className="w-5 h-5 mx-auto mb-1" />
                Join Events
              </button>
              <button type="button" onClick={() => setForm({ ...form, role: 'organizer' })}
                className={`p-3 rounded-lg border-2 text-sm font-medium transition-all ${form.role === 'organizer' ? 'border-indigo-600 bg-indigo-50 text-indigo-700' : 'border-gray-200 text-gray-600 hover:border-gray-300'}`}>
                <Shield className="w-5 h-5 mx-auto mb-1" />
                Organize Events
              </button>
            </div>
          </div>
          <button type="submit" className="w-full bg-indigo-600 text-white py-2.5 rounded-lg hover:bg-indigo-700 font-medium text-sm">
            Create Account
          </button>
        </form>
        <p className="text-sm text-center mt-4 text-gray-500">
          Already have an account? <Link to="/login" className="text-indigo-600 hover:underline font-medium">Sign In</Link>
        </p>
      </div>
    </div>
  )
}

function Navbar({ user, onLogout }: { user: UserData; onLogout: () => void }) {
  const navigate = useNavigate()
  return (
    <header className="bg-white border-b border-gray-200 sticky top-0 z-50">
      <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2">
          <Calendar className="w-6 h-6 text-indigo-600" />
          <span className="text-lg font-bold text-gray-900">Event App</span>
        </Link>
        <nav className="flex items-center gap-4">
          <Link to="/feed" className="flex items-center gap-1 text-sm text-gray-600 hover:text-indigo-600">
            <Globe className="w-4 h-4" /> Discover
          </Link>
          <Link to="/map" className="flex items-center gap-1 text-sm text-gray-600 hover:text-indigo-600">
            <MapPin className="w-4 h-4" /> Map
          </Link>
          {user.role === 'organizer' && (
            <Link to="/organizer" className="flex items-center gap-1 text-sm text-gray-600 hover:text-indigo-600">
              <LayoutDashboard className="w-4 h-4" /> Dashboard
            </Link>
          )}
          <Link to="/my-events" className="flex items-center gap-1 text-sm text-gray-600 hover:text-indigo-600">
            <Calendar className="w-4 h-4" /> My Events
          </Link>
          <div className="flex items-center gap-2 ml-2 pl-4 border-l border-gray-200">
            <span className="text-sm font-medium text-gray-700">{user.display_name || user.username}</span>
            <span className={`text-xs px-1.5 py-0.5 rounded-full ${user.role === 'organizer' ? 'bg-indigo-100 text-indigo-700' : 'bg-green-100 text-green-700'}`}>
              {user.role}
            </span>
            <button onClick={() => { onLogout(); navigate('/login') }} className="text-gray-400 hover:text-red-500 ml-1">
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </nav>
      </div>
    </header>
  )
}

function EventFeed() {
  const [events, setEvents] = useState<EventData[]>([])
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [loading, setLoading] = useState(true)

  const fetchEvents = useCallback(async () => {
    const params = new URLSearchParams()
    params.set('upcoming', 'true')
    if (category) params.set('category', category)
    if (search) params.set('search', search)
    const res = await apiFetch(`/api/events?${params}`)
    if (res.ok) setEvents(await res.json())
    setLoading(false)
  }, [category, search])

  useEffect(() => { fetchEvents() }, [fetchEvents])

  return (
    <div className="max-w-3xl mx-auto px-4 py-6">
      <h2 className="text-xl font-bold text-gray-900 mb-4">Discover Events</h2>
      <div className="flex gap-3 mb-6">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" />
          <input type="text" placeholder="Search events..." value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm" />
        </div>
        <select value={category} onChange={e => setCategory(e.target.value)}
          className="border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white">
          <option value="">All</option>
          {CATEGORIES.map(c => <option key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</option>)}
        </select>
      </div>
      {loading ? <p className="text-gray-400 text-center py-12">Loading...</p> :
        events.length === 0 ? (
          <div className="text-center py-12">
            <Calendar className="w-12 h-12 text-gray-300 mx-auto mb-3" />
            <p className="text-gray-500">No upcoming events found</p>
          </div>
        ) : (
          <div className="space-y-3">
            {events.map(ev => (
              <Link key={ev.id} to={`/events/${ev.id}`}
                className="block bg-white rounded-xl border border-gray-200 p-4 hover:border-indigo-300 hover:shadow-sm transition-all">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <h3 className="font-semibold text-gray-900">{ev.title}</h3>
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${CATEGORY_COLORS[ev.category] || CATEGORY_COLORS.general}`}>
                    {ev.category}
                  </span>
                </div>
                {ev.description && <p className="text-sm text-gray-500 mb-2 line-clamp-2">{ev.description}</p>}
                <div className="flex items-center gap-4 text-xs text-gray-400 flex-wrap">
                  <span className="flex items-center gap-1"><Calendar className="w-3 h-3" />{formatDate(ev.event_date)}</span>
                  <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{ev.event_time}</span>
                  {ev.location_name && <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{ev.location_name}</span>}
                  <span className="flex items-center gap-1"><Users className="w-3 h-3" />{ev.attendee_count || 0}{ev.capacity > 0 ? `/${ev.capacity}` : ''}</span>
                  {ev.organizer_name && <span className="flex items-center gap-1"><User className="w-3 h-3" />by {ev.organizer_name}</span>}
                </div>
              </Link>
            ))}
          </div>
        )}
    </div>
  )
}

function EventDetail({ user }: { user: UserData }) {
  const [event, setEvent] = useState<EventData | null>(null)
  const [showChat, setShowChat] = useState(false)
  const [joinMsg, setJoinMsg] = useState('')
  const eventId = parseInt(window.location.pathname.split('/').pop() || '0')

  const fetchEvent = useCallback(async () => {
    const res = await apiFetch(`/api/events/${eventId}`)
    if (res.ok) setEvent(await res.json())
  }, [eventId])

  useEffect(() => { fetchEvent() }, [fetchEvent])

  const handleJoin = async () => {
    const res = await apiFetch(`/api/events/${eventId}/join`, {
      method: 'POST', body: JSON.stringify({ message: joinMsg }),
    })
    if (res.ok) { setJoinMsg(''); fetchEvent() }
    else { const err = await res.json(); alert(err.detail) }
  }

  if (!event) return <div className="text-center py-12 text-gray-400">Loading...</div>

  const canChat = event.is_organizer || event.my_join_status === 'approved'

  return (
    <div className="max-w-3xl mx-auto px-4 py-6">
      <Link to="/feed" className="text-sm text-indigo-600 hover:underline mb-4 inline-block">&larr; Back to events</Link>
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="p-6">
          <div className="flex items-start justify-between mb-4">
            <div>
              <h1 className="text-2xl font-bold text-gray-900 mb-2">{event.title}</h1>
              <span className={`text-xs px-2 py-1 rounded-full font-medium ${CATEGORY_COLORS[event.category] || CATEGORY_COLORS.general}`}>
                {event.category}
              </span>
            </div>
            {event.is_organizer && (
              <span className="text-xs bg-indigo-100 text-indigo-700 px-2 py-1 rounded-full font-medium">Your Event</span>
            )}
          </div>
          {event.description && <p className="text-gray-600 mb-4">{event.description}</p>}
          <div className="grid grid-cols-2 gap-4 mb-4">
            <div className="flex items-center gap-2 text-sm text-gray-500">
              <Calendar className="w-4 h-4 text-indigo-500" /><span>{formatDate(event.event_date)}</span>
            </div>
            <div className="flex items-center gap-2 text-sm text-gray-500">
              <Clock className="w-4 h-4 text-indigo-500" /><span>{event.event_time}</span>
            </div>
            {event.location_name && (
              <div className="flex items-center gap-2 text-sm text-gray-500">
                <MapPin className="w-4 h-4 text-indigo-500" /><span>{event.location_name}</span>
              </div>
            )}
            <div className="flex items-center gap-2 text-sm text-gray-500">
              <Users className="w-4 h-4 text-indigo-500" />
              <span>{event.attendee_count || 0} attendees{event.capacity > 0 ? ` / ${event.capacity}` : ''}</span>
            </div>
          </div>
          {event.organizer_name && (
            <p className="text-sm text-gray-400 mb-4">Organized by <span className="font-medium text-gray-600">{event.organizer_name}</span></p>
          )}
          {event.latitude !== 0 && event.longitude !== 0 && (
            <div className="rounded-lg overflow-hidden mb-4 h-48">
              <MapContainer center={[event.latitude, event.longitude]} zoom={14} style={{ height: '100%', width: '100%' }} scrollWheelZoom={false}>
                <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='&copy; OpenStreetMap' />
                <Marker position={[event.latitude, event.longitude]}>
                  <Popup>{event.location_name || event.title}</Popup>
                </Marker>
              </MapContainer>
            </div>
          )}
          {!event.is_organizer && (
            <div className="border-t border-gray-200 pt-4 mb-4">
              {event.my_join_status === null ? (
                <div className="space-y-2">
                  <textarea placeholder="Optional message to the organizer..." value={joinMsg}
                    onChange={e => setJoinMsg(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" rows={2} />
                  <button onClick={handleJoin}
                    className="bg-indigo-600 text-white px-6 py-2 rounded-lg hover:bg-indigo-700 text-sm font-medium">
                    Request to Join
                  </button>
                </div>
              ) : event.my_join_status === 'pending' ? (
                <div className="flex items-center gap-2 text-yellow-600 bg-yellow-50 p-3 rounded-lg">
                  <Clock className="w-5 h-5" /><span className="text-sm font-medium">Your join request is pending</span>
                </div>
              ) : event.my_join_status === 'approved' ? (
                <div className="flex items-center gap-2 text-green-600 bg-green-50 p-3 rounded-lg">
                  <CheckCircle className="w-5 h-5" /><span className="text-sm font-medium">You are attending this event!</span>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-red-600 bg-red-50 p-3 rounded-lg">
                  <XCircle className="w-5 h-5" /><span className="text-sm font-medium">Your request was declined</span>
                </div>
              )}
            </div>
          )}
          {event.attendees && event.attendees.length > 0 && (
            <div className="border-t border-gray-200 pt-4 mb-4">
              <h3 className="font-medium text-gray-900 mb-3">Attendees ({event.attendees.length})</h3>
              <div className="flex flex-wrap gap-2">
                {event.attendees.map(a => (
                  <span key={a.id} className="bg-gray-100 text-gray-700 text-xs px-3 py-1.5 rounded-full font-medium">
                    {a.display_name || a.username}
                  </span>
                ))}
              </div>
            </div>
          )}
          {canChat && (
            <div className="border-t border-gray-200 pt-4">
              <button onClick={() => setShowChat(!showChat)}
                className="flex items-center gap-2 text-sm text-indigo-600 hover:text-indigo-800 font-medium">
                <MessageCircle className="w-4 h-4" />
                {showChat ? 'Hide Chat' : 'Open Event Chat'}
              </button>
              {showChat && <EventChat eventId={eventId} user={user} />}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function EventChat({ eventId, user }: { eventId: number; user: UserData }) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [newMsg, setNewMsg] = useState('')
  const bottomRef = useRef<HTMLDivElement>(null)

  const fetchMessages = useCallback(async () => {
    const res = await apiFetch(`/api/events/${eventId}/chat`)
    if (res.ok) setMessages(await res.json())
  }, [eventId])

  useEffect(() => { fetchMessages(); const i = setInterval(fetchMessages, 5000); return () => clearInterval(i) }, [fetchMessages])
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages])

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newMsg.trim()) return
    await apiFetch(`/api/events/${eventId}/chat`, {
      method: 'POST', body: JSON.stringify({ content: newMsg }),
    })
    setNewMsg('')
    fetchMessages()
  }

  return (
    <div className="mt-4 border border-gray-200 rounded-lg">
      <div className="h-64 overflow-y-auto p-3 space-y-3 bg-gray-50">
        {messages.length === 0 ? (
          <p className="text-gray-400 text-sm text-center py-8">No messages yet. Start the conversation!</p>
        ) : messages.map(msg => (
          <div key={msg.id} className={`flex ${msg.user_id === user.id ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-xs rounded-lg px-3 py-2 ${msg.user_id === user.id ? 'bg-indigo-600 text-white' : 'bg-white border border-gray-200'}`}>
              <p className={`text-xs font-medium mb-0.5 ${msg.user_id === user.id ? 'text-indigo-200' : 'text-gray-500'}`}>
                {msg.display_name || msg.username}
              </p>
              <p className="text-sm">{msg.content}</p>
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>
      <form onSubmit={handleSend} className="flex border-t border-gray-200">
        <input type="text" value={newMsg} onChange={e => setNewMsg(e.target.value)}
          placeholder="Type a message..." className="flex-1 px-3 py-2 text-sm border-0 focus:ring-0" />
        <button type="submit" className="px-4 text-indigo-600 hover:text-indigo-800">
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  )
}

function MapView() {
  const [events, setEvents] = useState<EventData[]>([])

  useEffect(() => {
    const fetchEvents = async () => {
      const res = await apiFetch('/api/events?upcoming=true')
      if (res.ok) {
        const data = await res.json()
        setEvents(data.filter((e: EventData) => e.latitude !== 0 || e.longitude !== 0))
      }
    }
    fetchEvents()
  }, [])

  return (
    <div style={{ height: 'calc(100vh - 57px)' }}>
      <MapContainer center={[40.7128, -74.006]} zoom={3} style={{ height: '100%', width: '100%' }}>
        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='&copy; OpenStreetMap' />
        {events.map(ev => (
          <Marker key={ev.id} position={[ev.latitude, ev.longitude]}>
            <Popup>
              <div className="text-sm">
                <p className="font-semibold">{ev.title}</p>
                <p className="text-gray-500">{formatDate(ev.event_date)} at {ev.event_time}</p>
                {ev.location_name && <p className="text-gray-500">{ev.location_name}</p>}
                <a href={`/events/${ev.id}`} className="text-indigo-600 hover:underline text-xs mt-1 inline-block">View details</a>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  )
}

function MyEvents() {
  const [events, setEvents] = useState<EventData[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const f = async () => {
      const res = await apiFetch('/api/my/events')
      if (res.ok) setEvents(await res.json())
      setLoading(false)
    }
    f()
  }, [])

  return (
    <div className="max-w-3xl mx-auto px-4 py-6">
      <h2 className="text-xl font-bold text-gray-900 mb-4">My Events</h2>
      {loading ? <p className="text-gray-400 text-center py-12">Loading...</p> :
        events.length === 0 ? (
          <div className="text-center py-12">
            <Calendar className="w-12 h-12 text-gray-300 mx-auto mb-3" />
            <p className="text-gray-500 mb-2">You have not joined any events yet</p>
            <Link to="/feed" className="text-indigo-600 hover:underline text-sm font-medium">Discover events</Link>
          </div>
        ) : (
          <div className="space-y-3">
            {events.map(ev => (
              <Link key={ev.id} to={`/events/${ev.id}`}
                className="block bg-white rounded-xl border border-gray-200 p-4 hover:border-indigo-300 transition-all">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold text-gray-900">{ev.title}</h3>
                    <p className="text-sm text-gray-400">{formatDate(ev.event_date)} at {ev.event_time}</p>
                  </div>
                  <span className={`text-xs px-2 py-1 rounded-full font-medium ${ev.join_status === 'approved' ? 'bg-green-100 text-green-700' : ev.join_status === 'pending' ? 'bg-yellow-100 text-yellow-700' : 'bg-red-100 text-red-700'}`}>{ev.join_status}</span>
                </div>
              </Link>
            ))}
          </div>
        )}
    </div>
  )
}

function OrganizerDashboard() {
  const [events, setEvents] = useState<EventData[]>([])
  const [showCreate, setShowCreate] = useState(false)
  const [selectedEventId, setSelectedEventId] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)

  const fetchEvents = useCallback(async () => {
    const res = await apiFetch('/api/organizer/events')
    if (res.ok) setEvents(await res.json())
    setLoading(false)
  }, [])

  useEffect(() => { fetchEvents() }, [fetchEvents])

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this event?')) return
    await apiFetch(`/api/events/${id}`, { method: 'DELETE' })
    fetchEvents()
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold text-gray-900">Organizer Dashboard</h2>
        <button onClick={() => setShowCreate(true)}
          className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 text-sm font-medium">
          <Plus className="w-4 h-4" /> New Event
        </button>
      </div>
      {loading ? <p className="text-gray-400 text-center py-12">Loading...</p> :
        events.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-xl border border-gray-200">
            <Calendar className="w-12 h-12 text-gray-300 mx-auto mb-3" />
            <p className="text-gray-500 mb-2">No events created yet</p>
            <button onClick={() => setShowCreate(true)} className="text-indigo-600 text-sm font-medium hover:underline">
              Create your first event
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {events.map(ev => (
              <div key={ev.id} className="bg-white rounded-xl border border-gray-200 p-4">
                <div className="flex items-start justify-between">
                  <Link to={`/events/${ev.id}`} className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <h3 className="font-semibold text-gray-900">{ev.title}</h3>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${CATEGORY_COLORS[ev.category] || CATEGORY_COLORS.general}`}>
                        {ev.category}
                      </span>
                    </div>
                    <div className="flex items-center gap-4 text-xs text-gray-400 flex-wrap">
                      <span className="flex items-center gap-1"><Calendar className="w-3 h-3" />{formatDate(ev.event_date)}</span>
                      <span className="flex items-center gap-1"><Users className="w-3 h-3" />{ev.attendee_count || 0} attendees</span>
                      {(ev.pending_requests || 0) > 0 && (
                        <span className="flex items-center gap-1 text-orange-500 font-medium">
                          {ev.pending_requests} pending requests
                        </span>
                      )}
                    </div>
                  </Link>
                  <div className="flex gap-2 ml-4">
                    <button onClick={() => setSelectedEventId(selectedEventId === ev.id ? null : ev.id)}
                      className="text-xs bg-indigo-50 text-indigo-600 px-3 py-1.5 rounded-lg hover:bg-indigo-100 font-medium">
                      Manage Requests
                    </button>
                    <button onClick={() => handleDelete(ev.id)} className="text-gray-400 hover:text-red-500">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                {selectedEventId === ev.id && <JoinRequestManager eventId={ev.id} onUpdate={fetchEvents} />}
              </div>
            ))}
          </div>
        )}
      {showCreate && <CreateEventModal onClose={() => setShowCreate(false)} onCreated={fetchEvents} />}
    </div>
  )
}

function JoinRequestManager({ eventId, onUpdate }: { eventId: number; onUpdate: () => void }) {
  const [requests, setRequests] = useState<JoinRequest[]>([])

  const fetchRequests = useCallback(async () => {
    const res = await apiFetch(`/api/events/${eventId}/join-requests`)
    if (res.ok) setRequests(await res.json())
  }, [eventId])

  useEffect(() => { fetchRequests() }, [fetchRequests])

  const handleAction = async (requestId: number, status: string) => {
    await apiFetch(`/api/events/${eventId}/join-requests/${requestId}`, {
      method: 'PUT', body: JSON.stringify({ status }),
    })
    fetchRequests()
    onUpdate()
  }

  return (
    <div className="mt-4 pt-4 border-t border-gray-100">
      <h4 className="text-sm font-medium text-gray-700 mb-3">Join Requests</h4>
      {requests.length === 0 ? (
        <p className="text-sm text-gray-400">No join requests</p>
      ) : (
        <div className="space-y-2">
          {requests.map(req => (
            <div key={req.id} className="flex items-center justify-between bg-gray-50 rounded-lg px-3 py-2">
              <div>
                <span className="text-sm font-medium text-gray-700">{req.display_name || req.username}</span>
                <span className="text-xs text-gray-400 ml-2">{req.email}</span>
                {req.message && <p className="text-xs text-gray-500 mt-0.5">&quot;{req.message}&quot;</p>}
              </div>
              <div className="flex items-center gap-2">
                {req.status === 'pending' ? (
                  <>
                    <button onClick={() => handleAction(req.id, 'approved')}
                      className="text-green-600 hover:text-green-800"><CheckCircle className="w-5 h-5" /></button>
                    <button onClick={() => handleAction(req.id, 'rejected')}
                      className="text-red-500 hover:text-red-700"><XCircle className="w-5 h-5" /></button>
                  </>
                ) : (
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${req.status === 'approved' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>{req.status}</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function CreateEventModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState({
    title: '', description: '', location_name: '', location_address: '',
    latitude: 0, longitude: 0, event_date: '', event_time: '18:00',
    category: 'general', capacity: 0, image_url: '', is_public: true,
  })
  const [error, setError] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    const res = await apiFetch('/api/events', {
      method: 'POST', body: JSON.stringify(form),
    })
    if (res.ok) { onCreated(); onClose() }
    else { const err = await res.json(); setError(err.detail || 'Failed to create event') }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold">Create Event</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
        </div>
        {error && <div className="mx-4 mt-4 bg-red-50 text-red-600 text-sm p-3 rounded-lg">{error}</div>}
        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Title *</label>
            <input type="text" required value={form.title} onChange={e => setForm({ ...form, title: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" placeholder="Event title" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" rows={3} placeholder="What is this event about?" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Date *</label>
              <input type="date" required value={form.event_date} onChange={e => setForm({ ...form, event_date: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Time</label>
              <input type="time" value={form.event_time} onChange={e => setForm({ ...form, event_time: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Venue Name</label>
            <input type="text" value={form.location_name} onChange={e => setForm({ ...form, location_name: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" placeholder="e.g. Central Park" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Address</label>
            <input type="text" value={form.location_address} onChange={e => setForm({ ...form, location_address: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" placeholder="Full address" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Latitude</label>
              <input type="number" step="any" value={form.latitude} onChange={e => setForm({ ...form, latitude: parseFloat(e.target.value) || 0 })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Longitude</label>
              <input type="number" step="any" value={form.longitude} onChange={e => setForm({ ...form, longitude: parseFloat(e.target.value) || 0 })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
              <select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm">
                {CATEGORIES.map(c => <option key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Capacity (0 = unlimited)</label>
              <input type="number" min={0} value={form.capacity} onChange={e => setForm({ ...form, capacity: parseInt(e.target.value) || 0 })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
            </div>
          </div>
          <button type="submit" className="w-full bg-indigo-600 text-white py-2.5 rounded-lg hover:bg-indigo-700 font-medium text-sm">
            Create Event
          </button>
        </form>
      </div>
    </div>
  )
}

function AppRoutes() {
  const [user, setUser] = useState<UserData | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const token = localStorage.getItem('token')
    if (!token) { setLoading(false); return }
    apiFetch('/api/auth/me').then(async res => {
      if (res.ok) setUser(await res.json())
      else localStorage.removeItem('token')
      setLoading(false)
    }).catch(() => setLoading(false))
  }, [])

  const handleAuth = (u: UserData) => setUser(u)
  const handleLogout = () => { localStorage.removeItem('token'); setUser(null) }

  if (loading) return <div className="min-h-screen flex items-center justify-center text-gray-400">Loading...</div>

  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage onAuth={handleAuth} />} />
        <Route path="/register" element={<RegisterPage onAuth={handleAuth} />} />
        <Route path="*" element={<Navigate to="/login" />} />
      </Routes>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar user={user} onLogout={handleLogout} />
      <Routes>
        <Route path="/feed" element={<EventFeed />} />
        <Route path="/map" element={<MapView />} />
        <Route path="/my-events" element={<MyEvents />} />
        <Route path="/events/:id" element={<EventDetail user={user} />} />
        {user.role === 'organizer' && <Route path="/organizer" element={<OrganizerDashboard />} />}
        <Route path="*" element={<Navigate to={user.role === 'organizer' ? '/organizer' : '/feed'} />} />
      </Routes>
    </div>
  )
}

function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  )
}

export default App
