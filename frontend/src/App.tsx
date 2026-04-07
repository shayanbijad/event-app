import { useState, useEffect, useCallback } from 'react'
import './App.css'
import { Calendar, MapPin, Users, Plus, Trash2, Clock, Tag, ChevronRight, X, UserPlus } from 'lucide-react'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

interface Event {
  id: number
  title: string
  description: string
  location: string
  event_date: string
  event_time: string
  category: string
  capacity: number
  attendees: number
  created_at: string
  updated_at: string
  rsvps?: RSVP[]
}

interface RSVP {
  id: number
  event_id: number
  name: string
  email: string
  status: string
  created_at: string
}

interface Stats {
  total_events: number
  upcoming_events: number
  total_rsvps: number
  categories: { category: string; count: number }[]
}

const CATEGORIES = ['general', 'music', 'tech', 'sports', 'food', 'art', 'networking', 'workshop']

const CATEGORY_COLORS: Record<string, string> = {
  general: 'bg-gray-100 text-gray-700',
  music: 'bg-purple-100 text-purple-700',
  tech: 'bg-blue-100 text-blue-700',
  sports: 'bg-green-100 text-green-700',
  food: 'bg-orange-100 text-orange-700',
  art: 'bg-pink-100 text-pink-700',
  networking: 'bg-cyan-100 text-cyan-700',
  workshop: 'bg-yellow-100 text-yellow-700',
}

