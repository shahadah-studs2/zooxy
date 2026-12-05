const params = new URLSearchParams(window.location.search);
const ROOM_ID = params.get('room') || 'default-zooxy-room';
const IS_HOST = params.get('host') === '1';
const userName = localStorage.getItem('zooxy-username') || 'Guest';

const videoGrid = document.getElementById('video-grid');
const myVideo = document.createElement('video');
myVideo.muted = true;

let myVideoStream;
const mediaCalls = {};
const dataConns = {};

function setTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('zooxy-theme', theme);
}
setTheme(localStorage.getItem('zooxy-theme') || 'purple');

// Host registers with the room ID as its Peer ID; joiners connect to it
const myPeerId = IS_HOST ? ROOM_ID : undefined;
const peer = new Peer(myPeerId, { debug: 1 });

navigator.mediaDevices.getUserMedia({ video: true, audio: true })
  .then((stream) => {
    myVideoStream = stream;
    addVideoStream(myVideo, stream);

    peer.on('call', (call) => {
      call.answer(stream);
      const video = document.createElement('video');
      call.on('stream', (remoteStream) => addVideoStream(video, remoteStream));
      call.on('close', () => video.remove());
      mediaCalls[call.peer] = call;
    });

    peer.on('connection', (conn) => {
      setupDataConnection(conn);
    });

    peer.on('open', (id) => {
      appendSystemMessage(`Connected as ${userName}`);
      if (!IS_HOST && ROOM_ID) {
        connectToPeer(ROOM_ID, stream);
      }
    });
  })
  .catch((err) => {
    console.error('Media access error:', err);
    alert('Please allow camera and microphone access to join.');
  });

function connectToPeer(targetId, stream) {
  const call = peer.call(targetId, stream);
  const video = document.createElement('video');
  call.on('stream', (remoteStream) => addVideoStream(video, remoteStream));
  call.on('close', () => video.remove());
  mediaCalls[targetId] = call;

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
      appendSystemMessage(`${data.name} joined`);
    } else if (data.type === 'chat') {
      appendChatMessage(data.sender, data.message);
    }
  });
  conn.on('close', () => {
    delete dataConns[conn.peer];
  });
}

function addVideoStream(video, stream) {
  video.srcObject = stream;
  video.addEventListener('loadedmetadata', () => video.play());
  videoGrid.append(video);
}

const chatInput = document.getElementById('chatMessageInput');
chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') sendMessage();
});

function sendMessage() {
  const text = chatInput.value.trim();
  if (!text) return;
  appendChatMessage(userName, text);
  Object.values(dataConns).forEach((conn) => {
    if (conn.open) {
      conn.send({ type: 'chat', sender: userName, message: text });
    }
  });
  chatInput.value = '';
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

function muteUnmute() {
  if (!myVideoStream) return;
  const track = myVideoStream.getAudioTracks()[0];
  track.enabled = !track.enabled;
  const btn = document.getElementById('muteBtn');
  btn.classList.toggle('muted', !track.enabled);
  btn.innerHTML = track.enabled
    ? '<span>Mic</span> <small>Mute</small>'
    : '<span>Muted</span> <small>Unmute</small>';
}

function playStop() {
  if (!myVideoStream) return;
  const track = myVideoStream.getVideoTracks()[0];
  track.enabled = !track.enabled;
  const btn = document.getElementById('videoBtn');
  btn.classList.toggle('muted', !track.enabled);
  btn.innerHTML = track.enabled
    ? '<span>Cam</span> <small>Stop Video</small>'
    : '<span>Off</span> <small>Start Video</small>';
}

function copyInviteLink() {
  const shareUrl = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(ROOM_ID)}`;
  navigator.clipboard.writeText(shareUrl).then(() => {
    const toast = document.getElementById('copyToast');
    toast.style.display = 'inline';
    setTimeout(() => { toast.style.display = 'none'; }, 2500);
  });
}

function leaveMeeting() {
  if (myVideoStream) {
    myVideoStream.getTracks().forEach((t) => t.stop());
  }
  peer.destroy();
  window.location.href = 'index.html';
}
