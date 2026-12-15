import React, { Component, ErrorInfo, ReactNode } from 'react';
import LogoLoader from '@/components/ui/LogoLoader';
import { isChunkLoadError, triggerChunkReloadIfSafe } from '@/utils/lazyWithRetry';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
  retryCount: number;
  lastPath: string;
}

export default class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    retryCount: 0,
    lastPath: typeof window !== 'undefined' ? window.location.pathname : '',
  };

  private handleRouteChange = () => {
    const currentPath = typeof window !== 'undefined' ? window.location.pathname : '';
    if (this.state.hasError && currentPath !== this.state.lastPath) {
      this.setState({ hasError: false, error: undefined, retryCount: 0, lastPath: currentPath });
    }
  };

  public componentDidMount() {
    if (typeof window !== 'undefined') {
      window.addEventListener('popstate', this.handleRouteChange);
    }
  }

  public componentWillUnmount() {
    if (typeof window !== 'undefined') {
      window.removeEventListener('popstate', this.handleRouteChange);
    }
  }

  public static getDerivedStateFromError(error: Error): Partial<State> {
    return {
      hasError: true,
      error,
      lastPath: typeof window !== 'undefined' ? window.location.pathname : '',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[ErrorBoundary caught error]', error, errorInfo);

    if (isChunkLoadError(error) && triggerChunkReloadIfSafe()) {
      return;
    }

    // Attempt a single automatic retry for transient render/hydration errors
    if (this.state.retryCount < 1) {
      setTimeout(() => {
        if (this.state.hasError) {
          this.setState((prev) => ({
            hasError: false,
            error: undefined,
            retryCount: prev.retryCount + 1,
          }));
        }
      }, 300);
    }
  }

  private handleTryAgain = () => {
    this.setState({ hasError: false, error: undefined, retryCount: 0 });
  };

  private handleManualReset = () => {
    this.setState({ hasError: false, error: undefined, retryCount: 0 });
    window.location.reload();
  };

  private handleGoHome = () => {
    this.setState({ hasError: false, error: undefined, retryCount: 0 });
    window.location.assign('/');
  };

  public render() {
    if (this.state.hasError) {
      if (this.state.retryCount >= 1) {
        const chunkErr = isChunkLoadError(this.state.error);
        const rawMessage = this.state.error?.message?.trim() || '';
        const detail =
          rawMessage.length > 180 ? `${rawMessage.slice(0, 177)}...` : rawMessage;

        return (
          <div className="w-full min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-6 text-center antialiased">
            <div className="max-w-md w-full bg-white rounded-2xl shadow-xl border border-slate-200 p-8 flex flex-col items-center">
              <div className="w-14 h-14 rounded-2xl bg-black text-white flex items-center justify-center mb-4 text-xl font-black shadow-sm">
                A
              </div>
              <h2 className="text-xl font-bold text-[#0F172A] mb-2">
                {chunkErr ? 'Portal Update Ready' : 'Unable to Load This View'}
              </h2>
              <p className="text-xs text-[#64748B] mb-4 leading-relaxed">
                {chunkErr
                  ? 'A newer version of this page was loaded. Reload once to fetch the latest ERP modules.'
                  : 'An unexpected error interrupted this screen. You can retry, reload the page, or return home.'}
              </p>
              {detail && (
                <div className="w-full mb-5 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-[11px] font-mono text-slate-600 break-words text-left">
                  {detail}
                </div>
              )}
              <div className="w-full flex flex-col gap-2">
                <button
                  type="button"
                  onClick={this.handleManualReset}
                  className="w-full py-3 px-6 bg-[#000000] text-white font-bold rounded-xl hover:bg-slate-800 transition active:scale-95 shadow-md cursor-pointer text-sm"
                >
                  Reload Page
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={this.handleTryAgain}
                    className="py-2.5 px-4 bg-white border border-slate-200 text-slate-700 font-semibold rounded-xl hover:bg-slate-50 transition cursor-pointer text-xs"
                  >
                    Try Again
                  </button>
                  <button
                    type="button"
                    onClick={this.handleGoHome}
                    className="py-2.5 px-4 bg-white border border-slate-200 text-slate-700 font-semibold rounded-xl hover:bg-slate-50 transition cursor-pointer text-xs"
                  >
                    Return Home
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      }
      return <LogoLoader size="fullscreen" />;
    }

    return this.props.children;
  }
}
