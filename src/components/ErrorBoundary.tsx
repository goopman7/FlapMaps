import { Component, type ErrorInfo, type ReactNode } from 'react';
import { clearAllLocalFlapMapsData } from '../lib/offlineCache';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected cockpit display error.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('FlapMaps ErrorBoundary caught error:', error, info.componentStack);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleResetAndReload = () => {
    if (
      window.confirm(
        'Reset locally cached FlapMaps routes and cockpit settings, then reload? (Does not affect official FAA charts.)'
      )
    ) {
      clearAllLocalFlapMapsData();
      window.location.reload();
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-[100dvh] w-screen bg-[#14100d] text-[#f2e8d5] flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-2xl border-2 border-[#b97a2c] bg-[#1b1713] p-5 space-y-3 shadow-2xl">
          <div className="font-mono text-[11px] uppercase tracking-widest text-[#e5a922] font-bold">
            FLAPMAPS COCKPIT RECOVERY
          </div>
          <h1 className="font-display text-xl font-bold uppercase tracking-wide">
            Display Interrupted
          </h1>
          <p className="text-xs leading-relaxed opacity-85">
            A rendering or data-feed error interrupted the cockpit view. Always revert to visual
            flight reference, official charts, and primary aircraft instruments.
          </p>
          <div className="p-2.5 rounded-lg bg-black/40 border border-white/15 font-mono text-[11px] break-words text-[#fca5a5]">
            {this.state.errorMessage}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={this.handleReload}
              className="py-2.5 px-3 rounded-xl border-2 border-[#1b1f24] bg-[#0e5a6d] text-white font-display text-xs font-bold uppercase tracking-wider cursor-pointer"
            >
              Reload Cockpit
            </button>
            <button
              type="button"
              onClick={this.handleResetAndReload}
              className="py-2.5 px-3 rounded-xl border-2 border-[#1b1f24] bg-[#d9381e] text-white font-display text-xs font-bold uppercase tracking-wider cursor-pointer"
            >
              Reset Cache &amp; Reload
            </button>
          </div>
        </div>
      </div>
    );
  }
}
