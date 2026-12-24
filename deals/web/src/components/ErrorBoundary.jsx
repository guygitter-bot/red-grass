import { Component } from 'react';

export default class ErrorBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="mx-auto max-w-md p-8 text-center">
        <p className="font-display text-2xl">משהו השתבש</p>
        <p className="mt-2 text-sm text-muted">{String(this.state.error?.message || '')}</p>
        <button className="btn btn-main mt-6" onClick={() => location.reload()}>לטעון מחדש</button>
      </div>
    );
  }
}
