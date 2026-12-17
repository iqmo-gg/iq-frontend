import type { Metadata } from 'next';
import { MathScreen } from '@/games/math/MathScreen';

export const metadata: Metadata = { title: 'Math' };

export default function Page() {
  return <MathScreen />;
}
