import { Component, type ReactNode } from 'react';
import { logError } from '../lib/errorLog';

/** 渲染异常兜底：避免整页白屏，展示可复制的错误信息与重试按钮 */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: { componentStack?: string }) {
    logError('render', `${error.message}\n${info.componentStack || ''}`);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="crash">
        <div className="crash-glyph">💥</div>
        <div className="crash-title">页面出错了</div>
        <div className="crash-msg">{error.message}</div>
        <button className="crash-btn" onClick={() => this.setState({ error: null })}>重试</button>
        <button
          className="crash-btn ghost"
          onClick={() => { location.hash = ''; location.reload(); }}
        >重启应用</button>
      </div>
    );
  }
}
