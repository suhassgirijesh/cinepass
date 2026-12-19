import { Component } from "react";

export default class AppErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error) {
    console.error("CinePass could not render this page", error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="flex min-h-screen items-center justify-center bg-black px-6 text-white">
          <section className="max-w-md text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#ff233d]">CinePass</p>
            <h1 className="mt-4 text-2xl font-bold">This page didn’t load properly</h1>
            <p className="mt-3 text-sm leading-6 text-zinc-400">Try loading CinePass again. Your booking information is kept safe.</p>
            <button type="button" onClick={() => window.location.reload()} className="mt-6 bg-[#ff1736] px-5 py-3 text-sm font-bold transition hover:bg-[#d90024]">
              Reload CinePass
            </button>
          </section>
        </main>
      );
    }

    return this.props.children;
  }
}
