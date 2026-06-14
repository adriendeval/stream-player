const videoFileInput = document.getElementById('videoFile');
const localVideo = document.getElementById('localVideo');
const hostBtn = document.getElementById('hostBtn');
const viewerBtn = document.getElementById('viewerBtn');
const applyRemoteBtn = document.getElementById('applyRemoteBtn');
const localSignal = document.getElementById('localSignal');
const remoteSignal = document.getElementById('remoteSignal');
const statusText = document.getElementById('statusText');
const streamState = document.getElementById('streamState');
const connectionState = document.getElementById('connectionState');

let peerConnection;
let localStream;

const rtcConfig = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
};

function setStatus(message) {
  statusText.textContent = message;
}

function setConnectionLive(isLive) {
  connectionState.classList.toggle('live', isLive);
}

function resetPeerConnection() {
  if (peerConnection) {
    peerConnection.onconnectionstatechange = null;
    peerConnection.ontrack = null;
    peerConnection.close();
  }

  peerConnection = new RTCPeerConnection(rtcConfig);
  peerConnection.onconnectionstatechange = () => {
    const state = peerConnection.connectionState;
    setConnectionLive(state === 'connected');
    setStatus(`WebRTC connection: ${state}`);
  };

  peerConnection.ontrack = (event) => {
    const [remoteStream] = event.streams;
    if (remoteStream) {
      localVideo.srcObject = remoteStream;
      localVideo.play().catch(() => {});
      streamState.textContent = 'Receiving peer stream';
    }
  };
}

async function waitForIceGatheringComplete(pc) {
  if (pc.iceGatheringState === 'complete') {
    return;
  }

  await new Promise((resolve) => {
    function checkState() {
      if (pc.iceGatheringState === 'complete') {
        pc.removeEventListener('icegatheringstatechange', checkState);
        resolve();
      }
    }

    pc.addEventListener('icegatheringstatechange', checkState);
  });
}

function getLocalFileStream() {
  if (!localVideo.src && !localVideo.srcObject) {
    throw new Error('Load a local video file first.');
  }

  const capture = localVideo.captureStream || localVideo.mozCaptureStream;
  if (!capture) {
    throw new Error('captureStream() is not supported in this browser context.');
  }

  return capture.call(localVideo);
}

function setLocalSignal() {
  if (!peerConnection?.localDescription) {
    return;
  }

  localSignal.value = JSON.stringify(
    {
      type: peerConnection.localDescription.type,
      sdp: peerConnection.localDescription.sdp
    },
    null,
    2
  );
}

async function ensurePeerConnection() {
  if (!peerConnection || peerConnection.connectionState === 'closed') {
    resetPeerConnection();
  }
}

async function createOffer() {
  await ensurePeerConnection();

  localStream = getLocalFileStream();
  localStream.getTracks().forEach((track) => {
    const hasSender = peerConnection.getSenders().some((sender) => sender.track === track);
    if (!hasSender) {
      peerConnection.addTrack(track, localStream);
    }
  });

  const offer = await peerConnection.createOffer();
  await peerConnection.setLocalDescription(offer);
  await waitForIceGatheringComplete(peerConnection);
  setLocalSignal();

  streamState.textContent = 'Streaming local file';
  setStatus('Offer created. Share Local signal with viewer.');
}

async function createAnswer() {
  await ensurePeerConnection();

  const value = remoteSignal.value.trim();
  if (!value) {
    throw new Error('Paste the remote offer JSON first.');
  }

  const remoteDescription = JSON.parse(value);
  if (remoteDescription.type !== 'offer') {
    throw new Error('Remote signal must be an offer to create an answer.');
  }

  await peerConnection.setRemoteDescription(remoteDescription);
  const answer = await peerConnection.createAnswer();
  await peerConnection.setLocalDescription(answer);
  await waitForIceGatheringComplete(peerConnection);
  setLocalSignal();

  setStatus('Answer created. Share Local signal with host.');
}

async function applyRemoteDescription() {
  await ensurePeerConnection();

  const value = remoteSignal.value.trim();
  if (!value) {
    throw new Error('Paste remote signal JSON first.');
  }

  const signal = JSON.parse(value);
  if (!signal.type || !signal.sdp) {
    throw new Error('Invalid signal payload.');
  }

  await peerConnection.setRemoteDescription(signal);
  setStatus(`Remote ${signal.type} applied.`);
}

function handleFileChange(event) {
  const [file] = event.target.files || [];
  if (!file) {
    return;
  }

  const objectUrl = URL.createObjectURL(file);
  localVideo.srcObject = null;
  localVideo.src = objectUrl;
  localVideo.muted = true;
  localVideo.play().catch(() => {});

  streamState.textContent = `Loaded: ${file.name}`;
  setStatus('Local file loaded.');
}

videoFileInput.addEventListener('change', (event) => {
  try {
    handleFileChange(event);
  } catch (error) {
    setStatus(error.message);
  }
});

hostBtn.addEventListener('click', async () => {
  try {
    await createOffer();
  } catch (error) {
    setStatus(error.message);
  }
});

viewerBtn.addEventListener('click', async () => {
  try {
    await createAnswer();
  } catch (error) {
    setStatus(error.message);
  }
});

applyRemoteBtn.addEventListener('click', async () => {
  try {
    await applyRemoteDescription();
  } catch (error) {
    setStatus(error.message);
  }
});

chrome.runtime.sendMessage({ type: 'PLAYER_READY' }).catch(() => {});
setConnectionLive(false);
setStatus('Idle');
resetPeerConnection();
