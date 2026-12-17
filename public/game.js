
const socket = io();

const gameAudio = {
  context: null,

  unlock() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    if (!this.context) this.context = new AudioContext();
    if (this.context.state === "suspended") this.context.resume();
  },

  tone(frequency, duration, type = "sine", volume = 0.08, delay = 0) {
    this.unlock();
    if (!this.context) return;
    const ctx = this.context;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = ctx.currentTime + delay;
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + duration);
  },

  play(name) {
    if (name === "roll") {
      [220, 330, 440].forEach((f, i) => this.tone(f, 0.12, "triangle", 0.045, i * 0.07));
    } else if (name === "move") {
      this.tone(520, 0.07, "sine", 0.035);
    } else if (name === "capture") {
      this.tone(180, 0.16, "sawtooth", 0.07);
      this.tone(110, 0.22, "triangle", 0.06, 0.13);
    } else if (name === "six") {
      [523, 659, 784].forEach((f, i) => this.tone(f, 0.16, "sine", 0.06, i * 0.11));
    } else if (name === "fear") {
      this.tone(260, 0.12, "triangle", 0.045);
      this.tone(190, 0.16, "triangle", 0.045, 0.12);
    } else if (name === "win") {
      [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.3, "triangle", 0.07, i * 0.16));
    }
  }
};


// DOM elements
const createBtn = document.getElementById("create");
const joinBtn = document.getElementById("join");
const roomInput = document.getElementById("roomCode");
const copyRoomBtn = document.getElementById("copyRoom");
const enterRoomBtn = document.getElementById("enterRoom");
if (copyRoomBtn) {
  copyRoomBtn.addEventListener("click", async () => {
    const code = roomInput.value.trim();
    if (!code) {
      statusText.textContent = "No room code to copy!";
      return;
    }

    try {
      await navigator.clipboard.writeText(code);
      statusText.textContent = "Room code copied!";
      copyRoomBtn.textContent = "COPIED!";
      setTimeout(() => {
        copyRoomBtn.textContent = "COPY";
      }, 1500);
    } catch (error) {
      statusText.textContent = "Copy failed. Please copy manually.";
    }
  });
}


const pasteRoomBtn = document.getElementById("pasteRoom");
if (pasteRoomBtn) {
  pasteRoomBtn.addEventListener("click", async () => {
    try {
      const code = await navigator.clipboard.readText();
      if (!code.trim()) {
        statusText.textContent = "Clipboard is empty!";
        return;
      }
      roomInput.value = code.trim().toUpperCase().slice(0, 6);
      roomInput.dispatchEvent(new Event("input", { bubbles: true }));
      roomInput.dispatchEvent(new Event("change", { bubbles: true }));
      statusText.textContent = "Room code pasted!";
    } catch (error) {
      statusText.textContent = "Paste unavailable. Please paste manually.";
    }
  });
}

const statusText = document.getElementById("status");
const connectionStatus = document.getElementById("connectionStatus");
const rollBtn = document.getElementById("roll");
const diceText = document.getElementById("dice");
const board = document.getElementById("board");
const gamePanel = document.getElementById("gamePanel");
const lobbyPanel = document.getElementById("lobbyPanel");
if (enterRoomBtn) {
  enterRoomBtn.addEventListener("click", () => {
    if (!currentRoom) return;

    if (gamePanel) gamePanel.hidden = false;
    if (lobbyPanel) lobbyPanel.hidden = true;

    socket.emit("voice-ready", currentRoom);
    updateRollButton();
  });
}

const resultPanel = document.getElementById("resultPanel");
const resultTitle = document.getElementById("resultTitle");
const resultMessage = document.getElementById("resultMessage");
const restartBtn = document.getElementById("restart");
const leaveBtn = document.getElementById("leaveRoom");

const micToggle = document.getElementById("micToggle");
const voiceStatus = document.getElementById("voiceStatus");

const offlineStartBtn = document.getElementById("offlineStart");
const offlineOptions = document.getElementById("offlineOptions");

if (offlineStartBtn && offlineOptions) {
  offlineStartBtn.addEventListener("click", () => {
    offlineOptions.hidden = !offlineOptions.hidden;
  });

  document.querySelectorAll(".offline-player-btn").forEach(button => {
    button.addEventListener("click", () => {
      const count = Number(button.dataset.players);
      if (![2, 3, 4].includes(count)) return;

      isOfflineGame = true;
      offlinePlayerCount = count;
      offlinePlayerIndices =
        count === 2 ? [0, 2] :
        count === 3 ? [0, 1, 2] :
        [0, 1, 2, 3];
      offlineTurn = offlinePlayerIndices[0];
      offlineGameFinished = false;
      currentRoom = "";
      playerCount = count;
      myPlayerIndex = 0;
      myTurn = true;
      currentDice = 0;
      selectableTokens = [];
      animationBusy = false;

      positions = Array.from(
        { length: 4 },
        () => [-1, -1, -1, -1]
      );

      if (lobbyPanel) lobbyPanel.hidden = true;
      if (gamePanel) gamePanel.hidden = false;
      if (resultPanel) resultPanel.hidden = true;
      if (micToggle) micToggle.disabled = true;

      const voicePanel = document.querySelector(".voice-panel");
      if (voicePanel) voicePanel.hidden = true;

      const controls = document.querySelector(".controls");
      if (controls) controls.hidden = true;

      createOfflineDiceButtons();
      makeTrack();
      renderTokens();
      showTurn(0);
      setTurnHighlight(0);
      updateOfflineDiceButtons();
      updateRollButton();

      statusText.textContent = count + " players offline game started!";
    });
  });
}


