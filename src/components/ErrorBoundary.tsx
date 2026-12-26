import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  public componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Error is captured gracefully to avoid exposing raw stack traces to players.
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 bg-[#08090C] text-[#F5F7FA] flex items-center justify-center p-6 text-center">
          <div className="max-w-sm w-full bg-[#0d1017] border border-white/12 rounded-2xl p-6 space-y-4">
            <h1 className="font-display text-2xl font-extrabold text-white">
              STREET RACING <span className="text-[#FF6B1A]">X</span>
            </h1>
            <p className="text-sm text-white/65">
              Something interrupted the game engine. Reload to resume your career safely.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-lg bg-[#FF6B1A] hover:bg-[#ff7f36] text-[#08090C] font-display font-bold text-sm cursor-pointer transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Reload Game
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
