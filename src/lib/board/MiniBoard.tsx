import Link from 'next/link';
import { formatCount } from '../format';
import type { Board, BoardRow } from './api';
import styles from './board.module.css';
import { miniRows } from './rows';

interface MiniBoardProps {
  board: Board | null;
  /** True while the board may still arrive. */
  loading: boolean;
  /** The full leaderboard page. */
  href: string;
}

/** A compact leaderboard beside the day's result: rank, name and IQ for the top 10, and the player. */
export function MiniBoard({ board, loading, href }: MiniBoardProps) {
  return (
    <section className={styles.mini} aria-label="Today's leaderboard" data-testid="mini-board">
      <h2>Leaderboard</h2>
      {board !== null && board.players > 0 && (
        <p className={styles.muted}>
          {formatCount(board.players)} {board.players === 1 ? 'player' : 'players'}
        </p>
      )}
      <Body board={board} loading={loading} />
      <p>
        <Link href={href}>See the leaderboard</Link>
      </p>
    </section>
  );
}

function Body({ board, loading }: { board: Board | null; loading: boolean }) {
  if (board === null) {
    return (
      <p className={styles.muted}>
        {loading ? 'Loading...' : 'The leaderboard is not available right now.'}
      </p>
    );
  }
  const { rows, ownBelow } = miniRows(board);
  if (rows.length === 0 && ownBelow === null) {
    return <p className={styles.muted}>Nobody is on the leaderboard yet.</p>;
  }
  return (
    <table className={styles.miniTable}>
      {/* A fixed table takes its column widths from here, as its header row is hidden. */}
      <colgroup>
        <col className={styles.miniRankColumn} />
        <col />
        <col className={styles.miniIqColumn} />
      </colgroup>
      <thead className={styles.hidden}>
        <tr>
          <th scope="col">Rank</th>
          <th scope="col">Player</th>
          <th scope="col">IQ</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <MiniRow key={row.rank} row={row} />
        ))}
        {ownBelow !== null && <MiniRow row={ownBelow} gap={rows.length > 0} />}
      </tbody>
    </table>
  );
}

function MiniRow({ row, gap = false }: { row: BoardRow; gap?: boolean }) {
  return (
    <tr
      className={gap ? styles.gap : undefined}
      data-testid="mini-board-row"
      data-rank={row.rank}
      data-you={row.you ? 'true' : undefined}
    >
      <td className={styles.miniRank}>{formatCount(row.rank)}</td>
      <th scope="row" className={styles.miniName} title={row.nickname}>
        {row.nickname}
      </th>
      <td className={styles.iq}>{row.iq}</td>
    </tr>
  );
}
