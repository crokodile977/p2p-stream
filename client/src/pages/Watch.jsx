import React, { useState, useEffect, useRef } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { api, useAuth } from '../lib/auth';
import { connectSocket } from '../lib/socket';
import { initiateViewerConnection } from '../lib/peer';

export default function Watch() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [streamInfo, setStreamInfo] = useState(null);
  const [status, setStatus] = useState('loading'); // loading | connecting | watching | ended | error
  const [viewerCount, setViewerCount] = useState(0);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [p2pInfo, setP2pInfo] = useState({ mode: '—', peers: 0 });

  const videoRef = useRef(null);
  const peerRef = useRef(null);
  const socketRef = useRef(null);
  const chatEndRef = useRef(null);

  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [chatMessages]);

  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      // Загружаем инфо о стриме
      try {
        const info = await api.get(`/streams/${id}`);
        if (cancelled) return;
        if (info.status !== 'live') { setStatus('ended'); return; }
        setStreamInfo(info);
        setViewerCount(info.viewer_count);
      } catch { setStatus('error'); return; }

      // Подключаем сокет
      const socket = connectSocket();
      socketRef.current = socket;
      setStatus('connecting');

      // Присоединяемся к комнате стрима
      socket.emit('viewer:join', { streamId: id });

      // Инициируем WebRTC соединение с broadcaster'ом
      try {
        const peer = await initiateViewerConnection(socket, id, (mediaStream) => {
          if (videoRef.current) {
            videoRef.current.srcObject = mediaStream;
            videoRef.current.play().catch(() => {});
          }
          setStatus('watching');
          setP2pInfo({ mode: 'Broadcaster → Ты', peers: 1 });
        });
        peerRef.current = peer;

        // Broadcaster ответил нашим WebRTC offer'ом
        socket.on('viewer:answer', async ({ answer }) => {
          await peer.handleAnswer(answer);
        });

        // ICE кандидаты от broadcaster'а
        socket.on('viewer:ice', ({ candidate }) => {
          peer.addIceCandidate(candidate);
        });

      } catch (e) {
        console.error('WebRTC error:', e);
        setStatus('error');
        return;
      }

      // Стрим завершён
      socket.on('stream:ended', () => {
        setStatus('ended');
        peerRef.current?.close();
      });

      // Счётчик зрителей
      socket.on('stream:viewer_count', ({ count }) => setViewerCount(count));

      // Чат
      socket.on('chat:message', (msg) => setChatMessages(m => [...m.slice(-200), msg]));

      // P2P relay: запрашиваем пиров для снижения нагрузки на broadcaster
      setTimeout(() => {
        if (!cancelled) socket.emit('relay:request_peers', { streamId: id });
      }, 3000);

      socket.on('relay:peers', ({ peers }) => {
        if (peers.length > 0) {
          setP2pInfo(p => ({ ...p, mode: 'P2P сеть', peers: peers.length + 1 }));
        }
      });
    };

    init();
    return () => {
      cancelled = true;
      peerRef.current?.close();
      socketRef.current?.off('viewer:answer');
      socketRef.current?.off('viewer:ice');
      socketRef.current?.off('stream:ended');
      socketRef.current?.off('stream:viewer_count');
      socketRef.current?.off('chat:message');
      socketRef.current?.off('relay:peers');
    };
  }, [id]);

  const sendChat = (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    socketRef.current?.emit('chat:message', { streamId: id, text: chatInput });
    setChatInput('');
  };

  if (status === 'loading') return (
    <div className="flex items-center justify-center h-64">
      <div className="text-center text-gray-400">
        <div className="w-10 h-10 border-2 border-brand-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p>Загружаем стрим...</p>
      </div>
    </div>
  );

  if (status === 'ended') return (
    <div className="flex items-center justify-center h-64">
      <div className="text-center">
        <p className="text-4xl mb-3">📺</p>
        <p className="text-xl font-medium mb-2">Стрим завершён</p>
        <Link to="/" className="btn-primary">← В каталог</Link>
      </div>
    </div>
  );

  if (status === 'error') return (
    <div className="flex items-center justify-center h-64">
      <div className="text-center">
        <p className="text-4xl mb-3">❌</p>
        <p className="text-xl font-medium mb-2">Не удалось подключиться</p>
        <button onClick={() => navigate(0)} className="btn-primary mr-2">Попробовать снова</button>
        <Link to="/" className="btn-ghost">← Каталог</Link>
      </div>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 py-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">

        {/* Video + info */}
        <div className="lg:col-span-2">
          <div className="card overflow-hidden mb-3 relative bg-black">
            <video ref={videoRef} autoPlay playsInline controls
              className="w-full aspect-video object-contain" />
            {status === 'connecting' && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/80">
                <div className="text-center">
                  <div className="w-10 h-10 border-2 border-brand-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                  <p className="text-sm text-gray-400">Устанавливаем P2P соединение...</p>
                </div>
              </div>
            )}
          </div>

          {/* Stream info */}
          {streamInfo && (
            <div className="card p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="badge-live">● LIVE</span>
                    <h1 className="font-bold text-lg">{streamInfo.title}</h1>
                  </div>
                  <p className="text-gray-400 text-sm">{streamInfo.username} · {streamInfo.category}</p>
                  {streamInfo.description && <p className="text-gray-300 text-sm mt-2">{streamInfo.description}</p>}
                </div>
                <div className="text-right text-sm text-gray-400 flex-shrink-0">
                  <p>👁 {viewerCount} смотрят</p>
                </div>
              </div>
              {/* P2P status */}
              <div className="mt-3 pt-3 border-t border-dark-700 flex items-center gap-2 text-xs text-gray-500">
                <span className={`w-2 h-2 rounded-full ${status === 'watching' ? 'bg-green-500' : 'bg-yellow-500'}`} />
                <span>Соединение: {p2pInfo.mode}</span>
                {p2pInfo.peers > 1 && <span>· {p2pInfo.peers} пира в сети</span>}
              </div>
            </div>
          )}
        </div>

        {/* Chat */}
        <div className="card flex flex-col" style={{ height: '520px' }}>
          <div className="p-3 border-b border-dark-700 font-medium text-sm flex items-center justify-between">
            <span>💬 Чат стрима</span>
            <span className="text-gray-500 text-xs">{chatMessages.length} сообщений</span>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {chatMessages.length === 0 && (
              <p className="text-gray-500 text-sm text-center mt-8">Будь первым в чате!</p>
            )}
            {chatMessages.map((m, i) => (
              <div key={i} className="text-sm break-words">
                <span className="text-brand-500 font-medium">{m.username}: </span>
                <span className="text-gray-300">{m.text}</span>
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>
          <form onSubmit={sendChat} className="p-3 border-t border-dark-700 flex gap-2">
            {user ? (
              <>
                <input className="flex-1 text-sm py-1.5" placeholder="Написать..."
                  value={chatInput} onChange={e => setChatInput(e.target.value)} maxLength={500} />
                <button type="submit" className="btn-primary px-3 py-1.5 text-sm">→</button>
              </>
            ) : (
              <Link to="/login" className="w-full text-center text-sm text-gray-400 py-2 hover:text-brand-500">
                Войди, чтобы писать в чат
              </Link>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
