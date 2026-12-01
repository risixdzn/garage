import { Component, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { i18n } from "@/i18n";
import { goTo, paths } from "./router";

function reloadAtGarage() {
  goTo(paths.garage);
  location.reload();
}

interface State {
  error: Error | null;
}

/** If a screen crashes, say so and offer a way back, instead of leaving a blank page. Data is not touched. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    // a class component cannot use the translation hook; the shared instance works the same
    const t = i18n.t;
    return (
      <main className="mx-auto flex min-h-dvh max-w-2xl flex-col items-start justify-center gap-3 px-6">
        <h1 className="font-display text-2xl font-bold">{t("errorScreen.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("errorScreen.description")}</p>
        <p className="break-all text-xs text-muted-foreground">{this.state.error.message}</p>
        <Button onClick={reloadAtGarage}>{t("errorScreen.reload")}</Button>
      </main>
    );
  }
}
