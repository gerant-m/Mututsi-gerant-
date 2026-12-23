import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = { hasError: false, errorMessage: '' };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error?.message ? String(error.message).slice(0, 220) : '',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('KEGAFILMS error boundary:', error, info);
  }

  private handleReload = async () => {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {
      // ignore cleanup failures
    }
    window.location.assign('/');
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#0D131D] px-6 text-center text-slate-100">
          <h1 className="font-display text-2xl font-bold text-white">
            Something went wrong
          </h1>
          <p className="mt-2 max-w-md text-sm text-zinc-400">
            Reload KEGAFILMS to continue browsing movies and series.
          </p>
          {this.state.errorMessage && (
            <p className="mt-2 max-w-md rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 font-mono text-[11px] text-zinc-400 break-words">
              {this.state.errorMessage}
            </p>
          )}
          <button
            type="button"
            onClick={() => void this.handleReload()}
            className="mt-5 rounded-lg bg-[#22C3E6] px-5 py-2.5 text-xs font-extrabold text-[#090E16] hover:bg-[#3ad1f2] cursor-pointer"
          >
            Reload KEGAFILMS
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
