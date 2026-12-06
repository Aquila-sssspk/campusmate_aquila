import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

const ToastContext = createContext(null);
const TOAST_DURATION_MS = 2800;

export function ToastProvider({ children }) {
  const [toast, setToast] = useState({ message: "", visible: false, type: "info" });
  const timer = useRef(null);

  const showToast = useCallback((message, type = "info") => {
    clearTimeout(timer.current);
    setToast({ message, visible: true, type });
    timer.current = setTimeout(() => setToast((t) => ({ ...t, visible: false })), TOAST_DURATION_MS);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      <div
        className={`toast toast-${toast.type} ${toast.visible ? "show" : ""}`}
        role="status"
        aria-live="polite"
      >
        {toast.message}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside <ToastProvider>");
  return context;
}
