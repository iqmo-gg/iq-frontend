'use client';

import { findGame } from '@/games';
import { GamePage } from './GamePage';
import { GameShell } from './GameShell';
import styles from './shell.module.css';

/**
 * Shows the game with this id, or a notice while it is under maintenance.
 * It takes an id and not a game, because a server page cannot hand functions to the browser.
 */
export function GameHost({ gameId }: { gameId: string }) {
  const game = findGame(gameId);
  if (game === undefined) {
    return null;
  }
  if (game.info.status !== 'live') {
    return (
      <GamePage name={game.info.name}>
        <p className={styles.rule} data-testid="maintenance">
          {game.info.name} is under maintenance. Check back soon.
        </p>
      </GamePage>
    );
  }
  return <GameShell game={game} />;
}
