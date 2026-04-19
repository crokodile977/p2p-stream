# 📡 StreamWave — P2P Live Streaming Platform

MVP стриминговой платформы с P2P распределением через WebRTC.

## Стек
- **Backend**: Node.js + Express + Socket.io + SQLite
- **Frontend**: React + Vite + TailwindCSS
- **P2P**: WebRTC (broadcaster → viewers напрямую, без медиа-сервера)

## Архитектура P2P

```
Broadcaster (камера) 
    │ WebRTC
    ├──► Viewer 1 ──► relay ──► Viewer 4
    ├──► Viewer 2
    └──► Viewer 3
    
Сигнализация: Socket.io (только SDP/ICE, не видео!)
Видео: WebRTC P2P (не через сервер)
```

## Быстрый старт

### 1. Установка зависимостей
```bash
# В корне проекта
cd server && npm install
cd ../client && npm install
```

### 2. Запуск (два терминала)
```bash
# Терминал 1 — сервер
cd server && npm run dev

# Терминал 2 — фронтенд
cd client && npm run dev
```

### 3. Открыть браузер
```
http://localhost:5173
```

## Что уже работает в MVP
- ✅ Регистрация и авторизация (JWT)
- ✅ Каталог активных стримов (real-time обновление)
- ✅ Начало стрима с превью камеры
- ✅ WebRTC P2P соединение broadcaster → зрители
- ✅ Чат стрима (Socket.io)
- ✅ Счётчик зрителей в реальном времени
- ✅ Категории и поиск
- ✅ P2P relay фреймворк (зритель → зритель)

## Что добавить дальше
- [ ] TURN сервер для работы за NAT (Coturn)
- [ ] Запись стримов (MediaRecorder → S3)
- [ ] Подписки и уведомления
- [ ] Монетизация (донаты, подписки)
- [ ] Мобильное приложение (React Native + WebRTC)
- [ ] CDN для thumbnail
- [ ] Полноценный P2P mesh с балансировкой нагрузки

## Переменные окружения (опционально)
```env
PORT=3001
JWT_SECRET=your-secret-key
CLIENT_URL=http://localhost:5173
NODE_ENV=development
```

## Структура проекта
```
p2p-stream/
├── server/
│   └── src/
│       ├── index.js        # Express + Socket.io сервер
│       ├── db.js           # SQLite БД
│       ├── signaling.js    # WebRTC сигнализация
│       └── routes/
│           ├── auth.js     # Регистрация, логин
│           └── streams.js  # CRUD стримов
└── client/
    └── src/
        ├── App.jsx         # Router + layout
        ├── lib/
        │   ├── auth.jsx    # AuthContext + API
        │   ├── socket.js   # Socket.io singleton
        │   └── peer.js     # WebRTC peer классы
        ├── pages/
        │   ├── Catalog.jsx # Главная (каталог)
        │   ├── Login.jsx
        │   ├── Register.jsx
        │   ├── Broadcast.jsx # Страница стримера
        │   └── Watch.jsx   # Страница зрителя
        └── components/
            ├── Navbar.jsx
            └── StreamCard.jsx
```
