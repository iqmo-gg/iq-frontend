import type { Metadata } from 'next';
import { ChessScreen } from '@/games/chess/ChessScreen';

export const metadata: Metadata = { title: 'Chess' };

export default function Page() {
  return <ChessScreen />;
}