const menuToggle = document.getElementById("menuToggle");
const gameMenu = document.getElementById("gameMenu");

if (menuToggle && gameMenu) {
  menuToggle.addEventListener("click", () => {
    const isOpening = gameMenu.hidden;
    gameMenu.hidden = !isOpening;
    menuToggle.setAttribute("aria-expanded", String(isOpening));
  });

  gameMenu.addEventListener("click", event => {
    if (event.target.closest("button")) {
      gameMenu.hidden = true;
      menuToggle.setAttribute("aria-expanded", "false");
    }
  });

  document.addEventListener("click", event => {
    if (!event.target.closest(".game-menu-wrap")) {
      gameMenu.hidden = true;
      menuToggle.setAttribute("aria-expanded", "false");
    }
  });
}

// Game state
let currentRoom = "";

// Offline game state
let isOfflineGame = false;
let offlineTurn = 0;
let offlineGameFinished = false;
let offlinePlayerCount = 0;
let offlinePlayerIndices = [];
let myPlayerIndex = -1;
let myTurn = false;
let playerCount = 0;
let currentDice = 0;
let selectableTokens = [];
let animationBusy = false;
let updateQueue = Promise.resolve();

let positions = Array.from(
  { length: 4 },
  () => [-1, -1, -1, -1]
);

const colors = ["🔴", "🟢", "🔵", "🟡"];
const playerColors = ["RED", "GREEN", "BLUE", "YELLOW"];

const laneColors = [
  "#ed4545",
  "#36b879",
  "#4389ed",
  "#f3c744"
];

const path = [
  [6,1],[6,2],[6,3],[6,4],[6,5],
  [5,6],[4,6],[3,6],[2,6],[1,6],[0,6],
  [0,7],[0,8],[1,8],[2,8],[3,8],[4,8],[5,8],
  [6,9],[6,10],[6,11],[6,12],[6,13],[6,14],
  [7,14],[8,14],[8,13],[8,12],[8,11],[8,10],
  [8,9],[9,8],[10,8],[11,8],[12,8],[13,8],
  [14,8],[14,7],[14,6],[13,6],[12,6],[11,6],
  [10,6],[9,6],[8,5],[8,4],[8,3],[8,2],
  [8,1],[8,0],[7,0],[6,0]
];

const homeLanes = [
  [[7,1],[7,2],[7,3],[7,4],[7,5],[7,6]],
  [[1,7],[2,7],[3,7],[4,7],[5,7],[6,7]],
  [[7,13],[7,12],[7,11],[7,10],[7,9],[7,8]],
  [[13,7],[12,7],[11,7],[10,7],[9,7],[8,7]]
];

const safeSquares = [0,8,13,21,26,34,39,47];

const wait = ms =>
  new Promise(resolve => setTimeout(resolve, ms));


// Offline dice buttons for all four players
function createOfflineDiceButtons() {
  document.querySelectorAll(".home").forEach((home, player) => {
    if (home.querySelector(".home-dice")) return;

    const button = document.createElement("button");
    button.className = "home-dice";
    button.type = "button";
    button.textContent = "🎲";
    button.dataset.player = player;
    button.addEventListener("click", () => rollOfflineDice(player));

    home.appendChild(button);
  });
}

function updateOfflineDiceButtons() {
  document.querySelectorAll(".home-dice").forEach(button => {
    const player = Number(button.dataset.player);
    button.hidden = !isOfflineGame;
    button.disabled = !(
      isOfflineGame &&
      !offlineGameFinished &&
      player === offlineTurn &&
      currentDice === 0 &&
      !animationBusy
    );
  });
}

// ---------------- GAME FUNCTIONS ----------------

function updateRollButton() {
  if (!rollBtn) return;

  rollBtn.disabled = !(
    (isOfflineGame || currentRoom) &&
    playerCount >= 2 &&
    myTurn &&
    currentDice === 0 &&
    !animationBusy &&
    !offlineGameFinished
  );

  const activePlayer = isOfflineGame
    ? offlineTurn
    : (myTurn ? myPlayerIndex : window.activeTurnPlayer);

  updateOfflineDiceButtons();

  if (activePlayer >= 0 && activePlayer <= 3) {
    const frameColors = ["#ed4545", "#36b879", "#4389ed", "#f3c744"];
    rollBtn.style.setProperty("--turn-color", frameColors[activePlayer]);
  }
}

