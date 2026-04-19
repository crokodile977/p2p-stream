// STUN servers (Google public + fallback)
const ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    // Добавь свой TURN сервер для продакшена:
    // { urls: 'turn:yourserver.com', username: 'user', credential: 'pass' }
  ]
};

// ─── Broadcaster side ────────────────────────────────────────────────────────

export class BroadcasterPeer {
  constructor(socket, viewerSocketId, stream) {
    this.socket = socket;
    this.viewerSocketId = viewerSocketId;
    this.pc = new RTCPeerConnection(ICE_SERVERS);

    // Добавляем треки (видео + аудио)
    stream.getTracks().forEach(track => this.pc.addTrack(track, stream));

    // ICE кандидаты → зрителю
    this.pc.onicecandidate = ({ candidate }) => {
      if (candidate) {
        socket.emit('broadcast:ice', { viewerSocketId, candidate });
      }
    };

    this.pc.onconnectionstatechange = () => {
      console.log(`Peer [${viewerSocketId}] state: ${this.pc.connectionState}`);
    };
  }

  async createOffer() {
    const offer = await this.pc.createOffer();
    await this.pc.setLocalDescription(offer);
    return offer;
  }

  async handleAnswer(answer) {
    await this.pc.setRemoteDescription(new RTCSessionDescription(answer));
  }

  async addIceCandidate(candidate) {
    try { await this.pc.addIceCandidate(new RTCIceCandidate(candidate)); } catch {}
  }

  close() { this.pc.close(); }
}

// ─── Viewer side ─────────────────────────────────────────────────────────────

export class ViewerPeer {
  constructor(socket, streamId, onStream) {
    this.socket = socket;
    this.streamId = streamId;
    this.onStream = onStream;
    this.pc = new RTCPeerConnection(ICE_SERVERS);

    this.pc.ontrack = (event) => {
      onStream(event.streams[0]);
    };

    this.pc.onicecandidate = ({ candidate }) => {
      if (candidate) {
        socket.emit('viewer:ice', { streamId, candidate });
      }
    };

    this.pc.onconnectionstatechange = () => {
      console.log(`Viewer peer state: ${this.pc.connectionState}`);
    };
  }

  async handleOffer(offer) {
    await this.pc.setRemoteDescription(new RTCSessionDescription(offer));
    const answer = await this.pc.createAnswer();
    await this.pc.setLocalDescription(answer);
    this.socket.emit('viewer:offer', { streamId: this.streamId, offer: this.pc.localDescription });
    return answer;
  }

  async handleAnswer(answer) {
    await this.pc.setRemoteDescription(new RTCSessionDescription(answer));
  }

  async addIceCandidate(candidate) {
    try { await this.pc.addIceCandidate(new RTCIceCandidate(candidate)); } catch {}
  }

  close() { this.pc.close(); }
}

// Viewer инициирует WebRTC к broadcaster
export async function initiateViewerConnection(socket, streamId, onStream) {
  const peer = new ViewerPeer(socket, streamId, onStream);

  // Создаём offer
  peer.pc.addTransceiver('video', { direction: 'recvonly' });
  peer.pc.addTransceiver('audio', { direction: 'recvonly' });

  const offer = await peer.pc.createOffer();
  await peer.pc.setLocalDescription(offer);

  socket.emit('viewer:offer', { streamId, offer });

  return peer;
}
