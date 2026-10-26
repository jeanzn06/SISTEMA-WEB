import { Component } from "react";

export default class ErrorPantalla extends Component {
  state = { error: false };

  static getDerivedStateFromError() {
    return { error: true };
  }

  componentDidCatch(error, info) {
    console.error("No fue posible mostrar la pantalla:", error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main role="alert" style={{ maxWidth: 520, margin: "15vh auto", padding: 28, fontFamily: "Arial, sans-serif", color: "#173d2e", background: "#fff", borderRadius: 16, boxShadow: "0 8px 30px #0002" }}>
        <h1>No pudimos mostrar esta pantalla</h1>
        <p>Ocurrió un problema inesperado. Recarga la página para volver a intentarlo. Si estabas guardando información, verifica si se guardó antes de repetir la operación.</p>
        <button type="button" onClick={() => window.location.reload()} style={{ padding: "10px 18px", background: "#e3b23c", color: "#173d2e", border: 0, borderRadius: 8, cursor: "pointer", fontWeight: 700 }}>Recargar página</button>
      </main>
    );
  }
}
