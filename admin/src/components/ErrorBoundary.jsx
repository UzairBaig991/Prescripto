import { Component } from 'react';

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error) {
    console.error('Portal ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F8F9FD] px-4">
          <div className="max-w-md w-full rounded-2xl border bg-white p-8 text-center shadow-sm">
            <h1 className="text-xl font-semibold text-gray-900">Portal encountered an error</h1>
            <p className="mt-2 text-sm text-gray-600">
              Something went wrong while loading this view. Click below to reload.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 rounded-full bg-primary px-6 py-2.5 text-sm font-medium text-white"
            >
              Reload Portal
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
