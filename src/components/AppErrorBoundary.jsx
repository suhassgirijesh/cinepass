import { Component } from "react";

export default class AppErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, copied: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error) {
    console.error("CinePass could not render this page", error);
    this.setState({ error });
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="flex min-h-screen items-center justify-center bg-black px-6 text-white">
          <section className="max-w-md text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#ff233d]">CinePass</p>
            <h1 className="mt-4 text-2xl font-bold">This page didn’t load properly</h1>
            <p className="mt-3 text-sm leading-6 text-zinc-400">Try loading CinePass again. Your booking information is kept safe.</p>
            {this.state.error && (
              <details className="mt-5 rounded border border-white/10 bg-zinc-950 p-4 text-left">
                <summary className="cursor-pointer text-sm text-zinc-300">Show technical error</summary>
                <pre className="mt-3 max-h-48 overflow-auto whitespace-pre-wrap break-words text-xs text-zinc-400">
                  {`${this.state.error.name || "Error"}: ${this.state.error.message || "Unknown render error"}\nRoute: ${window.location.pathname}\n\n${this.state.error.stack || ""}`}
                </pre>
                <button
                  type="button"
                  onClick={async () => {
                    const details = `${this.state.error.name || "Error"}: ${this.state.error.message || "Unknown render error"}\nRoute: ${window.location.pathname}\n\n${this.state.error.stack || ""}`;
                    try {
                      await navigator.clipboard.writeText(details);
                      this.setState({ copied: true });
                    } catch (error) {
                      console.error("Could not copy the render error", error);
                    }
                  }}
                  className="mt-3 text-xs font-semibold text-[#ff5368] hover:text-white"
                >
                  {this.state.copied ? "Copied error details" : "Copy error details"}
                </button>
              </details>
            )}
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