function makeTrack() {
  document.querySelectorAll(
    ".track-cell, .lane-cell"
  ).forEach(el => el.remove());

  path.forEach((point, index) => {
    const cell = document.createElement("div");

    cell.className = "track-cell";
    cell.style.gridRow = point[0] + 1;
    cell.style.gridColumn = point[1] + 1;

    cell.dataset.row = point[0];
    cell.dataset.col = point[1];
    cell.dataset.path = index;

    cell.style.background =
      [0,13,26,39].includes(index)
        ? laneColors[[0,13,26,39].indexOf(index)]
        : "#ffffff";

    if (safeSquares.includes(index)) {
      cell.textContent = "★";
      cell.style.color = "#d4a017";
      cell.style.fontSize = "17px";
      cell.style.fontWeight = "bold";
    }

    cell.style.display = "flex";
    cell.style.alignItems = "center";
    cell.style.justifyContent = "center";
    cell.style.position = "relative";

    board.appendChild(cell);
  });

  homeLanes.forEach((lane, player) => {
    lane.forEach(point => {
      const cell = document.createElement("div");

      cell.className = "lane-cell";
      cell.dataset.row = point[0];
      cell.dataset.col = point[1];

      cell.style.gridRow = point[0] + 1;
      cell.style.gridColumn = point[1] + 1;
      cell.style.background = laneColors[player];
      cell.style.position = "relative";

      board.appendChild(cell);
    });
  });
}

function getSelectableTokens() {
  const activePlayer = isOfflineGame ? offlineTurn : myPlayerIndex;

  if (
    currentDice === 0 ||
    activePlayer < 0 ||
    activePlayer > 3
  ) return [];

  return positions[activePlayer]
    .map((position, index) => {
      if (position === 56) return -1;

      if (position === -1 && currentDice === 6) {
        return index;
      }

      if (
        position >= 0 &&
        position + currentDice <= 56
      ) {
        return index;
      }

      return -1;
    })
    .filter(index => index !== -1);
}

async function moveOfflineToken(index) {
  const player = offlineTurn;
  const oldPositions = positions.map(row => [...row]);
  const position = positions[player][index];

  const nextPosition = position === -1 ? 0 : position + currentDice;

  if (nextPosition > 56) return;

  positions[player][index] = nextPosition;

  let captured = false;

  if (nextPosition <= 50) {
    const targetSquare = (player * 13 + nextPosition) % 52;

    if (!safeSquares.includes(targetSquare)) {
      const opponents = [];

      for (const p of offlinePlayerIndices) {
        if (p === player) continue;

        for (let t = 0; t < 4; t++) {
          const opponentPosition = positions[p][t];

          if (opponentPosition < 0 || opponentPosition > 50) continue;

          const opponentSquare = (p * 13 + opponentPosition) % 52;

          if (opponentSquare === targetSquare) {
            opponents.push({ player: p, token: t });
          }
        }
      }

      if (opponents.length === 1) {
        const opponent = opponents[0];
        positions[opponent.player][opponent.token] = -1;
        captured = true;
      }
    }
  }

  const rolledSix = currentDice === 6;
  currentDice = 0;
  selectableTokens = [];

  if (positions[player].every(pos => pos === 56)) {
    offlineGameFinished = true;
    myTurn = false;
    currentDice = 0;
    selectableTokens = [];
    animationBusy = false;
    renderTokens();
    updateOfflineDiceButtons();
    gameAudio.play("win");
    resultTitle.textContent = playerColors[player] + " WINS!";
    resultMessage.textContent = "Congratulations!";
    resultPanel.hidden = false;
    updateRollButton();
    return;
  }

  if (!rolledSix && !captured) {
    offlineTurn = offlinePlayerIndices[
      (offlinePlayerIndices.indexOf(offlineTurn) + 1) % offlinePlayerIndices.length
    ];
  }

  myPlayerIndex = offlineTurn;
  myTurn = true;

  const finalPositions = positions.map(row => [...row]);
  positions = oldPositions.map(row => [...row]);

  await animateGameUpdate({
    positions: finalPositions,
    players: offlinePlayerCount,
    turn: offlineTurn
  });

  if (captured) statusText.textContent = playerColors[player] + " captured a token!";
}

function moveSelectedToken(index) {
  if (isOfflineGame) {
    if (animationBusy || !myTurn || currentDice === 0) return;
    if (!selectableTokens.includes(index)) return;
    moveOfflineToken(index);
    return;
  }

  if (
    animationBusy ||
    !myTurn ||
    currentDice === 0 ||
    playerCount < 2 ||
    !currentRoom
  ) return;

  if (!selectableTokens.includes(index)) {
    statusText.textContent =
      "Invalid token! Select another.";
    return;
  }

  socket.emit("moveToken", {
    code: currentRoom,
    tokenIndex: index
  });

  currentDice = 0;
  selectableTokens = [];

  updateRollButton();
  statusText.textContent = "Moving token...";
}

function selectToken(player, index) {
  if (player !== myPlayerIndex) return;

  if (
    animationBusy ||
    !myTurn ||
    currentDice === 0 ||
    playerCount < 2
  ) {
    statusText.textContent =
      "Wait for your turn and roll the dice!";
    return;
  }

  moveSelectedToken(index);
}

function getTokenPoint(player, position) {
  if (position < 0 || position > 56) return null;

  if (position <= 50) {
    const start = player * 13;
    return path[(start + position) % 52];
  }

  return homeLanes[player][position - 51];
}

