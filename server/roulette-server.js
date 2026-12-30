const http = require('http');
const { Server } = require('socket.io');

const PORT = process.env.PORT || 3001;

const BASE_STUN_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];
const TURN_CACHE_TTL_MS = 10 * 60 * 1000;
let cachedTurnPayload = null;
let turnInflightPromise = null;
const turnIpBuckets = new Map();

function allowTurnIp(ip) {
  const now = Date.now();
  let bucket = turnIpBuckets.get(ip);
  if (!bucket || now - bucket.windowStart >= 60_000) {
    bucket = { count: 1, windowStart: now };
    turnIpBuckets.set(ip, bucket);
    return true;
  }
  if (bucket.count >= 40) return false;
  bucket.count += 1;
  return true;
}

async function getTurnPayload() {
  const now = Date.now();
  if (cachedTurnPayload && now < cachedTurnPayload.expiresAt) {
    return cachedTurnPayload.data;
  }
  if (turnInflightPromise) return turnInflightPromise;

  turnInflightPromise = (async () => {
    const tokenId = process.env.CLOUDFLARE_TURN_TOKEN_ID && process.env.CLOUDFLARE_TURN_TOKEN_ID.trim();
    const apiToken = process.env.CLOUDFLARE_TURN_API_TOKEN && process.env.CLOUDFLARE_TURN_API_TOKEN.trim();
    const ttl = 86400;
    const collected = [...BASE_STUN_SERVERS];
    const providers = [];

    if (tokenId && apiToken) {
      try {
        const res = await fetch(
          `https://rtc.live.cloudflare.com/v1/turn/keys/${tokenId}/credentials/generate-ice-servers`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${apiToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ ttl }),
            signal: AbortSignal.timeout(4000),
          }
        );
        if (res.ok) {
          const cf = await res.json();
          const servers = Array.isArray(cf?.iceServers)
            ? cf.iceServers
            : cf?.iceServers
            ? [cf.iceServers]
            : [];
          if (servers.length > 0) {
            collected.push(...servers);
            providers.push('cloudflare');
          }
        }
      } catch (err) {
        console.warn('[Signaling /turn] Cloudflare fetch failed:', err?.message || err);
      }
    }

    if (providers.length === 0) {
      providers.push('stun-only');
    }

    const payload = { iceServers: collected, providers, ttl };
    if (providers.some((p) => p !== 'stun-only')) {
      cachedTurnPayload = { data: payload, expiresAt: Date.now() + TURN_CACHE_TTL_MS };
    }
    return payload;
  })().finally(() => {
    turnInflightPromise = null;
  });

  return turnInflightPromise;
}

// Create HTTP server for health checks & Socket.IO mounting
const server = http.createServer(async (req, res) => {
  // CORS headers for HTTP endpoints
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');

  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  const reqPath = (req.url || '/').split('?')[0];

  if (reqPath === '/health' || reqPath === '/') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        status: 'ok',
        service: 'supertime-roulette-signaling',
        connections: io.engine.clientsCount,
        queued: queue.length,
        activeMatches: activeMatches.size,
        uptime: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
      })
    );
    return;
  }

  if (reqPath === '/turn') {
    const clientIp =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : '') ||
      req.socket?.remoteAddress ||
      'unknown';
    if (!allowTurnIp(clientIp)) {
      res.writeHead(429, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Rate limit exceeded' }));
      return;
    }
    const payload = await getTurnPayload();
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store, max-age=0' });
    res.end(JSON.stringify(payload));
    return;
  }

  res.writeHead(404);
  res.end('Not Found');
});

const DEBUG_SIGNALING = process.env.DEBUG_SIGNALING === 'true';
function logDebug(...args) {
  if (DEBUG_SIGNALING) console.log(...args);
}

// Configure Socket.IO server with high-performance WebSockets & bounded frame buffer
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
    credentials: true,
  },
  pingTimeout: 20000,
  pingInterval: 10000,
  maxHttpBufferSize: 64 * 1024,
  transports: ['websocket', 'polling'],
});

