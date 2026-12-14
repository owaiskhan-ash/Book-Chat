import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isQuotaError: boolean;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '', isQuotaError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = error.message || 'Something went wrong.';
    let isQuotaError = false;
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed && typeof parsed.error === 'string') {
        readable = parsed.error;
      }
    } catch {
      // Plain error message
    }

    if (readable.toLowerCase().includes('quota exceeded')) {
      isQuotaError = true;
    }

    return {
      hasError: true,
      message: readable,
      isQuotaError,
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application error boundary caught:', error, info);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#FBFBFB] px-6 text-center text-[#18181B]">
        <div className="max-w-md space-y-4">
          <div className="flex flex-col items-center">
            <p className="font-display text-2xl font-medium tracking-tight text-zinc-900 leading-none">
              Book Store
            </p>
            <p className="mt-1 text-xs text-zinc-500">for tiny reader</p>
          </div>
          <h1 className="font-display text-xl font-medium text-zinc-900">
            {this.state.isQuotaError
              ? 'Daily database quota reached'
              : 'Unable to sync right now'}
          </h1>
          <p className="text-sm leading-relaxed text-zinc-600">
            {this.state.isQuotaError
              ? 'The free daily Firestore quota has been reached. Quota resets tomorrow at midnight Pacific time.'
              : this.state.message}
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-10 rounded-lg bg-zinc-900 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800"
            >
              Reload page
            </button>
          </div>
        </div>
      </div>
    );
  }
}
