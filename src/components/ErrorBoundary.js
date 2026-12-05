import React from "react";

// Ошибка при отрисовке не должна оставлять пустую страницу. Ловим её, пишем в
// консоль и рисуем приложение заново (данные — в памяти и кэше, всё на месте).
// Если падает снова и снова — показываем кнопку «Reload».
const RETRY_LIMIT = 3;
const RETRY_WINDOW_MS = 10000;

export default class ErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = {failed: false, attempt: 0, gaveUp: false};
        this.crashes = [];
        this.retryTimer = 0;
    }

    static getDerivedStateFromError() {
        return {failed: true};
    }

    componentDidCatch(error, info) {
        console.error("Render error:", error, info?.componentStack);
        const now = Date.now();
        this.crashes = this.crashes.filter((t) => now - t < RETRY_WINDOW_MS);
        this.crashes.push(now);
        if (this.crashes.length > RETRY_LIMIT) {
            this.setState({gaveUp: true});
            return;
        }
        clearTimeout(this.retryTimer);
        this.retryTimer = setTimeout(() => {
            this.setState((s) => ({failed: false, attempt: s.attempt + 1}));
        }, 50);
    }

    componentWillUnmount() {
        clearTimeout(this.retryTimer);
    }

    render() {
        if (this.state.gaveUp) {
            return (
                <div style={{
                    minHeight: "100vh",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 14,
                    color: "#fff",
                    background: "#08211c",
                    fontFamily: "inherit",
                }}>
                    <div>Something went wrong</div>
                    <button
                        type="button"
                        onClick={() => window.location.reload()}
                        style={{
                            padding: "8px 18px",
                            borderRadius: 10,
                            border: "1px solid rgba(255,255,255,0.25)",
                            background: "rgba(255,255,255,0.08)",
                            color: "#fff",
                            cursor: "pointer",
                            font: "inherit",
                        }}
                    >
                        Reload
                    </button>
                </div>
            );
        }
        if (this.state.failed) return null;
        return <React.Fragment key={this.state.attempt}>{this.props.children}</React.Fragment>;
    }
}