function isOpponentNearby(player, tokenPosition) {
  if (tokenPosition < 0 || tokenPosition > 50) return false;

  const myTrackPosition = (player * 13 + tokenPosition) % 52;

  for (let opponent = 0; opponent < 4; opponent++) {
    if (opponent === player) continue;

    for (const enemyPosition of positions[opponent]) {
      if (enemyPosition < 0 || enemyPosition > 50) continue;

      const enemyTrackPosition =
        (opponent * 13 + enemyPosition) % 52;

      const difference =
        Math.abs(myTrackPosition - enemyTrackPosition);

      const distance = Math.min(difference, 52 - difference);

      if (distance <= 2) return true;
    }
  }

  return false;
}

function renderTokens() {
  const previousPositions = new Map();
  const previouslyScared = new Set();

  document.querySelectorAll(".track-piece").forEach(el => {
    const id = el.dataset.tokenId;

    if (id) {
      previousPositions.set(
        id,
        el.getBoundingClientRect()
      );

      if (el.querySelector(".mascot-scared")) {
        previouslyScared.add(id);
      }
    }

    el.remove();
  });

  const homeSelectors = [
    '.red-home .piece',
    '.green-home .piece',
    '.blue-home .piece',
    '.yellow-home .piece'
  ];

  const groups = new Map();

  for (let player = 0; player < 4; player++) {
    const homeTokens = document.querySelectorAll(
      homeSelectors[player]
    );

    for (let i = 0; i < 4; i++) {
      const position = positions[player][i];

      if (homeTokens[i]) {
        homeTokens[i].style.display =
          position === -1 ? "grid" : "none";

        homeTokens[i].onclick = () =>
          selectToken(player, i);
      }

      if (position < 0 || position > 56) continue;

      const point = getTokenPoint(player, position);
      if (!point) continue;

      const key = point[0] + "-" + point[1];

      if (!groups.has(key)) {
        groups.set(key, []);
      }

      groups.get(key).push({
        player,
        token: i,
        point
      });
    }
  }

  for (const pieces of groups.values()) {
    pieces.forEach((item, index) => {
      const { player, token, point } = item;

      const target = board.querySelector(
        `.track-cell[data-row="${point[0]}"][data-col="${point[1]}"],
         .lane-cell[data-row="${point[0]}"][data-col="${point[1]}"]`
      );

      if (!target) return;

      const piece = document.createElement("div");

      piece.className = "track-piece";

      if (
        player === (isOfflineGame ? offlineTurn : myPlayerIndex) &&
        selectableTokens.includes(token)
      ) {
        piece.classList.add("token-selectable");
      }

      if (positions[player][token] === 56) {
        piece.classList.add("token-finished");
      }

      piece.dataset.tokenId = player + "-" + token;

      const mascot = document.createElement("img");
      mascot.className = "token-mascot";
      const mascotNames = ["red", "green", "blue", "yellow"];
      const scared = isOpponentNearby(player, positions[player][token]);
      mascot.src = "/" + mascotNames[player] +
        (scared ? "-scared.png" : ".png");
      if (scared) mascot.classList.add("mascot-scared");
      if (
        scared &&
        !previouslyScared.has(player + "-" + token)
      ) {
        gameAudio.play("fear");
      }
      mascot.alt = colors[player] + " mascot";
      piece.appendChild(mascot);

      piece.style.position = "absolute";
      piece.style.width = "50%";
      piece.style.height = "50%";
      piece.style.left = (index % 2) * 50 + "%";
      piece.style.top = Math.floor(index / 2) * 50 + "%";
      piece.style.display = "grid";
      piece.style.placeItems = "center";
      piece.style.fontSize = "13px";
      piece.style.zIndex = "10";
      piece.style.cursor = "pointer";

      piece.addEventListener("click", () => {
        selectToken(player, token);
      });

      target.appendChild(piece);

      const oldPosition = previousPositions.get(
        player + "-" + token
      );

      if (oldPosition) {
        const newPosition = piece.getBoundingClientRect();

        const dx = oldPosition.left - newPosition.left;
        const dy = oldPosition.top - newPosition.top;

        piece.style.transition = "none";
        piece.style.transform =
          `translate(${dx}px, ${dy}px)`;

        requestAnimationFrame(() => {
          piece.style.transition =
            "transform 0.14s ease-in-out";
          piece.style.transform = "translate(0, 0)";
        });
      }
    });
  }
}

function showTurn(turn) {
  window.activeTurnPlayer = turn;
  updateRollButton();
  const color = playerColors[turn];

  if (turn === myPlayerIndex) {
    statusText.textContent =
      "🟢 " + color + " TURN — Your turn! Roll the dice.";
  } else {
    statusText.textContent =
      "⏳ " + color + " TURN — Opponent's turn!";
  }
}

function setTurnHighlight(player) {
  const colors = ["#ff4545", "#35e879", "#4295ff", "#ffe34a"];
  const homes = document.querySelectorAll(".game-board .home");
  const dice = document.getElementById("roll");

  homes.forEach(home => home.classList.remove("turn-active"));
  if (dice) {
    dice.classList.remove("dice-turn-active");
    dice.style.removeProperty("--turn-color");
  }

  if (!Number.isInteger(player) || player < 0 || player > 3) return;
  if (homes[player]) homes[player].classList.add("turn-active");

  if (dice) {
    dice.style.setProperty("--turn-color", colors[player]);
    dice.classList.add("dice-turn-active");
  }
}