// Optional horizontal scaling adapter when REDIS_URL + @socket.io/redis-adapter are present
if (process.env.REDIS_URL) {
  try {
    const { createAdapter } = require('@socket.io/redis-adapter');
    const { createClient } = require('redis');
    const pubClient = createClient({ url: process.env.REDIS_URL });
    const subClient = pubClient.duplicate();
    Promise.all([pubClient.connect(), subClient.connect()])
      .then(() => {
        io.adapter(createAdapter(pubClient, subClient));
        console.log('[Roulette Server] Socket.IO Redis Adapter connected for multi-node scaling.');
      })
      .catch((err) => console.warn('[Roulette Server] Redis adapter skipped:', err?.message || err));
  } catch {
    // Package optional in single-node dev
  }
}

// State storage
// queue: Array<{ socketId: string, peerId: string, recentPeers: string[], joinedAt: number }>
const queue = [];

// activeMatches: Map<roomId, { peerA: { socketId, peerId }, peerB: { socketId, peerId }, extensions: { [socketId]: boolean } }>
const activeMatches = new Map();

// Map<socketId, roomId>
const socketToRoom = new Map();

// Map<socketId, { peerId: string, recentPeers: string[] }>
const socketMeta = new Map();

// Map<pairKey, timestamp> to enforce cooldown on rematches between same 2 peers (pruned periodically)
const lastPairMatchTime = new Map();

// Map<socketId, timestamp> for rate-limiting queue joins
const lastQueueJoinTime = new Map();

// Per-socket sliding rate limiter buckets: Map<`${socketId}:${event}`, { count: number, resetAt: number }>
const socketBuckets = new Map();

function allowSocketEvent(socketId, event, maxCount, windowMs) {
  const key = `${socketId}:${event}`;
  const now = Date.now();
  const entry = socketBuckets.get(key);
  if (!entry || now >= entry.resetAt) {
    socketBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxCount) return false;
  entry.count += 1;
  return true;
}

const MAX_MATCH_SCAN = 100;

/**
 * Helper to execute a match between newUser and candidate
 */