function App() {
  const [events, setEvents] = useState<Event[]>([])
  const [stats, setStats] = useState<Stats | null>(null)
  const [selectedEvent, setSelectedEvent] = useState<Event | null>(null)
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [showRsvpForm, setShowRsvpForm] = useState(false)
  const [filterCategory, setFilterCategory] = useState('')
  const [showUpcoming, setShowUpcoming] = useState(false)
  const [loading, setLoading] = useState(true)

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    location: '',
    event_date: '',
    event_time: '18:00',
    category: 'general',
    capacity: 0,
  })

  const [rsvpData, setRsvpData] = useState({ name: '', email: '' })

  const fetchEvents = useCallback(async () => {
    try {
      const params = new URLSearchParams()
      if (filterCategory) params.set('category', filterCategory)
      if (showUpcoming) params.set('upcoming', 'true')
      const res = await fetch(`${API_URL}/api/events?${params}`)
      const data = await res.json()
      setEvents(data)
    } catch (err) {
      console.error('Failed to fetch events:', err)
    } finally {
      setLoading(false)
    }
  }, [filterCategory, showUpcoming])

  const fetchStats = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/api/stats`)
      const data = await res.json()
      setStats(data)
    } catch (err) {
      console.error('Failed to fetch stats:', err)
    }
  }, [])

  useEffect(() => {
    fetchEvents()
    fetchStats()
  }, [fetchEvents, fetchStats])

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const res = await fetch(`${API_URL}/api/events`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      })
      if (res.ok) {
        setShowCreateForm(false)
        setFormData({ title: '', description: '', location: '', event_date: '', event_time: '18:00', category: 'general', capacity: 0 })
        fetchEvents()
        fetchStats()
      }
    } catch (err) {
      console.error('Failed to create event:', err)
    }
  }

  const handleDeleteEvent = async (eventId: number) => {
    try {
      await fetch(`${API_URL}/api/events/${eventId}`, { method: 'DELETE' })
      setSelectedEvent(null)
      fetchEvents()
      fetchStats()
    } catch (err) {
      console.error('Failed to delete event:', err)
    }
  }

  const handleViewEvent = async (eventId: number) => {
    try {
      const res = await fetch(`${API_URL}/api/events/${eventId}`)
      const data = await res.json()
      setSelectedEvent(data)
    } catch (err) {
      console.error('Failed to fetch event:', err)
    }
  }

  const handleRsvp = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedEvent) return
    try {
      const res = await fetch(`${API_URL}/api/events/${selectedEvent.id}/rsvp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(rsvpData),
      })
      if (res.ok) {
        setShowRsvpForm(false)
        setRsvpData({ name: '', email: '' })
        handleViewEvent(selectedEvent.id)
        fetchEvents()
        fetchStats()
      } else {
        const err = await res.json()
        alert(err.detail || 'Failed to RSVP')
      }
    } catch (err) {
      console.error('Failed to RSVP:', err)
    }
  }

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr + 'T00:00:00')
    return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Calendar className="w-6 h-6 text-indigo-600" />
            <h1 className="text-xl font-bold text-gray-900">Event App</h1>
          </div>
          <button
            onClick={() => setShowCreateForm(true)}
            className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 transition-colors text-sm font-medium"
          >
            <Plus className="w-4 h-4" />
            New Event
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6">
        {/* Stats */}
        {stats && (
          <div className="grid grid-cols-3 gap-4 mb-6">
            <div className="bg-white rounded-lg border border-gray-200 p-4">
              <p className="text-sm text-gray-500">Total Events</p>
              <p className="text-2xl font-bold text-gray-900">{stats.total_events}</p>
            </div>
            <div className="bg-white rounded-lg border border-gray-200 p-4">
              <p className="text-sm text-gray-500">Upcoming</p>
              <p className="text-2xl font-bold text-indigo-600">{stats.upcoming_events}</p>
            </div>
            <div className="bg-white rounded-lg border border-gray-200 p-4">
              <p className="text-sm text-gray-500">Total RSVPs</p>
              <p className="text-2xl font-bold text-green-600">{stats.total_rsvps}</p>
            </div>
          </div>
        )}

        {/* Filters */}
        <div className="flex items-center gap-3 mb-6 flex-wrap">
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm"
          >
            <option value="">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
            <input
              type="checkbox"
              checked={showUpcoming}
              onChange={(e) => setShowUpcoming(e.target.checked)}
              className="rounded border-gray-300"
            />
            Upcoming only
          </label>
        </div>

        {/* Event List */}
        {loading ? (
          <div className="text-center py-12 text-gray-500">Loading events...</div>
        ) : events.length === 0 ? (
          <div className="text-center py-12">
            <Calendar className="w-12 h-12 text-gray-300 mx-auto mb-3" />
            <p className="text-gray-500">No events yet. Create your first event!</p>
          </div>
        ) : (
          <div className="grid gap-3">
            {events.map((event) => (
              <div
                key={event.id}
                onClick={() => handleViewEvent(event.id)}
                className="bg-white rounded-lg border border-gray-200 p-4 hover:border-indigo-300 hover:shadow-sm transition-all cursor-pointer"
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className="font-semibold text-gray-900 truncate">{event.title}</h3>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${CATEGORY_COLORS[event.category] || CATEGORY_COLORS.general}`}>
                        {event.category}
                      </span>
                    </div>
                    {event.description && (
                      <p className="text-sm text-gray-500 mb-2 line-clamp-1">{event.description}</p>
                    )}
                    <div className="flex items-center gap-4 text-xs text-gray-400">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {formatDate(event.event_date)}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {event.event_time}
                      </span>
                      {event.location && (
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3 h-3" />
                          {event.location}
                        </span>
                      )}
                      <span className="flex items-center gap-1">
                        <Users className="w-3 h-3" />
                        {event.attendees}{event.capacity > 0 ? `/${event.capacity}` : ''}
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-gray-300 mt-1 flex-shrink-0" />
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Create Event Modal */}
      {showCreateForm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-4 border-b border-gray-200">
              <h2 className="text-lg font-semibold">Create Event</h2>
              <button onClick={() => setShowCreateForm(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateEvent} className="p-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Title *</label>
                <input
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                  placeholder="Event title"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                  rows={3}
                  placeholder="What's this event about?"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={formData.event_date}
                    onChange={(e) => setFormData({ ...formData, event_date: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Time</label>
                  <input
                    type="time"
                    value={formData.event_time}
                    onChange={(e) => setFormData({ ...formData, event_time: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Location</label>
                <input
                  type="text"
                  value={formData.location}
                  onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                  placeholder="Where is it happening?"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Capacity (0 = unlimited)</label>
                  <input
                    type="number"
                    min={0}
                    value={formData.capacity}
                    onChange={(e) => setFormData({ ...formData, capacity: parseInt(e.target.value) || 0 })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full bg-indigo-600 text-white py-2 rounded-lg hover:bg-indigo-700 transition-colors font-medium text-sm"
              >
                Create Event
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Event Detail Modal */}
      {selectedEvent && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-4 border-b border-gray-200">
              <h2 className="text-lg font-semibold truncate pr-2">{selectedEvent.title}</h2>
              <button onClick={() => { setSelectedEvent(null); setShowRsvpForm(false) }} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 space-y-4">
              <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${CATEGORY_COLORS[selectedEvent.category] || CATEGORY_COLORS.general}`}>
                {selectedEvent.category}
              </span>

              {selectedEvent.description && (
                <p className="text-sm text-gray-600">{selectedEvent.description}</p>
              )}

              <div className="space-y-2 text-sm text-gray-500">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4" />
                  <span>{formatDate(selectedEvent.event_date)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4" />
                  <span>{selectedEvent.event_time}</span>
                </div>
                {selectedEvent.location && (
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4" />
                    <span>{selectedEvent.location}</span>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4" />
                  <span>{selectedEvent.attendees} attendees{selectedEvent.capacity > 0 ? ` / ${selectedEvent.capacity} capacity` : ''}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Tag className="w-4 h-4" />
                  <span>{selectedEvent.category}</span>
                </div>
              </div>

              {/* RSVP section */}
              <div className="border-t border-gray-200 pt-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-medium text-gray-900">RSVPs ({selectedEvent.rsvps?.length || 0})</h3>
                  <button
                    onClick={() => setShowRsvpForm(!showRsvpForm)}
                    className="flex items-center gap-1 text-sm text-indigo-600 hover:text-indigo-800 font-medium"
                  >
                    <UserPlus className="w-4 h-4" />
                    RSVP
                  </button>
                </div>

                {showRsvpForm && (
                  <form onSubmit={handleRsvp} className="mb-3 p-3 bg-gray-50 rounded-lg space-y-2">
                    <input
                      type="text"
                      required
                      placeholder="Your name"
                      value={rsvpData.name}
                      onChange={(e) => setRsvpData({ ...rsvpData, name: e.target.value })}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                    />
                    <input
                      type="email"
                      required
                      placeholder="Your email"
                      value={rsvpData.email}
                      onChange={(e) => setRsvpData({ ...rsvpData, email: e.target.value })}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                    />
                    <button type="submit" className="w-full bg-indigo-600 text-white py-2 rounded-lg hover:bg-indigo-700 text-sm font-medium">
                      Confirm RSVP
                    </button>
                  </form>
                )}

                {selectedEvent.rsvps && selectedEvent.rsvps.length > 0 ? (
                  <div className="space-y-2">
                    {selectedEvent.rsvps.map((rsvp) => (
                      <div key={rsvp.id} className="flex items-center justify-between text-sm bg-gray-50 rounded-lg px-3 py-2">
                        <div>
                          <span className="font-medium text-gray-700">{rsvp.name}</span>
                          <span className="text-gray-400 ml-2">{rsvp.email}</span>
                        </div>
                        <span className="text-xs text-green-600 font-medium">{rsvp.status}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-gray-400">No RSVPs yet</p>
                )}
              </div>

              {/* Actions */}
              <div className="border-t border-gray-200 pt-4 flex justify-end">
                <button
                  onClick={() => handleDeleteEvent(selectedEvent.id)}
                  className="flex items-center gap-1 text-sm text-red-500 hover:text-red-700 font-medium"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete Event
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
