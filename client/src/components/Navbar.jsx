import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => { logout(); navigate('/'); };

  return (
    <nav className="bg-dark-800 border-b border-dark-700 sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2 font-bold text-lg">
          <span className="text-2xl">📡</span>
          <span className="text-white">StreamWave</span>
        </Link>

        <div className="flex items-center gap-3">
          {user ? (
            <>
              <Link to="/broadcast" className="btn-primary text-sm px-3 py-1.5 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                Стримить
              </Link>
              <div className="flex items-center gap-2 text-sm text-gray-400">
                <div className="w-7 h-7 rounded-full bg-brand-600 flex items-center justify-center text-white font-bold text-xs">
                  {user.username[0].toUpperCase()}
                </div>
                <span className="hidden sm:block">{user.username}</span>
              </div>
              <button onClick={handleLogout} className="btn-ghost text-sm px-3 py-1.5">Выйти</button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn-ghost text-sm px-3 py-1.5">Войти</Link>
              <Link to="/register" className="btn-primary text-sm px-3 py-1.5">Регистрация</Link>
            </>
          )}
        </div>
      </div>
    </nav>
  );
}
