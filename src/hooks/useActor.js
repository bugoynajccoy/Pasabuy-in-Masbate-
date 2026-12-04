import { useMemo } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { resolveActorId } from '../services/actor.js'
import { USE_API } from '../services/config.js'

// Returns the id of whoever is logged in (or null). API mode: the MongoDB user id from the session.
// Demo mode: the service-layer user id mirrored from the localStorage account.
export default function useActor() {
  const { session } = useAuth()
  return useMemo(() => (USE_API ? session?.id || null : resolveActorId(session)), [session])
}
