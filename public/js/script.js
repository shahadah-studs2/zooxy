const socket = io('/');
const videoGrid = document.getElementById('video-grid');
const myVideo = document.createElement('video');
myVideo.muted = true;

const userName = localStorage.getItem('zooxy-username') || 'Guest';
const peers = {};
let myVideoStream;

// Apply saved theme
function setTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('zooxy-theme', theme);
}
setTheme(localStorage.getItem('zooxy-theme') || 'purple');

// Initialize PeerJS using the integrated server path
const myPeer = new Peer(undefined, {
  path: '/peerjs',
  host: '/',
  port: location.port || (location.protocol === 'https:' ? 443 : 80)
});

navigator.mediaDevices.getUserMedia({
  video: true,
  audio: true
}).then((stream) => {
  myVideoStream = stream;
  addVideoStream(myVideo, stream);

  myPeer.on('call', (call) => {
    call.answer(stream);
    const video = document.createElement('video');
    call.on('stream', (userVideoStream) => {
      addVideoStream(video, userVideoStream);
    });
  });

  socket.on('user-connected', (userId, connectedName) => {
    connectToNewUser(userId, stream);
    appendSystemMessage(`${connectedName || 'Someone'} joined the meeting`);
  });
}).catch((err) => {
  console.error('Camera/Mic access denied:', err);
  alert('Please allow camera and microphone permissions to join the video call.');
});

socket.on('user-disconnected', (userId) => {
  if (peers[userId]) peers[userId].close();
});

myPeer.on('open', (id) => {
  socket.emit('join-room', ROOM_ID, id, userName);
});

function connectToNewUser(userId, stream) {
  const call = myPeer.call(userId, stream);
  const video = document.createElement('video');
  call.on('stream', (userVideoStream) => {
    addVideoStream(video, userVideoStream);
  });
  call.on('close', () => {
    video.remove();
  });
  peers[userId] = call;
}

function addVideoStream(video, stream) {
  video.srcObject = stream;
  video.addEventListener('loadedmetadata', () => {
    video.play();
  });
  videoGrid.append(video);
}

// Chat Logic
const chatInput = document.getElementById('chatMessageInput');
chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') sendMessage();
});

function sendMessage() {
  const text = chatInput.value.trim();
  if (!text) return;
  socket.emit('message', text);
  chatInput.value = '';
}

socket.on('createMessage', (message, sender) => {
  const li = document.createElement('li');
  li.innerHTML = `<strong>${sender}:</strong> ${message}`;
  document.getElementById('messagesList').appendChild(li);
  const chatBox = document.getElementById('chatMessages');
  chatBox.scrollTop = chatBox.scrollHeight;
});

function appendSystemMessage(text) {
  const li = document.createElement('li');
  li.style.fontStyle = 'italic';
  li.style.opacity = '0.8';
  li.textContent = text;
  document.getElementById('messagesList').appendChild(li);
}

// Audio & Video Controls
function muteUnmute() {
  const enabled = myVideoStream.getAudioTracks()[0].enabled;
  const btn = document.getElementById('muteBtn');
  if (enabled) {
    myVideoStream.getAudioTracks()[0].enabled = false;
    btn.classList.add('muted');
    btn.innerHTML = '<span>🔇</span> <small>Unmute</small>';
  } else {
    myVideoStream.getAudioTracks()[0].enabled = true;
    btn.classList.remove('muted');
    btn.innerHTML = '<span>🎤</span> <small>Mute</small>';
  }
}

function playStop() {
  const enabled = myVideoStream.getVideoTracks()[0].enabled;
  const btn = document.getElementById('videoBtn');
  if (enabled) {
    myVideoStream.getVideoTracks()[0].enabled = false;
    btn.classList.add('muted');
    btn.innerHTML = '<span>🚫</span> <small>Start Video</small>';
  } else {
    myVideoStream.getVideoTracks()[0].enabled = true;
    btn.classList.remove('muted');
    btn.innerHTML = '<span>📹</span> <small>Stop Video</small>';
  }
}

function copyInviteLink() {
  navigator.clipboard.writeText(window.location.href).then(() => {
    const toast = document.getElementById('copyToast');
    toast.style.display = 'inline';
    setTimeout(() => { toast.style.display = 'none'; }, 2500);
  });
}

function leaveMeeting() {
  window.location.href = '/';
}
