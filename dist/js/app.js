const params = new URLSearchParams(window.location.search);
const ROOM_ID = params.get('room') || 'default-zooxy-room';
const IS_HOST = params.get('host') === '1';
const userName = localStorage.getItem('zooxy-username') || 'Guest';

const videoGrid = document.getElementById('video-grid');
const myVideo = document.createElement('video');
myVideo.muted = true;
myVideo.autoplay = true;
myVideo.playsInline = true;

let myVideoStream = null;
let peer = null;
const mediaCalls = {};
const dataConns = {};

// 1. Theme Switcher (Runs immediately)
window.setTheme = function(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('zooxy-theme', theme);
};
setTheme(localStorage.getItem('zooxy-theme') || 'purple');

// 2. Button Controls (Always clickable)
window.muteUnmute = function() {
  const btn = document.getElementById('muteBtn');
  if (!myVideoStream || myVideoStream.getAudioTracks().length === 0) {
    alert('No microphone stream available.');
    return;
  }
  const track = myVideoStream.getAudioTracks()[0];
  track.enabled = !track.enabled;
  btn.classList.toggle('muted', !track.enabled);
  btn.innerHTML = track.enabled
    ? '<span>Mic</span> <small>Mute</small>'
    : '<span>Muted</span> <small>Unmute</small>';
};

window.playStop = function() {
  const btn = document.getElementById('videoBtn');
  if (!myVideoStream || myVideoStream.getVideoTracks().length === 0) {
    alert('No camera stream available.');
    return;
  }
  const track = myVideoStream.getVideoTracks()[0];
  track.enabled = !track.enabled;
  btn.classList.toggle('muted', !track.enabled);
  btn.innerHTML = track.enabled
    ? '<span>Cam</span> <small>Stop Video</small>'
    : '<span>Off</span> <small>Start Video</small>';
};

window.copyInviteLink = function() {
  const shareUrl = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(ROOM_ID)}`;
  navigator.clipboard.writeText(shareUrl).then(() => {
    const toast = document.getElementById('copyToast');
    toast.style.display = 'inline';
    setTimeout(() => { toast.style.display = 'none'; }, 2500);
  });
};

window.leaveMeeting = function() {
  if (myVideoStream) {
    myVideoStream.getTracks().forEach((t) => t.stop());
  }
  if (peer) peer.destroy();
  window.location.href = 'index.html';
};

window.sendMessage = function() {
  const chatInput = document.getElementById('chatMessageInput');
  const text = chatInput.value.trim();
  if (!text) return;
  appendChatMessage(userName, text);
  Object.values(dataConns).forEach((conn) => {
    if (conn.open) {
      conn.send({ type: 'chat', sender: userName, message: text });
    }
  });
  chatInput.value = '';
};

document.getElementById('chatMessageInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') window.sendMessage();
});

// 3. Initialize Camera/Mic & PeerJS
async function initZooxy() {
  try {
    myVideoStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    addVideoStream(myVideo, myVideoStream);
  } catch (err) {
    console.warn('Camera/Mic unavailable or blocked:', err);
    appendSystemMessage('Camera/Mic unavailable (check browser permissions or HTTPS). Chat still works.');
  }

  if (typeof Peer === 'undefined') {
    appendSystemMessage('Error: PeerJS failed to load. Check your internet connection.');
    return;
  }

  const myPeerId = IS_HOST ? ROOM_ID : undefined;
  peer = new Peer(myPeerId, { debug: 1 });

  peer.on('open', (id) => {
    appendSystemMessage(`Connected to room: ${ROOM_ID}`);
    if (!IS_HOST && ROOM_ID) {
      connectToPeer(ROOM_ID);
    }
  });

  peer.on('call', (call) => {
    call.answer(myVideoStream || undefined);
    const video = createRemoteVideo();
    call.on('stream', (remoteStream) => addVideoStream(video, remoteStream));
    call.on('close', () => video.remove());
    mediaCalls[call.peer] = call;
  });

  peer.on('connection', (conn) => {
    setupDataConnection(conn);
  });

  peer.on('error', (err) => {
    console.error('PeerJS error:', err);
    appendSystemMessage(`Connection notice: ${err.type}`);
  });
}

function connectToPeer(targetId) {
  if (myVideoStream) {
    const call = peer.call(targetId, myVideoStream);
    const video = createRemoteVideo();
    call.on('stream', (remoteStream) => addVideoStream(video, remoteStream));
    call.on('close', () => video.remove());
    mediaCalls[targetId] = call;
  }
  const conn = peer.connect(targetId);
  setupDataConnection(conn);
}

function setupDataConnection(conn) {
  dataConns[conn.peer] = conn;
  conn.on('open', () => {
    conn.send({ type: 'join', name: userName });
  });
  conn.on('data', (data) => {
    if (data.type === 'join') {
      appendSystemMessage(`${data.name} joined the meeting`);
    } else if (data.type === 'chat') {
      appendChatMessage(data.sender, data.message);
    }
  });
  conn.on('close', () => {
    delete dataConns[conn.peer];
  });
}

function createRemoteVideo() {
  const video = document.createElement('video');
  video.autoplay = true;
  video.playsInline = true;
  return video;
}

function addVideoStream(video, stream) {
  if (video.srcObject === stream) return;
  video.srcObject = stream;
  video.addEventListener('loadedmetadata', () => {
    video.play().catch((e) => console.warn('Autoplay blocked:', e));
  });
  videoGrid.append(video);
}

function appendChatMessage(sender, message) {
  const li = document.createElement('li');
  li.innerHTML = `<strong>${escapeHtml(sender)}:</strong> ${escapeHtml(message)}`;
  document.getElementById('messagesList').appendChild(li);
  const chatBox = document.getElementById('chatMessages');
  chatBox.scrollTop = chatBox.scrollHeight;
}

function appendSystemMessage(text) {
  const li = document.createElement('li');
  li.style.fontStyle = 'italic';
  li.style.opacity = '0.8';
  li.textContent = text;
  document.getElementById('messagesList').appendChild(li);
}

function escapeHtml(str) {
  return str.replace(/[&<>"']/g, (m) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

initZooxy();
