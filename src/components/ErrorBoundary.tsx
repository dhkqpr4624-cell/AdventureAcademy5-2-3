import { Component, type ErrorInfo, type ReactNode } from "react";

type ErrorBoundaryProps = {
  children: ReactNode;
};

type ErrorBoundaryState = {
  hasError: boolean;
  /** Final hotfix: the 3D (WebGL) context could not be created on this device / browser */
  webglUnavailable?: boolean;
};

/** Final hotfix: asked only after an error, to tell "this device has no WebGL" apart from other failures. */
function canCreateWebGLContext() {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {
    hasError: false,
  };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const message = error instanceof Error ? error.message : String(error);
    return { hasError: true, webglUnavailable: /webgl/i.test(message) || !canCreateWebGLContext() };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Adventure Academy에서 오류가 발생했습니다.", error, info);
  }

  private reloadApp = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <main className="error-screen" role="alert">
          <div className="screen-panel">
            <p className="eyebrow">ERROR</p>
            <h1>모험을 불러오지 못했습니다.</h1>
            {this.state.webglUnavailable ? (
              <p>이 기기나 브라우저에서 3D 화면(WebGL)을 켤 수 없습니다. 브라우저 설정에서 하드웨어 가속을 켜거나, 최신 Chrome에서 다시 열어 주세요. 저장된 진행 상황은 그대로 남아 있습니다.</p>
            ) : (
              <p>페이지를 다시 불러온 뒤 한 번 더 시도해 주세요.</p>
            )}
            <button type="button" onClick={this.reloadApp}>
              다시 불러오기
            </button>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
