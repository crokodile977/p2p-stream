import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { api } from '../lib/auth';
import { connectSocket, disconnectSocket } from '../lib/socket';
import { BroadcasterPeer } from '../lib/peer';

const CATEGORIES = ['general','gaming','music','irl','tech','art','talk','sports'];

export default function Broadcast() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [phase, setPhase] = useState('setup'); // setup | preview | live
  const [form, setForm] = useState({ title: '', description: '', category: 'general' });
  const [error, setError] = useState('');
  const [stream, setStream] = useState(null);       // MediaStream
  const [streamData, setStreamData] = useState(null); // DB stream object
  const [viewerCount, setViewerCount] = useState(0);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');

  const videoRef = useRef(null);
  const peersRef = useRef({});  // viewerSocketId -> BroadcasterPeer
  const socketRef = useRef(null);
  const chatEndRef = useRef(null);

  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [chatMessages]);

  // Очистка при уходе
  useEffect(() => () => { stopEverything(); }, []);

  const startPreview = async () => {
    setError('');
    try {
      const ms = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      setStream(ms);
      if (videoRef.current) { videoRef.current.srcObject = ms; videoRef.current.muted = true; }
      setPhase('preview');
    } catch (e) {
      setError('Нет доступа к камере/микрофону: ' + e.message);
    }
  };

  const goLive = async () => {
    if (!form.title.trim()) return setError('Введи название стрима');
    setError('');

    // Создаём/обновляем стрим в БД
    const sd = await api.post('/streams', form);
    setStreamData(sd);

    // Подключаем сокет и сигнализацию
    const socket = connectSocket();
    socketRef.current = socket;

    socket.emit('broadcast:start', { streamId: sd.id, title: form.title });

    // Новый зритель хочет смотреть
    socket.on('broadcast:viewer_joined', async ({ viewerSocketId, viewerName }) => {
      console.log(`Viewer joined: ${viewerName} (${viewerSocketId})`);
      const peer = new BroadcasterPeer(socket, viewerSocketId, stream);
      peersRef.current[viewerSocketId] = peer;

      const offer = await peer.createOffer();
      socket.emit('broadcast:answer', { viewerSocketId, answer: offer }); // Отправляем offer как answer (viewer инициирует, но мы создаём peer)
    });

    // Зритель прислал offer -> broadcaster отвечает
    socket.on('broadcast:viewer_offer', async ({ viewerSocketId, offer }) => {
      let peer = peersRef.current[viewerSocketId];
      if (!peer) {
        peer = new BroadcasterPeer(socket, viewerSocketId, stream);
        peersRef.current[viewerSocketId] = peer;
      }
      await peer.pc.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await peer.pc.createAnswer();
      await peer.pc.setLocalDescription(answer);
      socket.emit('broadcast:answer', { viewerSocketId, answer });
    });

    // ICE кандидат от зрителя
    socket.on('broadcast:viewer_ice', ({ viewerSocketId, candidate }) => {
      peersRef.current[viewerSocketId]?.addIceCandidate(candidate);
    });

    socket.on('stream:viewer_count', ({ count }) => setViewerCount(count));
    socket.on('chat:message', (msg) => setChatMessages(m => [...m.slice(-200), msg]));

    setPhase('live');
  };

  const stopStream = () => {
    if (streamData && socketRef.current) {
      socketRef.current.emit('broadcast:stop', { streamId: streamData.id });
    }
    stopEverything();
    navigate('/');
  };

  const stopEverything = useCallback(() => {
    Object.values(peersRef.current).forEach(p => p.close());
    peersRef.current = {};
    stream?.getTracks().forEach(t => t.stop());
    disconnectSocket();
  }, [stream]);

  const sendChat = (e) => {
    e.preventDefault();
    if (!chatInput.trim() || !streamData) return;
    socketRef.current?.emit('chat:message', { streamId: streamData.id, text: chatInput });
    setChatInput('');
  };

  if (!user) return (
    <div className="flex items-center justify-center h-64 text-gray-400">
      <div className="text-center">
        <p className="text-2xl mb-2">🔒</p>
        <p>Войди в аккаунт, чтобы стримить</p>
      </div>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 py-6">
      {/* SETUP PHASE */}
      {phase === 'setup' && (
        <div className="max-w-lg mx-auto">
          <h1 className="text-2xl font-bold mb-6">🎬 Настройка стрима</h1>
          {error && <p className="bg-red-900/30 border border-red-700 text-red-400 rounded-lg px-4 py-2 mb-4 text-sm">{error}</p>}
          <div className="card p-6 space-y-4">
            <div>
              <label className="text-sm text-gray-400 mb-1 block">Название стрима *</label>
              <input className="w-full" placeholder="Что будешь делать?" maxLength={100}
                value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} />
            </div>
            <div>
              <label className="text-sm text-gray-400 mb-1 block">Описание</label>
              <textarea className="w-full h-20 resize-none" placeholder="Расскажи зрителям подробнее..."
                value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
            </div>
            <div>
              <label className="text-sm text-gray-400 mb-1 block">Категория</label>
              <select className="w-full" value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}>
                {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <button onClick={startPreview} className="btn-primary w-full">
              📷 Разрешить камеру и микрофон
            </button>
          </div>
        </div>
      )}

      {/* PREVIEW PHASE */}
      {phase === 'preview' && (
        <div className="max-w-2xl mx-auto">
          <h1 className="text-2xl font-bold mb-4">👀 Превью — проверь картинку</h1>
          {error && <p className="bg-red-900/30 border border-red-700 text-red-400 rounded-lg px-4 py-2 mb-4 text-sm">{error}</p>}
          <div className="card overflow-hidden mb-4">
            <video ref={videoRef} autoPlay playsInline muted className="w-full aspect-video bg-black object-cover" />
          </div>
          <div className="flex gap-3">
            <button onClick={() => { stream?.getTracks().forEach(t => t.stop()); setStream(null); setPhase('setup'); }}
              className="btn-ghost flex-1">← Назад</button>
            <button onClick={goLive} className="btn-primary flex-1 flex items-center justify-center gap-2">
              <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
              Начать стрим
            </button>
          </div>
        </div>
      )}

      {/* LIVE PHASE */}
      {phase === 'live' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Video */}
          <div className="lg:col-span-2">
            <div className="card overflow-hidden mb-3">
              <div className="relative">
                <video ref={videoRef} autoPlay playsInline muted className="w-full aspect-video bg-black object-cover" />
                <div className="absolute top-3 left-3 badge-live">
                  <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                  LIVE
                </div>
                <div className="absolute top-3 right-3 bg-black/70 px-2 py-1 rounded text-sm">
                  👁 {viewerCount} зрителей
                </div>
              </div>
            </div>
            <div className="card p-4 flex items-center justify-between">
              <div>
                <p className="font-medium">{form.title}</p>
                <p className="text-sm text-gray-400">{user.username} · {form.category}</p>
              </div>
              <button onClick={stopStream} className="btn bg-red-600 hover:bg-red-700 text-white px-4 py-2">
                ⏹ Завершить
              </button>
            </div>
          </div>

          {/* Chat */}
          <div className="card flex flex-col h-[500px] lg:h-auto">
            <div className="p-3 border-b border-dark-700 font-medium text-sm">💬 Чат</div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {chatMessages.length === 0 && (
                <p className="text-gray-500 text-sm text-center mt-8">Жди зрителей...</p>
              )}
              {chatMessages.map((m, i) => (
                <div key={i} className="text-sm">
                  <span className="text-brand-500 font-medium">{m.username}: </span>
                  <span className="text-gray-300">{m.text}</span>
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>
            <form onSubmit={sendChat} className="p-3 border-t border-dark-700 flex gap-2">
              <input className="flex-1 text-sm py-1.5" placeholder="Написать в чат..."
                value={chatInput} onChange={e => setChatInput(e.target.value)} maxLength={500} />
              <button type="submit" className="btn-primary px-3 py-1.5 text-sm">→</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
