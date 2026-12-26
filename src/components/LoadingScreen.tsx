interface LoadingScreenProps {
  ready: boolean;
}

export function LoadingScreen({ ready }: LoadingScreenProps) {
  return (
    <div
      className={`fixed inset-0 z-50 bg-[#08090C] flex flex-col items-center justify-center transition-opacity duration-500 ${
        ready ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="flex flex-col items-center gap-5 px-6 text-center">
        <div className="w-16 h-16 rounded-2xl border border-[#FF6B1A]/40 bg-[#0d1017] flex items-center justify-center">
          <span className="font-display text-2xl font-extrabold text-white tracking-tight">
            SR<span className="text-[#FF6B1A]">X</span>
          </span>
        </div>

        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
            STREET RACING <span className="text-[#FF6B1A]">X</span>
          </h1>
          <p className="mt-1.5 text-xs uppercase tracking-[0.22em] text-white/45">
            Preparing Open World & Studio Garage
          </p>
        </div>

        <div className="w-52 h-1 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full bg-[#FF6B1A] transition-all duration-700 ease-out"
            style={{ width: ready ? '100%' : '68%' }}
          />
        </div>
      </div>
    </div>
  );
}