async function animateGameUpdate(data) {
  if (!data.positions) return;

  const oldPositions = positions.map(row => [...row]);
  const newPositions = data.positions.map(row => [...row]);

  let movingToken = null;
  const capturedTokens = [];

  for (let p = 0; p < 4; p++) {
    for (let t = 0; t < 4; t++) {
      const oldPos = oldPositions[p][t];
      const newPos = newPositions[p][t];

      if (oldPos !== newPos && newPos === -1 && oldPos >= 0) {
        capturedTokens.push({ player: p, token: t });
      } else if (
        oldPos !== newPos &&
        newPos >= 0 &&
        oldPos !== -1
      ) {
        movingToken = {
          player: p,
          token: t,
          from: oldPos,
          to: newPos
        };
      } else if (
        oldPos === -1 &&
        newPos === 0
      ) {
        movingToken = {
          player: p,
          token: t,
          from: -1,
          to: 0
        };
      }
    }
  }

  animationBusy = true;
  updateRollButton();

  if (movingToken) {
    const { player, token, from, to } = movingToken;

    positions = oldPositions.map(row => [...row]);
    renderTokens();

    const steps = [];

    if (from === -1) {
      steps.push(0);
    } else {
      for (let step = from + 1; step <= to; step++) {
        steps.push(step);
      }
    }

    for (const step of steps) {
      gameAudio.play("move");
      positions[player][token] = step;
      renderTokens();
      await wait(145);
    }
  }

  positions = newPositions.map(row => [...row]);
  renderTokens();

  if (capturedTokens.length > 0) {
    gameAudio.play("capture");
  }

  for (const captured of capturedTokens) {
    const homeSelector = [
      ".red-home .piece",
      ".green-home .piece",
      ".blue-home .piece",
      ".yellow-home .piece"
    ][captured.player];

    const homeToken = document.querySelectorAll(
      homeSelector
    )[captured.token];

    if (homeToken) {
      homeToken.classList.remove("capture-return");
      void homeToken.offsetWidth;
      homeToken.classList.add("capture-return");

      setTimeout(() => {
        homeToken.classList.remove("capture-return");
      }, 650);
    }
  }

  animationBusy = false;

  playerCount = data.players ?? playerCount;
  window.activeTurnPlayer = data.turn;
  setTurnHighlight(data.turn);
  myTurn = data.turn === myPlayerIndex;

  currentDice = 0;
  selectableTokens = [];

  updateRollButton();

  if (playerCount >= 2) {
    showTurn(data.turn);
  } else {
    statusText.textContent =
      "Waiting for at least 2 players...";
  }
}

// ---------------- VOICE CHAT ----------------

let localStream = null;
let micEnabled = false;

const peers = new Map();
const pendingCandidates = new Map();

const rtcConfig = {
  iceServers: [
    {
      urls: "stun:stun.l.google.com:19302"
    },
    {
      urls: "stun:stun1.l.google.com:19302"
    }
  ]
};

function updateVoiceStatus(message) {
  if (voiceStatus) {
    voiceStatus.textContent = message;
  }
}

function createPeer(peerId) {
  if (!peerId || peerId === socket.id) return null;

  if (peers.has(peerId)) {
    return peers.get(peerId);
  }

  const pc = new RTCPeerConnection(rtcConfig);

  const peer = {
    pc,
    makingOffer: false,
    ignoreOffer: false,
    polite: socket.id > peerId,
    audio: null
  };

  peers.set(peerId, peer);

  if (localStream) {
    localStream.getAudioTracks().forEach(track => {
      pc.addTrack(track, localStream);
    });
  }

  pc.onicecandidate = event => {
    if (!event.candidate || !currentRoom) return;

    socket.emit("voice-ice", {
      code: currentRoom,
      target: peerId,
      candidate: event.candidate
    });
  };

  pc.ontrack = event => {
    let audio = peer.audio;

    if (!audio) {
      audio = document.createElement("audio");
      audio.autoplay = true;
      audio.playsInline = true;
      audio.style.display = "none";

      document.body.appendChild(audio);
      peer.audio = audio;
    }

    if (event.streams && event.streams[0]) {
      audio.srcObject = event.streams[0];
    }

    audio.play().catch(error => {
      console.log("Audio playback needs user interaction:", error);
    });
  };

  pc.onnegotiationneeded = async () => {
    try {
      peer.makingOffer = true;

      await pc.setLocalDescription();

      socket.emit("voice-offer", {
        code: currentRoom,
        target: peerId,
        offer: pc.localDescription
      });

    } catch (error) {
      console.error("Voice offer error:", error);
    } finally {
      peer.makingOffer = false;
    }
  };

  pc.onconnectionstatechange = () => {
    if (pc.connectionState === "failed") {
      updateVoiceStatus("Voice connection failed.");
    } else if (pc.connectionState === "connected") {
      updateVoiceStatus("Voice connected.");
    }
  };

  return peer;
}

