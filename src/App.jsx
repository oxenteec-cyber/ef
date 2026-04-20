import { useEffect, useState } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { supabase } from './lib/supabase'

import Auth from './pages/Auth'
import Feed from './pages/Feed'
import SearchUsers from './pages/SearchUsers'
import Profile from './pages/Profile'
import UserProfile from './pages/UserProfile'
import Notifications from './pages/Notifications'
import EditProfile from './pages/EditProfile'
import CreatePost from './pages/CreatePost'
import CreateStory from './pages/CreateStory'
import MessagesInbox from './pages/MessagesInbox'
import ChatRoom from './pages/ChatRoom'
import Connections from './pages/Connections'
import Academy from './pages/Academy'
import ProtectedRoute from './components/ProtectedRoute'
import SocialLoader from './components/SocialLoader'

export default function App() {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setLoading(false)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
    })

    return () => subscription.unsubscribe()
  }, [])

  if (loading) {
    return <SocialLoader variant="feed" />
  }

  return (
    <Routes>
      <Route
        path="/auth"
        element={!session ? <Auth /> : <Navigate to="/" replace />}
      />

      <Route
        path="/"
        element={
          <ProtectedRoute session={session}>
            <Feed />
          </ProtectedRoute>
        }
      />

      <Route
        path="/pesquisar"
        element={
          <ProtectedRoute session={session}>
            <SearchUsers />
          </ProtectedRoute>
        }
      />

      <Route
        path="/perfil"
        element={
          <ProtectedRoute session={session}>
            <Profile />
          </ProtectedRoute>
        }
      />

      <Route
        path="/usuario/:username"
        element={
          <ProtectedRoute session={session}>
            <UserProfile />
          </ProtectedRoute>
        }
      />

      <Route
        path="/notificacoes"
        element={
          <ProtectedRoute session={session}>
            <Notifications />
          </ProtectedRoute>
        }
      />

      <Route
        path="/mensagens"
        element={
          <ProtectedRoute session={session}>
            <MessagesInbox />
          </ProtectedRoute>
        }
      />

      <Route
        path="/mensagens/:username"
        element={
          <ProtectedRoute session={session}>
            <ChatRoom />
          </ProtectedRoute>
        }
      />

      <Route
        path="/conexoes"
        element={
          <ProtectedRoute session={session}>
            <Connections />
          </ProtectedRoute>
        }
      />

      <Route
        path="/academia"
        element={
          <ProtectedRoute session={session}>
            <Academy />
          </ProtectedRoute>
        }
      />

      <Route
        path="/editar-perfil"
        element={
          <ProtectedRoute session={session}>
            <EditProfile />
          </ProtectedRoute>
        }
      />

      <Route
        path="/novo-story"
        element={
          <ProtectedRoute session={session}>
            <CreateStory />
          </ProtectedRoute>
        }
      />

      <Route
        path="/novo-post"
        element={
          <ProtectedRoute session={session}>
            <CreatePost />
          </ProtectedRoute>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
