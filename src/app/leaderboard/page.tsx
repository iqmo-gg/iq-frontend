import type { Metadata } from 'next';
import { Leaderboard } from '@/lib/board/Leaderboard';

export const metadata: Metadata = { title: 'Leaderboard' };

export default function LeaderboardPage() {
  return <Leaderboard />;
}