async function addPendingCandidates(peerId, pc) {
  const candidates = pendingCandidates.get(peerId) || [];

  for (const candidate of candidates) {
    try {
      await pc.addIceCandidate(candidate);
    } catch (error) {
      console.error("ICE candidate error:", error);
    }
  }

  pendingCandidates.delete(peerId);
}

async function enableMicrophone() {
  if (!currentRoom) return;

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    updateVoiceStatus("Microphone is not supported");
    return;
  }

  try {
    if (!localStream) {
      localStream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: false
      });
    }

    const audioTrack = localStream.getAudioTracks()[0];

    if (!audioTrack) {
      updateVoiceStatus("No microphone found");
      return;
    }

    audioTrack.enabled = true;
    micEnabled = true;

    peers.forEach(peer => {
      const sender = peer.pc.getSenders().find(
        item => item.track && item.track.kind === "audio"
      );

      if (sender) {
        sender.replaceTrack(audioTrack).catch(console.error);
      } else {
        peer.pc.addTrack(audioTrack, localStream);
      }
    });

    micToggle.textContent = "MIC ON";
    micToggle.classList.add("active");
    updateVoiceStatus("Microphone is on");

  } catch (error) {
    console.error("Microphone error:", error);
    updateVoiceStatus("Microphone permission denied");
  }
}

function disableMicrophone() {
  micEnabled = false;

  if (localStream) {
    localStream.getTracks().forEach(track => track.stop());
    localStream = null;
  }

  if (micToggle) {
    micToggle.textContent = "MIC OFF";
    micToggle.classList.remove("active");
  }

  updateVoiceStatus("Microphone is off");
}

async function toggleMicrophone() {
  if (micEnabled) {
    disableMicrophone();
  } else {
    await enableMicrophone();
  }
}

function closePeer(peerId) {
  const peer = peers.get(peerId);
  if (!peer) return;

  try {
    peer.pc.close();
  } catch (error) {
    console.error(error);
  }

  if (peer.audio) {
    peer.audio.srcObject = null;
    peer.audio.remove();
  }

  peers.delete(peerId);
  pendingCandidates.delete(peerId);
}

function cleanupVoice() {
  micEnabled = false;

  if (localStream) {
    localStream.getTracks().forEach(track => track.stop());
    localStream = null;
  }

  for (const peerId of [...peers.keys()]) {
    closePeer(peerId);
  }

  peers.clear();
  pendingCandidates.clear();

  if (micToggle) {
    micToggle.disabled = true;
    micToggle.textContent = "MIC OFF";
    micToggle.classList.remove("active");
  }

  updateVoiceStatus("Microphone is off");
}

// ---------------- BUTTON EVENTS ----------------

rollBtn.disabled = true;

makeTrack();
renderTokens();

createBtn.addEventListener("click", () => {
  socket.emit("createRoom");
  statusText.textContent = "Creating room...";
});

joinBtn.addEventListener("click", () => {
  const code = roomInput.value.trim().toUpperCase();

  if (!code) {
    statusText.textContent = "Enter Room Code!";
    return;
  }

  socket.emit("joinRoom", code);
  statusText.textContent = "Joining room...";
});

function rollOfflineDice(player) {
  if (
    !isOfflineGame ||
    offlineGameFinished ||
    player !== offlineTurn ||
    !myTurn ||
    currentDice !== 0 ||
    animationBusy
  ) return;

  gameAudio.play("roll");
  currentDice = Math.floor(Math.random() * 6) + 1;

  diceText.textContent = currentDice;
  diceText.classList.remove("rolling");
  void diceText.offsetWidth;
  diceText.classList.add("rolling");

  selectableTokens = getSelectableTokens();

  if (selectableTokens.length === 0) {
    statusText.textContent = playerColors[player] + " has no valid move. Turn passed!";
    currentDice = 0;
    selectableTokens = [];
    offlineTurn = offlinePlayerIndices[
      (offlinePlayerIndices.indexOf(offlineTurn) + 1) % offlinePlayerIndices.length
    ];
    myPlayerIndex = offlineTurn;
    myTurn = true;
    showTurn(offlineTurn);
    updateRollButton();
    renderTokens();
    return;
  }

  if (selectableTokens.length === 1) {
    moveSelectedToken(selectableTokens[0]);
    return;
  }

  statusText.textContent = playerColors[player] + " rolled " + currentDice + ". Select a token!";
  updateRollButton();
  renderTokens();
}

rollBtn.addEventListener("click", () => {
  if (isOfflineGame) {
    rollOfflineDice(offlineTurn);
    return;
  }

  if (
    !currentRoom ||
    !myTurn ||
    playerCount < 2 ||
    currentDice !== 0 ||
    animationBusy
  ) return;

  gameAudio.play("roll");
  rollBtn.disabled = true;

  diceText.classList.remove("rolling");
  void diceText.offsetWidth;
  diceText.classList.add("rolling");

  socket.emit("rollDice", currentRoom);
});

if (micToggle) {
  micToggle.addEventListener("click", toggleMicrophone);
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden && micEnabled) {
    disableMicrophone();
  }
});

if (restartBtn) {
  restartBtn.addEventListener("click", () => {
    if (!currentRoom) return;

    socket.emit("restartGame", currentRoom);
  });
}

const playAgainBtn = document.getElementById("playAgain");

