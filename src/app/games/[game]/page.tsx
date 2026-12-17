import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { findGame, GAMES } from '@/games';
import { GameHost } from '@/lib/shell/GameHost';

export function generateStaticParams() {
  return GAMES.map(({ info }) => ({ game: info.id }));
}

export async function generateMetadata({ params }: PageProps<'/games/[game]'>): Promise<Metadata> {
  const { game } = await params;
  return { title: findGame(game)?.info.name };
}

export default function Page({ params }: PageProps<'/games/[game]'>) {
  // Next.js wants address data read inside Suspense, so moving between pages never waits for it.
  return (
    <Suspense fallback={null}>
      <Game params={params} />
    </Suspense>
  );
}

async function Game({ params }: Pick<PageProps<'/games/[game]'>, 'params'>) {
  const { game } = await params;
  if (findGame(game) === undefined) {
    notFound();
  }
  return <GameHost gameId={game} />;
}