function executeMatch(newUser, candidate, candidateIndex) {
  const { socketId: newSocketId, peerId: newPeerId } = newUser;
  const newSocket = io.sockets.sockets.get(newSocketId);
  const candidateSocket = io.sockets.sockets.get(candidate.socketId);
  if (!newSocket || !newSocket.connected || !candidateSocket || !candidateSocket.connected) {
    return false;
  }

  // Remove candidate from queue
  queue.splice(candidateIndex, 1);

  const roomId = `room_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const pairKey = [newPeerId, candidate.peerId].sort().join(':');
  lastPairMatchTime.set(pairKey, Date.now());

  // Store active match info
  activeMatches.set(roomId, {
    peerA: { socketId: newSocketId, peerId: newPeerId, meta: newUser },
    peerB: { socketId: candidate.socketId, peerId: candidate.peerId, meta: candidate },
    extensions: {
      [newSocketId]: false,
      [candidate.socketId]: false,
    },
  });

  socketToRoom.set(newSocketId, roomId);
  socketToRoom.set(candidate.socketId, roomId);

  // Join Socket.IO room
  newSocket.join(roomId);
  candidateSocket.join(roomId);

  const callMode = newUser.mode || candidate.mode || 'video';
  console.log(`[Roulette Server] MATCH (${callMode}): ${newPeerId} (initiator) <-> ${candidate.peerId} (receiver) in ${roomId}`);

  // Notify Initiator (User A)
  newSocket.emit('matched', {
    roomId,
    partnerId: candidate.peerId,
    role: 'initiator',
    mode: callMode,
    partnerMeta: {
      isCreator: candidate.isCreator || false,
      plan: candidate.plan || 'free',
      username: candidate.username || '',
      creatorEmail: candidate.creatorEmail || '',
      videoRate: candidate.videoRate || 0,
      showPrice: !!candidate.showPrice,
      activity: candidate.activity || '',
      location: candidate.location || '',
      profileImage: candidate.profileImage || '',
      displayName: candidate.displayName || 'Stranger',
    },
  });

  // Notify Receiver (User B)
  candidateSocket.emit('matched', {
    roomId,
    partnerId: newPeerId,
    role: 'receiver',
    mode: callMode,
    partnerMeta: {
      isCreator: newUser.isCreator || false,
      plan: newUser.plan || 'free',
      username: newUser.username || '',
      creatorEmail: newUser.creatorEmail || '',
      videoRate: newUser.videoRate || 0,
      showPrice: !!newUser.showPrice,
      activity: newUser.activity || '',
      location: newUser.location || '',
      profileImage: newUser.profileImage || '',
      displayName: newUser.displayName || 'Stranger',
    },
  });

  return true;
}

function getTierRank(plan) {
  if (plan === 'pro_plus' || plan === 'enterprise') return 2;
  if (plan === 'pro') return 1;
  return 0;
}

/**
 * Attempt to match a user with the highest-priority eligible stranger in queue
 * Pass 1: Prioritize new strangers (anti-rematch filter)
 * Pass 2 (Fallback): If no new peer available (e.g. 2 users testing or low traffic pool), allow rematch after 2s cooldown
 */
function attemptMatch(newUser) {
  const { socketId: newSocketId, peerId: newPeerId, recentPeers: newRecents = [], mode: newMode = 'video', preferPeerId = '' } = newUser;
  const newSocket = io.sockets.sockets.get(newSocketId);
  if (!newSocket || !newSocket.connected) return false;

  // Pass 0: Explicit Back / Rewind request to reunite with a previous partner if waiting in queue
  if (preferPeerId) {
    for (let i = 0; i < queue.length; i++) {
      const candidate = queue[i];
      if (candidate.peerId !== preferPeerId || candidate.socketId === newSocketId) continue;
      if ((candidate.mode || 'video') !== newMode) continue;
      const candidateSocket = io.sockets.sockets.get(candidate.socketId);
      if (!candidateSocket || !candidateSocket.connected) {
        queue.splice(i, 1);
        i--;
        continue;
      }
      return executeMatch(newUser, candidate, i);
    }
  }

  // Pass 1: Find a candidate not in recentPeers and matching the media mode (bounded scan for O(1) latency at scale)
  let scannedPass1 = 0;
  for (let i = 0; i < queue.length && scannedPass1 < MAX_MATCH_SCAN; i++) {
    const candidate = queue[i];

    // Skip self
    if (candidate.socketId === newSocketId || candidate.peerId === newPeerId) continue;

    // Filter by media mode: audio only with audio only, video with video
    const candidateMode = candidate.mode || 'video';
    if (candidateMode !== newMode) continue;

    scannedPass1++;
    const candidateSocket = io.sockets.sockets.get(candidate.socketId);
    if (!candidateSocket || !candidateSocket.connected) {
      queue.splice(i, 1);
      i--;
      continue;
    }

    const isCandidateRecentForNew = newRecents.includes(candidate.peerId);
    const isNewRecentForCandidate = candidate.recentPeers && candidate.recentPeers.includes(newPeerId);

    if (!isCandidateRecentForNew && !isNewRecentForCandidate) {
      return executeMatch(newUser, candidate, i);
    }
  }

  // Pass 2 (Fallback): If no new peer found, match with available waiting candidate (rematch)
  // Only if media modes match and at least 2000ms have elapsed since their last match together
  let scannedPass2 = 0;
  for (let i = 0; i < queue.length && scannedPass2 < MAX_MATCH_SCAN; i++) {
    const candidate = queue[i];

    // Skip self
    if (candidate.socketId === newSocketId || candidate.peerId === newPeerId) continue;

    // Filter by media mode
    const candidateMode = candidate.mode || 'video';
    if (candidateMode !== newMode) continue;

    scannedPass2++;

    const candidateSocket = io.sockets.sockets.get(candidate.socketId);
    if (!candidateSocket || !candidateSocket.connected) {
      queue.splice(i, 1);
      i--;
      continue;
    }

    const pairKey = [newPeerId, candidate.peerId].sort().join(':');
    const lastMatch = lastPairMatchTime.get(pairKey) || 0;
    const timeSinceLastMatch = Date.now() - lastMatch;

    // Enforce 2s cooldown so devices cleanly tear down the previous WebRTC session
    if (timeSinceLastMatch < 2000) {
      continue;
    }

    console.log(`[Roulette Server] Matching via fallback pool (${newMode}, rematch after ${timeSinceLastMatch}ms): ${newPeerId} <-> ${candidate.peerId}`);
    return executeMatch(newUser, candidate, i);
  }

  return false;
}

/**
 * Remove user from matchmaking queue (by socketId and optional peerId)
 */
function removeFromQueue(socketId, peerId = null) {
  for (let i = queue.length - 1; i >= 0; i--) {
    if (queue[i].socketId === socketId || (peerId && queue[i].peerId === peerId)) {
      queue.splice(i, 1);
    }
  }
}

/**
 * Tear down room and notify remaining peer
 */
function cleanupRoom(roomId, disconnectedSocketId = null) {
  const match = activeMatches.get(roomId);
  if (!match) return;

  const { peerA, peerB } = match;

  socketToRoom.delete(peerA.socketId);
  socketToRoom.delete(peerB.socketId);
  activeMatches.delete(roomId);

  const socketA = io.sockets.sockets.get(peerA.socketId);
  const socketB = io.sockets.sockets.get(peerB.socketId);

  if (socketA) socketA.leave(roomId);
  if (socketB) socketB.leave(roomId);

  console.log(`[Roulette Server] Room closed: ${roomId}`);
}

/**
 * Throttled online count broadcast (prevents O(N^2) connect/disconnect storm at 10k-100k scale)
 */
let statsDirty = false;
function broadcastOnlineStats() {
  statsDirty = true;
}

setInterval(() => {
  if (!statsDirty) return;
  statsDirty = false;
  const activeCount = io.engine ? io.engine.clientsCount : io.sockets.sockets.size;
  io.emit('online_count', {
    count: Math.max(1, activeCount),
    queued: queue.length,
    activeMatches: activeMatches.size,
  });
}, 5000);

io.on('connection', (socket) => {
  logDebug(`[Roulette Server] Client connected: ${socket.id}`);

  // Emit online count immediately to the joining socket, and batch-notify peers
  socket.emit('online_count', {
    count: Math.max(1, io.engine ? io.engine.clientsCount : io.sockets.sockets.size),
    queued: queue.length,
    activeMatches: activeMatches.size,
  });
  broadcastOnlineStats();

  // 1. Join matchmaking queue
  socket.on('join_queue', (data = {}) => {
    const {
      peerId,
      recentPeers = [],
      isCreator = false,
      plan = 'free',
      username = '',
      creatorEmail = '',
      videoRate = 0,
      showPrice = false,
      activity = '',
      location = '',
      profileImage = '',
      displayName = 'Stranger',
      mode = 'video',
      preferPeerId = '',
    } = data;
    if (!peerId) return;

    // Rate-limit queue join spam per socket
    const lastJoin = lastQueueJoinTime.get(socket.id) || 0;
    if (Date.now() - lastJoin < 800) {
      return;
    }
    lastQueueJoinTime.set(socket.id, Date.now());

    const userMode = mode === 'audio' ? 'audio' : 'video';
    const userPlan = typeof plan === 'string' && ['free', 'pro', 'pro_plus', 'enterprise'].includes(plan)
      ? plan
      : 'free';

    socketMeta.set(socket.id, {
      peerId,
      recentPeers,
      isCreator,
      plan: userPlan,
      username,
      creatorEmail,
      videoRate,
      showPrice: !!showPrice,
      activity: typeof activity === 'string' ? activity.slice(0, 32) : '',
      location: typeof location === 'string' ? location.slice(0, 60) : '',
      profileImage: typeof profileImage === 'string' ? profileImage.slice(0, 500) : '',
      displayName,
      mode: userMode,
    });

    // If currently registered in a room, clean it up silently without triggering cascading peer_left
    const existingRoom = socketToRoom.get(socket.id);
    if (existingRoom) {
      cleanupRoom(existingRoom, socket.id);
    }

    // Ensure not already in queue (clean by both socket.id and peerId)
    removeFromQueue(socket.id, peerId);

    const userObj = {
      socketId: socket.id,
      peerId,
      recentPeers,
      isCreator,
      plan: userPlan,
      tierRank: getTierRank(userPlan),
      username,
      creatorEmail,
      videoRate,
      showPrice: !!showPrice,
      activity: typeof activity === 'string' ? activity.slice(0, 32) : '',
      location: typeof location === 'string' ? location.slice(0, 60) : '',
      profileImage: typeof profileImage === 'string' ? profileImage.slice(0, 500) : '',
      displayName,
      mode: userMode,
      preferPeerId: typeof preferPeerId === 'string' ? preferPeerId : '',
      joinedAt: Date.now(),
    };

    // Try matching immediately
    const matched = attemptMatch(userObj);
    if (!matched) {
      queue.push(userObj);
      queue.sort((a, b) => (b.tierRank || 0) - (a.tierRank || 0) || a.joinedAt - b.joinedAt);
      socket.emit('queued', { queueLength: queue.length });
      console.log(`[Roulette Server] User ${peerId} (${displayName}) queued. Pool size: ${queue.length}`);
    }
  });

  // 1b. Leave matchmaking queue
  socket.on('leave_queue', () => {
    removeFromQueue(socket.id);
    console.log(`[Roulette Server] User ${socket.id} left queue.`);
    broadcastOnlineStats();
  });

  // 1c. Join specific room for direct local peer testing
  socket.on('join_room', (data = {}) => {
    const {
      roomId,
      peerId,
      displayName = 'Tester',
      mode = 'video',
      isCreator = false,
      plan = 'free',
      username = '',
      creatorEmail = '',
      videoRate = 0,
      showPrice = false,
    } = data;
    if (!roomId || !peerId) return;

    const userPlan = typeof plan === 'string' && ['free', 'pro', 'pro_plus', 'enterprise'].includes(plan)
      ? plan
      : 'free';

    // Remove from queue if previously queued
    removeFromQueue(socket.id, peerId);

    const existingRoom = socketToRoom.get(socket.id);
    if (existingRoom && existingRoom !== roomId) {
      cleanupRoom(existingRoom, socket.id);
    }

    socket.join(roomId);
    socketToRoom.set(socket.id, roomId);
    socketMeta.set(socket.id, { peerId, displayName, mode, isCreator, plan: userPlan, username, creatorEmail, videoRate, showPrice: !!showPrice });

    const room = io.sockets.adapter.rooms.get(roomId);
    const clients = Array.from(room || []);
    console.log(`[Roulette Server] User ${peerId} (${displayName}) joined room ${roomId}. Total clients in room: ${clients.length}`);

    if (clients.length === 2) {
      const otherSocketId = clients.find((id) => id !== socket.id);
      const otherMeta = socketMeta.get(otherSocketId) || {};
      const currentMeta = { peerId, displayName, mode, isCreator, plan: userPlan, username, creatorEmail, videoRate, showPrice: !!showPrice };

      // Record match info
      activeMatches.set(roomId, {
        peerA: { socketId: socket.id, peerId, meta: currentMeta },
        peerB: { socketId: otherSocketId, peerId: otherMeta.peerId || 'peer', meta: otherMeta },
        extensions: {
          [socket.id]: false,
          [otherSocketId]: false,
        },
      });

      // User who just joined is initiator, waiting user is receiver
      socket.emit('matched', {
        roomId,
        partnerId: otherMeta.peerId || 'peer',
        role: 'initiator',
        mode,
        partnerMeta: {
          isCreator: otherMeta.isCreator || false,
          plan: otherMeta.plan || 'free',
          username: otherMeta.username || '',
          creatorEmail: otherMeta.creatorEmail || '',
          videoRate: otherMeta.videoRate || 0,
          showPrice: !!otherMeta.showPrice,
          displayName: otherMeta.displayName || 'Stranger',
        },
      });

      io.to(otherSocketId).emit('matched', {
        roomId,
        partnerId: peerId,
        role: 'receiver',
        mode: otherMeta.mode || mode,
        partnerMeta: {
          isCreator,
          plan: userPlan,
          username,
          creatorEmail,
          videoRate,
          showPrice: !!showPrice,
          displayName,
        },
      });
      console.log(`[Roulette Server] Direct room match executed in ${roomId}: ${peerId} (initiator) <-> ${otherMeta.peerId} (receiver)`);
    } else if (clients.length === 1) {
      socket.emit('waiting_for_peer', { roomId });
      console.log(`[Roulette Server] User ${peerId} waiting in room ${roomId}`);
    } else {
      socket.emit('room_full', { roomId });
    }
  });

  // 2. WebRTC Signal Relay (SDP offer, SDP answer, ICE candidate)
  socket.on('signal', (payload = {}) => {
    const { roomId, type, data } = payload;
    if (!roomId) return;

    logDebug(`[Roulette Server] Signal ${type} in ${roomId} from ${socket.id}`);

    // Relay exclusively to the partner in the room
    socket.to(roomId).emit('signal', {
      type,
      data,
      fromSocketId: socket.id,
    });
  });

  // 3. User skips to next peer
  socket.on('skip', (data = {}) => {
    const roomId = data.roomId || socketToRoom.get(socket.id);
    if (!roomId) return;

    logDebug(`[Roulette Server] User skipped in room: ${roomId}`);

    // Notify partner that they were skipped
    socket.to(roomId).emit('peer_skipped');

    cleanupRoom(roomId, socket.id);
  });

  // 4. Request time extension (artist discretion)
  socket.on('request_time_extension', (data = {}) => {
    if (!allowSocketEvent(socket.id, 'ext', 6, 15000)) return;
    const roomId = data.roomId || socketToRoom.get(socket.id);
    logDebug(`[Roulette Server] request_time_extension received from ${socket.id} in room ${roomId}:`, data);
    if (!roomId) return;

    const match = activeMatches.get(roomId);
    if (!match) {
      console.warn(`[Roulette Server] No active match for room ${roomId}`);
      return;
    }

    const cost = data.cost || 0;
    const unlimited = !!data.unlimited || data.amountSeconds === -1 || data.seconds === -1;
    const seconds = unlimited ? -1 : (data.amountSeconds || data.seconds || 30);

    match.extensions[socket.id] = { requested: true, cost, seconds, unlimited };

    const partnerId = match.peerA.socketId === socket.id ? match.peerB.socketId : match.peerA.socketId;
    const partnerSocket = io.sockets.sockets.get(partnerId);

    console.log(`[Roulette Server] Relaying peer_requested_time to partner ${partnerId}`);
    if (partnerSocket) {
      partnerSocket.emit('peer_requested_time', { cost, seconds, unlimited, fromSocketId: socket.id });
    } else {
      socket.to(roomId).emit('peer_requested_time', { cost, seconds, unlimited, fromSocketId: socket.id });
    }

    // If both users requested or mutual free
    const partnerExt = match.extensions[partnerId];
    if (partnerExt && partnerExt.requested) {
      match.extensions[match.peerA.socketId] = false;
      match.extensions[match.peerB.socketId] = false;

      io.to(roomId).emit('time_extended', {
        addedSeconds: seconds,
        unlimited,
        cost,
        payerSocketId: 'mutual',
        acceptorSocketId: socket.id,
      });
      console.log(`[Roulette Server] Mutual extension approved for room ${roomId}! (${unlimited ? 'unlimited' : '+' + seconds + 's'})`);
    }
  });

  // 4b. Artist explicitly accepts time extension
  socket.on('accept_time_extension', (data = {}) => {
    const roomId = data.roomId || socketToRoom.get(socket.id);
    console.log(`[Roulette Server] accept_time_extension received from ${socket.id} in room ${roomId}:`, data);
    if (!roomId) return;

    const match = activeMatches.get(roomId);
    if (!match) return;

    const partnerId = match.peerA.socketId === socket.id ? match.peerB.socketId : match.peerA.socketId;
    const partnerReq = match.extensions[partnerId];
    if (!partnerReq || !partnerReq.requested) {
      console.warn(`[Roulette Server] Ignoring duplicate/stale accept_time_extension in room ${roomId}`);
      return;
    }

    const unlimited = !!partnerReq.unlimited || partnerReq.seconds === -1 || !!data.unlimited;
    const seconds = unlimited ? -1 : (partnerReq.seconds || data.amountSeconds || data.seconds || 30);
    const cost = typeof partnerReq.cost === 'number' ? partnerReq.cost : (data.cost || 0);

    match.extensions[match.peerA.socketId] = false;
    match.extensions[match.peerB.socketId] = false;

    io.to(roomId).emit('time_extended', {
      addedSeconds: seconds,
      unlimited,
      cost,
      payerSocketId: partnerId,
      acceptorSocketId: socket.id,
    });
    console.log(`[Roulette Server] Extension accepted and broadcast to room ${roomId}! (${unlimited ? 'unlimited' : '+' + seconds + 's'})`);
  });

  // 5. Send Emoji reaction
  socket.on('reaction', (data = {}) => {
    if (!allowSocketEvent(socket.id, 'reaction', 20, 10000)) return;
    const roomId = data.roomId || socketToRoom.get(socket.id);
    if (!roomId) return;

    socket.to(roomId).emit('reaction', { emoji: data.emoji });
  });

  // 5b. Live text chat message during Supertalk
  socket.on('chat_message', (data = {}) => {
    if (!allowSocketEvent(socket.id, 'chat', 15, 10000)) return;
    const roomId = data.roomId || socketToRoom.get(socket.id);
    const text = typeof data.text === 'string' ? data.text.trim().slice(0, 500) : '';
    if (!roomId || !text) return;

    socket.to(roomId).emit('chat_message', {
      id: data.id || `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      text,
      ts: data.ts || Date.now(),
    });
  });

  // 5c. Live "-ing" activity / status update during call
  socket.on('activity_update', (data = {}) => {
    if (!allowSocketEvent(socket.id, 'activity', 10, 10000)) return;
    const roomId = data.roomId || socketToRoom.get(socket.id);
    const activity = typeof data.activity === 'string' ? data.activity.trim().slice(0, 32) : '';
    const meta = socketMeta.get(socket.id);
    if (meta) {
      meta.activity = activity;
    }
    if (!roomId) return;
    socket.to(roomId).emit('partner_activity', { activity });
  });

  // 5d. Live location display update (in queue or during active call)
  socket.on('location_update', (data = {}) => {
    if (!allowSocketEvent(socket.id, 'activity', 10, 10000)) return;
    const roomId = data.roomId || socketToRoom.get(socket.id);
    const location = typeof data.location === 'string' ? data.location.trim().slice(0, 60) : '';
    const meta = socketMeta.get(socket.id);
    if (meta) {
      meta.location = location;
    }
    const queuedEntry = queue.find((u) => u.socketId === socket.id);
    if (queuedEntry) {
      queuedEntry.location = location;
    }
    if (!roomId) return;
    socket.to(roomId).emit('partner_location', { location });
  });

  // 5e. Mutual recording consent & live recording indicator during match
  socket.on('record_consent', (data = {}) => {
    if (!allowSocketEvent(socket.id, 'activity', 12, 10000)) return;
    const roomId = data.roomId || socketToRoom.get(socket.id);
    const action = typeof data.action === 'string' ? data.action : '';
    if (!roomId || !['request', 'cancel', 'accept', 'decline', 'started', 'stopped'].includes(action)) {
      return;
    }
    socket.to(roomId).emit('record_consent', { action });
  });

  // 6. Handle Disconnect
  socket.on('disconnect', (reason) => {
    logDebug(`[Roulette Server] Client disconnected: ${socket.id} (${reason})`);

    removeFromQueue(socket.id);

    const roomId = socketToRoom.get(socket.id);
    if (roomId) {
      socket.to(roomId).emit('peer_left');
      cleanupRoom(roomId, socket.id);
    }

    socketMeta.delete(socket.id);
    lastQueueJoinTime.delete(socket.id);
    for (const evt of ['ext', 'reaction', 'chat', 'activity']) {
      socketBuckets.delete(`${socket.id}:${evt}`);
    }
    broadcastOnlineStats();
  });
});

// Periodic cleanup for dead connections & bounded TTL caches (every 30s)
setInterval(() => {
  const now = Date.now();
  for (let i = queue.length - 1; i >= 0; i--) {
    const item = queue[i];
    const sock = io.sockets.sockets.get(item.socketId);
    if (!sock || !sock.connected) {
      queue.splice(i, 1);
    }
  }
  for (const [pairKey, ts] of lastPairMatchTime.entries()) {
    if (now - ts > 5 * 60 * 1000) lastPairMatchTime.delete(pairKey);
  }
  for (const [sockId, ts] of lastQueueJoinTime.entries()) {
    if (now - ts > 60 * 1000) lastQueueJoinTime.delete(sockId);
  }
  for (const [bucketKey, bucket] of socketBuckets.entries()) {
    if (now >= bucket.resetAt) socketBuckets.delete(bucketKey);
  }
}, 30000);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n======================================================`);
  console.log(`🚀 Roulette Socket.IO Signaling Server running on port ${PORT}`);
  console.log(`   Health Check: http://localhost:${PORT}/health`);
  console.log(`======================================================\n`);
});
