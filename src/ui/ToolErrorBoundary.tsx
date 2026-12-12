import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ToolErrorBoundaryProps {
  readonly children: ReactNode;
  /** The page's address: another page starts afresh. */
  readonly resetKey: string;
  readonly message: string;
  readonly reload: string;
}

interface ToolErrorBoundaryState {
  readonly failed: boolean;
}

/**
 * Around a tool page: if the tool throws while drawing, a short message takes its place
 * instead of a blank page; the sidebar and the top bar stay. Nothing is sent anywhere.
 */
export class ToolErrorBoundary extends Component<ToolErrorBoundaryProps, ToolErrorBoundaryState> {
  override state: ToolErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): ToolErrorBoundaryState {
    return { failed: true };
  }

  override componentDidUpdate(previous: ToolErrorBoundaryProps): void {
    if (this.state.failed && previous.resetKey !== this.props.resetKey) {
      this.setState({ failed: false });
    }
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    // Kept on the device's console only, for whoever debugs it.
    console.error(error, info.componentStack);
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="tool-error" role="alert">
        <p>{this.props.message}</p>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            window.location.reload();
          }}
        >
          {this.props.reload}
        </button>
      </div>
    );
  }
}
