import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = { hasError: false };

  public static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('KEGAFILMS error boundary:', error, info);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#080808] px-6 text-center text-zinc-100">
          <h1 className="font-display text-2xl font-bold text-white">
            Something went wrong
          </h1>
          <p className="mt-2 max-w-md text-sm text-zinc-400">
            Reload KEGAFILMS to continue browsing movies and series.
          </p>
          <button
            type="button"
            onClick={() => window.location.assign('/')}
            className="mt-5 rounded-lg bg-[#E50914] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#c80812] cursor-pointer"
          >
            Reload KEGAFILMS
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
