import { Coins, Home, RotateCcw, Trophy } from 'lucide-react';
import { BRAWLER_MAP } from '../game/brawlers';
import { MatchResult } from '../game/types';

interface MatchSummaryModalProps {
  result: MatchResult;
  onPlayAgain: () => void;
  onReturnLobby: () => void;
}

export function MatchSummaryModal({ result, onPlayAgain, onReturnLobby }: MatchSummaryModalProps) {
  const brawler = BRAWLER_MAP[result.brawlerId];
  const isShowdown = result.mode === 'showdown';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#090D16]/85 p-4 backdrop-blur-sm">
      <div className="flex w-full max-w-md flex-col items-center gap-5 rounded-2xl border-2 border-[#34425E] bg-[#161E2E] p-7 text-center animate-pop-in comic-shadow">
        <div
          className={`font-display text-sm font-extrabold uppercase tracking-wider ${
            result.won ? 'text-amber-300' : 'text-rose-400'
          }`}
        >
          {isShowdown ? `Столкновение · ${result.place} место из ${result.totalFighters}` : 'Захват кристаллов'}
        </div>

        <h2
          className={`font-display text-4xl font-black tracking-tight ${
            result.won ? 'text-white' : 'text-slate-100'
          }`}
        >
          {result.won ? 'Победа!' : 'Поражение'}
        </h2>

        <div
          className="h-28 w-28 overflow-hidden rounded-2xl border-4"
          style={{
            borderColor: result.won ? '#FACC15' : '#64748B',
            background: brawler.rarityBg,
          }}
        >
          <img
            src={brawler.portrait}
            alt={brawler.name}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        </div>

        {/* Summary stats row */}
        <div className="grid w-full grid-cols-3 gap-3 border-y border-[#2A354B] py-4">
          <div>
            <div className="text-xs font-bold text-slate-400">Выбил</div>
            <div className="mt-0.5 font-display text-2xl font-black text-white tabular-nums">
              {result.kills}
            </div>
          </div>
          <div>
            <div className="text-xs font-bold text-slate-400">Кубки</div>
            <div
              className={`mt-0.5 flex items-center justify-center gap-1 font-display text-2xl font-black tabular-nums ${
                result.trophiesDelta > 0
                  ? 'text-amber-300'
                  : result.trophiesDelta < 0
                    ? 'text-rose-400'
                    : 'text-slate-400'
              }`}
            >
              <Trophy className="h-4 w-4" />
              {result.trophiesDelta > 0 ? `+${result.trophiesDelta}` : result.trophiesDelta}
            </div>
          </div>
          <div>
            <div className="text-xs font-bold text-slate-400">Монеты</div>
            <div className="mt-0.5 flex items-center justify-center gap-1 font-display text-2xl font-black text-emerald-400 tabular-nums">
              <Coins className="h-4 w-4" />
              +{result.coinsEarned}
            </div>
          </div>
        </div>

        {result.isTrial && (
          <p className="text-xs font-semibold text-sky-300">
            Пробный бой: кубки и монеты не начисляются. Выбей бойца из ящика, чтобы копить награды!
          </p>
        )}

        <div className="flex w-full items-center gap-3">
          <button
            type="button"
            onClick={onReturnLobby}
            className="flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#273247] px-4 py-3 font-display text-base font-bold text-slate-100 hover:bg-[#33415C] comic-shadow-sm comic-btn-active"
          >
            <Home className="h-4 w-4" />
            В лобби
          </button>
          <button
            type="button"
            onClick={onPlayAgain}
            className="flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-amber-400 px-4 py-3 font-display text-base font-black text-slate-950 hover:bg-amber-300 comic-shadow-sm comic-btn-active"
          >
            <RotateCcw className="h-4 w-4" />
            Играть снова
          </button>
        </div>
      </div>
    </div>
  );
}
