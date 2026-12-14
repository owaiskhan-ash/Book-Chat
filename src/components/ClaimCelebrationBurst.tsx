import type { CSSProperties } from 'react';

interface ClaimCelebrationBurstProps {
  active: boolean;
}

interface ConfettiPiece {
  id: number;
  tx: string;
  ty: string;
  rot: string;
  delay: string;
  colorClass: string;
  shapeClass: string;
}

const CONFETTI_PIECES: readonly ConfettiPiece[] = [
  { id: 1, tx: '-68px', ty: '-54px', rot: '-145deg', delay: '0ms', colorClass: 'bg-[#15803D]', shapeClass: 'h-2 w-1.5 rounded-[2px]' },
  { id: 2, tx: '-42px', ty: '-72px', rot: '110deg', delay: '25ms', colorClass: 'bg-amber-500', shapeClass: 'h-1.5 w-1.5 rounded-full' },
  { id: 3, tx: '-16px', ty: '-80px', rot: '-90deg', delay: '15ms', colorClass: 'bg-emerald-400', shapeClass: 'h-2.5 w-1 rounded-[2px]' },
  { id: 4, tx: '14px', ty: '-82px', rot: '130deg', delay: '35ms', colorClass: 'bg-[#D97706]', shapeClass: 'h-2 w-1.5 rounded-[2px]' },
  { id: 5, tx: '44px', ty: '-70px', rot: '-125deg', delay: '10ms', colorClass: 'bg-[#15803D]', shapeClass: 'h-1.5 w-1.5 rounded-full' },
  { id: 6, tx: '70px', ty: '-50px', rot: '165deg', delay: '30ms', colorClass: 'bg-amber-400', shapeClass: 'h-2.5 w-1 rounded-[2px]' },
  { id: 7, tx: '-82px', ty: '-22px', rot: '-170deg', delay: '45ms', colorClass: 'bg-emerald-500', shapeClass: 'h-1.5 w-2 rounded-[2px]' },
  { id: 8, tx: '84px', ty: '-20px', rot: '150deg', delay: '40ms', colorClass: 'bg-orange-400', shapeClass: 'h-1.5 w-2 rounded-[2px]' },
  { id: 9, tx: '-56px', ty: '-36px', rot: '95deg', delay: '60ms', colorClass: 'bg-[#F59E0B]', shapeClass: 'h-1.5 w-1.5 rounded-full' },
  { id: 10, tx: '58px', ty: '-34px', rot: '-115deg', delay: '55ms', colorClass: 'bg-emerald-600', shapeClass: 'h-2 w-1 rounded-[2px]' },
  { id: 11, tx: '-28px', ty: '-58px', rot: '140deg', delay: '50ms', colorClass: 'bg-amber-300', shapeClass: 'h-2 w-1.5 rounded-[2px]' },
  { id: 12, tx: '28px', ty: '-60px', rot: '-135deg', delay: '20ms', colorClass: 'bg-emerald-300', shapeClass: 'h-1.5 w-1.5 rounded-full' },
];

export function ClaimCelebrationBurst({ active }: ClaimCelebrationBurstProps) {
  if (!active) return null;

  return (
    <div
      aria-hidden="true"
      data-testid="claim-celebration-burst"
      className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
    >
      {/* Editorial ink-stamp "Yours!" mark */}
      <div className="absolute right-5 top-5 sm:right-6 sm:top-6">
        <div className="animate-aire-stamp rounded-lg border-2 border-[#15803D]/85 bg-white/95 px-3 py-1 font-display text-sm font-semibold tracking-wide text-[#15803D] shadow-md shadow-emerald-950/10 backdrop-blur-[2px]">
          Yours!
        </div>
      </div>

      {/* Tasteful warm mini confetti burst originating near the action zone */}
      <div className="absolute bottom-14 right-14 sm:right-16">
        {CONFETTI_PIECES.map((piece) => {
          const vars = {
            '--tx': piece.tx,
            '--ty': piece.ty,
            '--rot': piece.rot,
            '--delay': piece.delay,
          } as CSSProperties;

          return (
            <span
              key={piece.id}
              style={vars}
              className={`animate-aire-confetti absolute left-0 top-0 block ${piece.colorClass} ${piece.shapeClass}`}
            />
          );
        })}
      </div>
    </div>
  );
}