if (playAgainBtn) {
  playAgainBtn.addEventListener("click", () => {
    if (!currentRoom) {
      statusText.textContent = "Room connection missing. Please rejoin.";
      return;
    }

    playAgainBtn.disabled = true;
    playAgainBtn.textContent = "WAITING FOR PLAYERS...";
    socket.emit("restartGame", currentRoom);
  });
}

if (leaveBtn) {
  leaveBtn.addEventListener("click", () => {
    if (currentRoom) {
      socket.emit("leaveRoom", currentRoom);
    }

    cleanupVoice();

    currentRoom = "";
    isOfflineGame = false;
    offlineTurn = 0;
    offlinePlayerCount = 0;
    offlinePlayerIndices = [];
    offlineGameFinished = false;

    const voicePanel = document.querySelector(".voice-panel");
    if (voicePanel) voicePanel.hidden = false;

    const controls = document.querySelector(".controls");
    if (controls) controls.hidden = false;

    if (micToggle) micToggle.disabled = false;

    document.querySelectorAll(".home-dice").forEach(button => {
      button.hidden = true;
    });

    if (gamePanel) gamePanel.hidden = true;
      if (lobbyPanel) lobbyPanel.hidden = false;
    myPlayerIndex = -1;
    myTurn = false;
    playerCount = 0;
    currentDice = 0;
    selectableTokens = [];

    positions = Array.from(
      { length: 4 },
      () => [-1, -1, -1, -1]
    );

    renderTokens();
    updateRollButton();

    if (resultPanel) resultPanel.hidden = true;

    statusText.textContent = "You left the room.";
  });
}

// ---------------- SOCKET EVENTS ----------------

socket.on("connect", () => {
  if (connectionStatus) {
    connectionStatus.textContent = "Connected";
  }
});

socket.on("disconnect", () => {
  if (connectionStatus) {
    connectionStatus.textContent = "Disconnected";
  }

  cleanupVoice();
});

socket.on("roomCreated", data => {
  currentRoom = data.code;
  myPlayerIndex = data.playerIndex;
  playerCount = 1;

  roomInput.value = data.code;
if (enterRoomBtn) enterRoomBtn.disabled = false;

  if (micToggle) micToggle.disabled = false;

  statusText.textContent =
    "Room created! Room Code: " + data.code;

  updateRollButton();
});

socket.on("roomJoined", data => {
  currentRoom = data.code;
  if (gamePanel) gamePanel.hidden = false;
  if (lobbyPanel) lobbyPanel.hidden = true;
  myPlayerIndex = data.playerIndex;

  if (micToggle) micToggle.disabled = false;

  statusText.textContent = "Joined room!";

  socket.emit("voice-ready", currentRoom);

  updateRollButton();
});

socket.on("roomReady", data => {
  playerCount = data.players;

  statusText.textContent =
    "Players connected: " + playerCount;

  updateRollButton();
});

socket.on("gameUpdate", data => {
  updateQueue = updateQueue
    .then(() => animateGameUpdate(data))
    .catch(error => {
      console.error("Animation error:", error);

      positions = data.positions || positions;
      animationBusy = false;

      renderTokens();
      updateRollButton();
    });
});

socket.on("diceResult", async data => {
  if (data.dice === 6) gameAudio.play("six");
  const cubeFaces = [1, 2, 3, 4, 5, 6].map((value, index) => {
    const pips = Array.from({length: 9}, (_, i) =>
      [0, 1, 2, 3, 4, 5, 6, 7, 8].includes(i) &&
      ({
        1: [4],
        2: [0, 8],
        3: [0, 4, 8],
        4: [0, 2, 6, 8],
        5: [0, 2, 4, 6, 8],
        6: [0, 2, 3, 5, 6, 8]
      }[value].includes(i))
        ? '<i class="pip"></i>' : '<i></i>'
    ).join("");
    return '<span class="cube-face cube-face-' + value + '">' + pips + '</span>';
  }).join("");

  diceText.innerHTML =
    '<span class="dice-cube" data-value="' + data.dice + '">' +
    cubeFaces + '</span>';

  if (data.player === myPlayerIndex) {
    await updateQueue;

    myTurn = true;
    currentDice = data.dice;
    selectableTokens = getSelectableTokens();

    renderTokens();

    if (selectableTokens.length === 1) {
      statusText.textContent =
        "Only one valid token! Moving automatically.";

      moveSelectedToken(selectableTokens[0]);

    } else if (selectableTokens.length === 0) {
      statusText.textContent =
        "No valid token available.";

    } else {
      statusText.textContent =
        playerColors[data.player] +
        " TURN — Dice: " + data.dice +
        ". Select your token.";
    }
  } else {
    statusText.textContent =
      playerColors[data.player] +
      " rolled " + data.dice;
  }

  updateRollButton();
});

socket.on("gameWon", data => {
  gameAudio.play("win");
  statusText.textContent =
    data.player === myPlayerIndex
      ? "🏆 You won!"
      : playerColors[data.player] + " WON!";

  rollBtn.disabled = true;

  if (resultPanel) {
    resultPanel.hidden = false;
  }

  if (resultTitle) {
    resultTitle.textContent = "CONGRATULATIONS!";
  }

  if (resultMessage) {
    resultMessage.textContent =
      data.player === myPlayerIndex
        ? "You are the champion! You won the game."
        : playerColors[data.player] + " player is the champion!";
  }
});

