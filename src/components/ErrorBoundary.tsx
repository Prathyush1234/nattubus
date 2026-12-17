import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Component, ErrorInfo, ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Unexpected application error',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Nattubus ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF6EE] dark:bg-[#070807] text-[#1C1914] dark:text-[#F2EFE9] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-3xl bg-white dark:bg-[#131C16] border border-[#E6DDD0] dark:border-[#233228] p-6 text-center space-y-4 shadow-md">
            <span className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" aria-hidden="true" />
            </span>
            <div className="space-y-1.5">
              <h1 className="font-brand text-lg font-bold">
                താൽക്കാലിക തടസ്സം · Something went wrong
              </h1>
              <p className="text-xs sm:text-sm text-stone-600 dark:text-zinc-400">
                ഇന്റർനെറ്റ് കണക്ഷൻ പരിശോധിച്ച ശേഷം വീണ്ടും ശ്രമിക്കുക.
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>വീണ്ടും ശ്രമിക്കുക · Reload App</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
