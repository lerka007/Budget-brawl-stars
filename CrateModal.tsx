import { useEffect, useState } from 'react';
import { Coins, PackageOpen, Zap } from 'lucide-react';
import { sound } from '../game/audio';
import { BRAWLER_MAP, BrawlerDefinition, BrawlerId } from '../game/brawlers';

export interface PowerPointDrop {
  brawlerId: BrawlerId;
  amount: number;
}

export interface CrateReward {
  boxName: string;
  unlockedBrawler?: BrawlerDefinition;
  powerPoints: PowerPointDrop[];
  coinsBonus: number;
}

interface CrateModalProps {
  reward: CrateReward;
  onClose: () => void;
}

export function CrateModal({ reward, onClose }: CrateModalProps) {
  const [phase, setPhase] = useState<'shaking' | 'revealed'>('shaking');

  useEffect(() => {
    sound.boxShake();
    const shakeInterval = window.setInterval(() => sound.boxShake(), 420);
    const timer = window.setTimeout(() => {
      window.clearInterval(shakeInterval);
      setPhase('revealed');
      sound.boxReveal(Boolean(reward.unlockedBrawler));
    }, 950);
    return () => {
      window.clearInterval(shakeInterval);
      window.clearTimeout(timer);
    };
  }, [reward.unlockedBrawler]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#090D16]/90 p-4 backdrop-blur-sm">
      <div className="relative flex w-full max-w-md flex-col items-center overflow-hidden rounded-2xl border-2 border-[#34425E] bg-[#161E2E] p-7 text-center comic-shadow">
        {phase === 'revealed' && (
          <div
            className="pointer-events-none absolute -inset-24 opacity-20 animate-rays-spin"
            style={{
              background:
                'repeating-conic-gradient(from 0deg, #FACC15 0deg 15deg, transparent 15deg 30deg)',
            }}
          />
        )}

        <div className="relative z-10 flex w-full flex-col items-center gap-5">
          <div className="font-display text-sm font-bold text-slate-400">{reward.boxName}</div>

          {phase === 'shaking' ? (
            <button
              type="button"
              onClick={() => {
                setPhase('revealed');
                sound.boxReveal(Boolean(reward.unlockedBrawler));
              }}
              className="flex flex-col items-center gap-4 py-6"
            >
              <div className="flex h-36 w-36 items-center justify-center rounded-2xl border-4 border-amber-300 bg-gradient-to-br from-amber-500 to-orange-700 text-amber-100 animate-crate-shake comic-shadow">
                <PackageOpen className="h-20 w-20" />
              </div>
              <div className="font-display text-lg font-extrabold text-amber-300">
                Открываем...
              </div>
            </button>
          ) : (
            <div className="flex w-full flex-col items-center gap-4 animate-pop-in">
              {reward.unlockedBrawler && (
                <div className="flex flex-col items-center gap-2 border-b border-[#2B374E] pb-4 w-full">
                  <div
                    className="text-xs font-black uppercase tracking-wider"
                    style={{ color: reward.unlockedBrawler.rarityColor }}
                  >
                    Новый боец · {reward.unlockedBrawler.rarityLabel}
                  </div>
                  <div
                    className="h-28 w-28 overflow-hidden rounded-2xl border-4 shadow-xl"
                    style={{
                      borderColor: reward.unlockedBrawler.rarityColor,
                      background: reward.unlockedBrawler.rarityBg,
                    }}
                  >
                    <img
                      src={reward.unlockedBrawler.portrait}
                      alt={reward.unlockedBrawler.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <h2 className="font-display text-2xl font-black text-white">
                    {reward.unlockedBrawler.name}
                  </h2>
                </div>
              )}

              {!reward.unlockedBrawler && (
                <h2 className="font-display text-2xl font-black text-white">Награды из ящика</h2>
              )}

              {/* Power Points drops */}
              {reward.powerPoints.length > 0 && (
                <div className="flex w-full flex-col gap-2">
                  <div className="text-left text-xs font-bold text-fuchsia-300">
                    Очки силы
                  </div>
                  {reward.powerPoints.map((drop) => {
                    const b = BRAWLER_MAP[drop.brawlerId];
                    return (
                      <div
                        key={drop.brawlerId}
                        className="flex items-center justify-between gap-3 rounded-xl border border-[#2C3952] bg-[#1E283C] px-3 py-2"
                      >
                        <div className="flex items-center gap-2.5">
                          <img
                            src={b.portrait}
                            alt={b.name}
                            referrerPolicy="no-referrer"
                            className="h-9 w-9 rounded-lg border border-slate-500 object-cover"
                          />
                          <span className="font-display text-sm font-extrabold text-white">
                            {b.name}
                          </span>
                        </div>
                        <span className="flex items-center gap-1 font-display text-base font-black text-fuchsia-300 tabular-nums">
                          <Zap className="h-4 w-4 fill-current" />
                          +{drop.amount}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Coins bonus */}
              {reward.coinsBonus > 0 && (
                <div className="flex w-full items-center justify-between rounded-xl border border-[#2C3952] bg-[#1E283C] px-3.5 py-2.5">
                  <span className="font-display text-sm font-bold text-slate-300">Монеты</span>
                  <span className="flex items-center gap-1.5 font-display text-lg font-black text-emerald-400 tabular-nums">
                    <Coins className="h-4 w-4" />
                    +{reward.coinsBonus}
                  </span>
                </div>
              )}

              <button
                type="button"
                onClick={onClose}
                className="mt-1 w-full whitespace-nowrap rounded-xl bg-amber-400 px-6 py-3 font-display text-lg font-black text-slate-950 transition-colors hover:bg-amber-300 comic-shadow comic-btn-active"
              >
                Забрать
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
