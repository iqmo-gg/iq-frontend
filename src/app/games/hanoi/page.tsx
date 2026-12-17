import type { Metadata } from 'next';
import { HanoiScreen } from '@/games/hanoi/HanoiScreen';

export const metadata: Metadata = { title: 'Hanoi' };

export default function Page() {
  return <HanoiScreen />;
}