socket.on("restartVoteRequest", data => {
  if (data.proposer === socket.id) {
    statusText.textContent = "Restart vote sent. Waiting for other players...";
    return;
  }

  const confirmBox = document.getElementById("restartConfirm");
  const confirmText = document.getElementById("restartConfirmText");

  if (confirmText) confirmText.textContent = "A player wants to restart. Do you agree?";
  if (confirmBox) confirmBox.hidden = false;
});

function sendRestartVote(accept) {
  if (!currentRoom) return;

  socket.emit("restartVoteResponse", {
    code: currentRoom,
    accept
  });

  const confirmBox = document.getElementById("restartConfirm");
  if (confirmBox) confirmBox.hidden = true;
}

const restartAcceptBtn = document.getElementById("restartAccept");
const restartRejectBtn = document.getElementById("restartReject");

if (restartAcceptBtn) {
  restartAcceptBtn.addEventListener("click", () => sendRestartVote(true));
}

if (restartRejectBtn) {
  restartRejectBtn.addEventListener("click", () => sendRestartVote(false));
}

socket.on("restartVoteUpdate", data => {
  statusText.textContent =
    "Restart votes: " + data.votes + "/" + data.total;
});

socket.on("restartVoteCancelled", message => {
  statusText.textContent = message || "Restart vote cancelled.";

  if (playAgainBtn) {
    playAgainBtn.disabled = false;
    playAgainBtn.textContent = "PLAY AGAIN";
  }
});

socket.on("gameRestarted", data => {
  if (playAgainBtn) {
    playAgainBtn.disabled = false;
    playAgainBtn.textContent = "PLAY AGAIN";
  }

  positions = data.positions.map(row => [...row]);

  currentDice = 0;
  selectableTokens = [];
  myTurn = data.turn === myPlayerIndex;
  window.activeTurnPlayer = data.turn;
  setTurnHighlight(data.turn);

  if (resultPanel) resultPanel.hidden = true;

  renderTokens();
  updateRollButton();

  statusText.textContent = "New game started!";
});

socket.on("playerLeft", data => {
  playerCount = data.players;

  statusText.textContent =
    "A player left. Players connected: " + playerCount;

  updateRollButton();
});

socket.on("roomError", message => {
  statusText.textContent = message;
});

// ---------------- VOICE SOCKET EVENTS ----------------

socket.on("voice-existing-peers", data => {
  if (!data || !Array.isArray(data.peers)) return;

  data.peers.forEach(peerId => {
    if (peerId) createPeer(peerId);
  });
});

socket.on("voice-peer-joined", data => {
  if (!data || !data.peerId) return;

  createPeer(data.peerId);
});

socket.on("voice-offer", async data => {
  if (!data || !data.from || !data.offer) return;

  const peer = createPeer(data.from);
  if (!peer) return;

  const pc = peer.pc;

  try {
    const offerCollision =
      peer.makingOffer ||
      pc.signalingState !== "stable";

    peer.ignoreOffer =
      !peer.polite && offerCollision;

    if (peer.ignoreOffer) return;

    if (offerCollision) {
      await pc.setLocalDescription({
        type: "rollback"
      });
    }

    await pc.setRemoteDescription(data.offer);

    await addPendingCandidates(data.from, pc);

    await pc.setLocalDescription();

    socket.emit("voice-answer", {
      code: currentRoom,
      target: data.from,
      answer: pc.localDescription
    });

  } catch (error) {
    console.error("Voice offer handling error:", error);
  }
});

socket.on("voice-answer", async data => {
  if (!data || !data.from || !data.answer) return;

  const peer = peers.get(data.from);
  if (!peer) return;

  try {
    await peer.pc.setRemoteDescription(data.answer);
    await addPendingCandidates(data.from, peer.pc);
  } catch (error) {
    console.error("Voice answer error:", error);
  }
});

socket.on("voice-ice", async data => {
  if (!data || !data.from || !data.candidate) return;

  const peer = peers.get(data.from);

  if (!peer) {
    if (!pendingCandidates.has(data.from)) {
      pendingCandidates.set(data.from, []);
    }

    pendingCandidates.get(data.from).push(data.candidate);
    return;
  }

  try {
    if (peer.pc.remoteDescription) {
      await peer.pc.addIceCandidate(data.candidate);
    } else {
      if (!pendingCandidates.has(data.from)) {
        pendingCandidates.set(data.from, []);
      }

      pendingCandidates.get(data.from).push(data.candidate);
    }
  } catch (error) {
    if (!peer.ignoreOffer) {
      console.error("ICE error:", error);
    }
  }
});

socket.on("voice-peer-left", data => {
  if (!data || !data.peerId) return;

  closePeer(data.peerId);
  updateVoiceStatus("A player disconnected from voice chat.");
});

socket.on("connect_error", () => {
  if (connectionStatus) {
    connectionStatus.textContent = "Connection error";
  }

  statusText.textContent =
    "Connection error. Refresh the page.";
});
