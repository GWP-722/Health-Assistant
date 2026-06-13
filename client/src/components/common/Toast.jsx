import { useState, useEffect, useCallback, useRef } from 'react';
import { listen } from '../../utils/toast.js';
import { CheckCircle2, XCircle, Info } from 'lucide-react';
import './Toast.css';

const icons = {
  success: CheckCircle2,
  error: XCircle,
  info: Info,
};

export default function ToastContainer() {
  const [items, setItems] = useState([]);
  const timersRef = useRef({});

  const remove = useCallback((id) => {
    setItems(prev => prev.map(item => item.id === id ? { ...item, exiting: true } : item));
    setTimeout(() => setItems(prev => prev.filter(item => item.id !== id)), 260);
  }, []);

  useEffect(() => {
    return listen(({ id, message, type, duration }) => {
      setItems(prev => [...prev, { id, message, type }]);
      if (timersRef.current[id]) clearTimeout(timersRef.current[id]);
      timersRef.current[id] = setTimeout(() => remove(id), duration);
    });
  }, [remove]);

  return (
    <div className="toast-container">
      {items.map(({ id, message, type, exiting }) => {
        const Icon = icons[type] || icons.info;
        return (
          <div key={id} className={`toast-item toast-${type}${exiting ? ' toast-exit' : ''}`}>
            <Icon size={16} />
            <span>{message}</span>
          </div>
        );
      })}
    </div>
  );
}
