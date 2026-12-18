import type { Metadata } from 'next';
import { Challenge } from '@/lib/challenge/Challenge';

export const metadata: Metadata = { title: 'Challenge' };

export default function ChallengePage() {
  return <Challenge />;
}
