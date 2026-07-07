import React from "react";

export default function Alert({ type, children }) {
  const colors = {
    error: "var(--danger)",
    success: "var(--success)",
    warning: "var(--warning)",
    info: "var(--primary)",
  };
  const bg = colors[type] || colors.info;
  const style = {
    backgroundColor: `rgba(${bg.replace("var(--", "").replace(")", "")},0.12)`,
    border: `1px solid ${bg}`,
    color: bg,
  };
  return (
    <div className="alert" style={style} role="alert">
      {children}
    </div>
  );
}

