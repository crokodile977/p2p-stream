import React from 'react';
import { Link } from 'react-router-dom';

const CATEGORY_EMOJI = {
  general: '🎮', gaming: '🎮', music: '🎵', irl: '📹',
  art: '🎨', tech: '💻', sports: '⚽', talk: '🎙️'
};

export default function StreamCard({ stream }) {
  return (
    <Link to={`/watch/${stream.id}`} className="card overflow-hidden hover:border-brand-500 transition-colors group">
      {/* Thumbnail */}
      <div className="aspect-video bg-dark-700 relative overflow-hidden">
        {stream.thumbnail_url ? (
          <img src={stream.thumbnail_url} alt={stream.title} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-5xl opacity-30">
            {CATEGORY_EMOJI[stream.category] || '📡'}
          </div>
        )}
        <div className="absolute top-2 left-2 badge-live">
          <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
          LIVE
        </div>
        <div className="absolute bottom-2 right-2 bg-black/70 text-white text-xs px-1.5 py-0.5 rounded">
          👁 {stream.viewer_count}
        </div>
      </div>

      {/* Info */}
      <div className="p-3">
        <div className="flex items-center gap-2 mb-1">
          <div className="w-7 h-7 rounded-full bg-brand-600 flex items-center justify-center text-white font-bold text-xs flex-shrink-0">
            {stream.username[0].toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="font-medium text-sm truncate group-hover:text-brand-500 transition-colors">{stream.title}</p>
            <p className="text-gray-400 text-xs">{stream.username}</p>
          </div>
        </div>
        <span className="text-xs text-gray-500">{CATEGORY_EMOJI[stream.category]} {stream.category}</span>
      </div>
    </Link>
  );
}
