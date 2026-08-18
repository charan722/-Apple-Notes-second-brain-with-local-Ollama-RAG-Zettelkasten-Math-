import React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export default function Toast({ toasts, onDismiss }) {
  if (!toasts || toasts.length === 0) return null;

  return (
    <div className="toast-container">
      {toasts.map((toast) => {
        const icons = {
          success: <CheckCircle2 size={16} color="#22c55e" />,
          error: <AlertCircle size={16} color="#ef4444" />,
          info: <Info size={16} color="#eab308" />
        };

        return (
          <div key={toast.id} className="toast">
            {icons[toast.type] || icons.info}
            <span>{toast.message}</span>
            <button
              onClick={() => onDismiss(toast.id)}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--text-tertiary)',
                cursor: 'pointer',
                marginLeft: '8px',
                display: 'flex',
                alignItems: 'center'
              }}
            >
              <X size={13} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
