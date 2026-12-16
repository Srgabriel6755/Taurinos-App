import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { erro: null };
  }

  static getDerivedStateFromError(erro) {
    return { erro };
  }

  render() {
    if (this.state.erro) {
      return (
        <div
          style={{
            padding: '20px',
            fontFamily: 'system-ui, sans-serif',
            background: '#fff1f2',
            color: '#881337',
            minHeight: '100dvh',
            boxSizing: 'border-box',
          }}
        >
          <h2 style={{ marginTop: 0 }}>Erro ao carregar o Taurinos</h2>
          <pre style={{ whiteSpace: 'pre-wrap', fontSize: '12.5px' }}>
            {String(this.state.erro?.message || this.state.erro)}
          </pre>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              marginTop: '12px',
              padding: '10px 14px',
              borderRadius: '8px',
              border: 'none',
              background: '#15803d',
              color: '#ffffff',
              fontWeight: 700,
            }}
          >
            Recarregar aplicativo
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
