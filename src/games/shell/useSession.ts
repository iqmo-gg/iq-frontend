'use client';

import { useEffect, useSyncExternalStore } from 'react';
import type { GameSession, SessionState } from '@/lib/session';

/**
 * Follows a session from a component.
 * The session only watches the clock while the component is on screen.
 * Next.js hides a page instead of removing it when the player leaves, and time keeps counting meanwhile.
 */
export function useSession<P, S, A>(session: GameSession<P, S, A>): SessionState<P, S> {
  const state = useSyncExternalStore(session.subscribe, session.getState, session.getState);
  useEffect(() => {
    session.attach();
    return () => session.detach();
  }, [session]);
  return state;
}
