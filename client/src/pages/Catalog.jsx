import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/auth';
import { connectSocket } from '../lib/socket';
import StreamCard from '../components/StreamCard';

const CATEGORIES = [
  { id: 'all', label: 'Все' },
  { id: 'gaming', label: '🎮 Игры' },
  { id: 'music', label: '🎵 Музыка' },
  { id: 'irl', label: '📹 IRL' },
  { id: 'tech', label: '💻 Технологии' },
  { id: 'art', label: '🎨 Арт' },
  { id: 'talk', label: '🎙️ Разговоры' },
];

export default function Catalog() {
  const [streams, setStreams] = useState([]);
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const fetchStreams = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (category !== 'all') params.set('category', category);
      if (search) params.set('search', search);
      const data = await api.get(`/streams?${params}`);
      setStreams(data);
    } catch {}
    finally { setLoading(false); }
  }, [category, search]);

  useEffect(() => { fetchStreams(); }, [fetchStreams]);

  // Реалтайм обновление каталога
  useEffect(() => {
    const socket = connectSocket();

    socket.on('catalog:stream_live', fetchStreams);
    socket.on('catalog:stream_ended', ({ streamId }) => {
      setStreams(s => s.filter(x => x.id !== streamId));
    });

    return () => {
      socket.off('catalog:stream_live', fetchStreams);
      socket.off('catalog:stream_ended');
    };
  }, [fetchStreams]);

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      {/* Hero */}
      <div className="mb-8 text-center">
        <h1 className="text-4xl font-bold mb-2">📡 Прямые трансляции</h1>
        <p className="text-gray-400">P2P стриминг — нагрузка распределяется между зрителями</p>
      </div>

      {/* Search + Categories */}
      <div className="mb-6 space-y-3">
        <input
          className="w-full max-w-md"
          placeholder="🔍 Поиск стримов или стримеров..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        <div className="flex gap-2 flex-wrap">
          {CATEGORIES.map(c => (
            <button key={c.id}
              onClick={() => setCategory(c.id)}
              className={`px-3 py-1.5 rounded-full text-sm transition-colors ${category === c.id ? 'bg-brand-500 text-white' : 'bg-dark-700 text-gray-300 hover:bg-dark-600'}`}>
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array(8).fill(0).map((_, i) => (
            <div key={i} className="card overflow-hidden animate-pulse">
              <div className="aspect-video bg-dark-700" />
              <div className="p-3 space-y-2">
                <div className="h-4 bg-dark-700 rounded w-3/4" />
                <div className="h-3 bg-dark-700 rounded w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : streams.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {streams.map(s => <StreamCard key={s.id} stream={s} />)}
        </div>
      ) : (
        <div className="text-center py-20 text-gray-500">
          <p className="text-5xl mb-4">😴</p>
          <p className="text-xl font-medium mb-2">Сейчас никто не стримит</p>
          <p className="text-sm mb-6">Стань первым!</p>
          <Link to="/broadcast" className="btn-primary">Начать стрим</Link>
        </div>
      )}
    </div>
  );
}
