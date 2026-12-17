import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Unexpected rendering error.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('FreeFlow ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-[100dvh] items-center justify-center p-6">
          <div className="glass-surface-elevated max-w-md rounded-[32px] p-7 text-center">
            <h1 className="text-primary-ink text-xl font-bold">
              Something went wrong
            </h1>
            <p className="text-secondary-ink mt-2 text-sm">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="spring-press mt-5 rounded-full bg-sky-600 px-6 py-2.5 text-sm font-semibold text-white shadow-md"
            >
              Reload FreeFlow
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
