
const socket = io();

const createBtn = document.getElementById("create");
const joinBtn = document.getElementById("join");
const roomInput = document.getElementById("roomCode");
const statusText = document.getElementById("status");
const rollBtn = document.getElementById("roll");
const diceText = document.getElementById("dice");
const board = document.getElementById("board");

let currentRoom = "";
let myPlayerIndex = -1;
let myTurn = false;
let playerCount = 0;
let currentDice = 0;
let positions = Array.from({ length: 4 }, () => [-1, -1, -1, -1]);

const colors = ["🔴", "🟢", "🔵", "🟡"];

const path = [
  [6,1],[6,2],[6,3],[6,4],[6,5],
  [5,6],[4,6],[3,6],[2,6],[1,6],[0,6],
  [0,7],[0,8],[1,8],[2,8],[3,8],[4,8],[5,8],
  [6,9],[6,10],[6,11],[6,12],[6,13],[6,14],
  [7,14],[8,14],[8,13],[8,12],[8,11],[8,10],
  [8,9],[9,8],[10,8],[11,8],[12,8],[13,8],
  [14,8],[14,7],[14,6],[13,6],[12,6],[11,6],
  [10,6],[9,6],[8,5],[8,4],[8,3],[8,2],
  [8,1],[7,0],[6,0],[8,0]
];

const homeLanes = [
  [[7,1],[7,2],[7,3],[7,4],[7,5],[7,6]],
  [[1,7],[2,7],[3,7],[4,7],[5,7],[6,7]],
  [[7,13],[7,12],[7,11],[7,10],[7,9],[7,8]],
  [[13,7],[12,7],[11,7],[10,7],[9,7],[8,7]]
];

const laneColors = ["#ed4545", "#36b879", "#4389ed", "#f3c744"];

function makeTrack() {
  document.querySelectorAll(".track-cell, .lane-cell").forEach(el => el.remove());

  path.forEach((point, index) => {
    const cell = document.createElement("div");
    cell.className = "track-cell";
    cell.style.gridRow = point[0] + 1;
    cell.style.gridColumn = point[1] + 1;
    cell.dataset.row = point[0];
    cell.dataset.col = point[1];
    cell.dataset.path = index;
    cell.style.background = "#fff";
    cell.style.border = "1px solid #b8bdc8";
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
      cell.style.border = "1px solid white";
      cell.style.position = "relative";
      board.appendChild(cell);
    });
  });
}

function updateRollButton() {
  rollBtn.disabled = !(
    playerCount >= 2 &&
    myTurn &&
    currentRoom &&
    currentDice === 0
  );
}

function selectToken(player, index) {
  if (player !== myPlayerIndex) return;
7
  if (!myTurn || currentDice === 0 || playerCount < 2) {
    statusText.textContent = "Wait for your turn and roll the dice!";
    return;
  }
  socket.emit("moveToken", {
    code: currentRoom,
    tokenIndex: index
  });

  currentDice = 0;
  updateRollButton();
  statusText.textContent = "Moving token...";
}

function renderTokens() {
  document.querySelectorAll(".track-piece").forEach(el => el.remove());

  for (let player = 0; player < 4; player++) {
    for (let i = 0; i < 4; i++) {
      const position = positions[player][i];

      const homeTokens = document.querySelectorAll(
        [".red-home", ".green-home", ".blue-home", ".yellow-home"][player] +
        " .pieces span"
      );

      if (homeTokens[i]) {
        homeTokens[i].style.display = position === -1 ? "grid" : "none";
      }

      if (position < 0) continue;

      let point;

      if (position <= 50) {
        const start = player * 13;
        point = path[(start + position) % 52];
      } else if (position <= 56) {
        point = homeLanes[player][position - 51];
      } else {
        continue;
      }

      const target = board.querySelector(
        `.track-cell[data-row="${point[0]}"][data-col="${point[1]}"], .lane-cell[data-row="${point[0]}"][data-col="${point[1]}"]`
      );

      if (!target) continue;

      const piece = document.createElement("div");
      piece.className = "track-piece";
      piece.textContent = colors[player];
      piece.style.fontSize = "19px";
      piece.style.cursor = "pointer";
      piece.style.position = "absolute";
      piece.style.inset = "0";
      piece.style.display = "grid";
      piece.style.placeItems = "center";
      piece.style.zIndex = "5";

      piece.addEventListener("click", () => selectToken(player, i));
      target.appendChild(piece);
    }
  }
}

rollBtn.disabled = true;
makeTrack();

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

socket.on("roomCreated", data => {
  currentRoom = data.code;
  myPlayerIndex = data.playerIndex;
  playerCount = 1;
  roomInput.value = data.code;
  statusText.textContent = "Room created! Waiting for 3 more players.";
  updateRollButton();
});

socket.on("roomJoined", data => {
  currentRoom = data.code;
  myPlayerIndex = data.playerIndex;
  statusText.textContent = "Joined room!";
  updateRollButton();
});

socket.on("roomReady", data => {
  playerCount = data.players;
  statusText.textContent = "Players connected: " + data.players;
  updateRollButton();
});

socket.on("gameUpdate", data => {
  myTurn = data.turn === myPlayerIndex;
  positions = data.positions || positions;
  currentDice = 0;
  renderTokens();
  updateRollButton();

  statusText.textContent = playerCount >= 2
    ? (myTurn ? "Your turn! Roll the dice." : "Opponent's turn!")
    : "Waiting for at least 2 players...";
});

rollBtn.addEventListener("click", () => {
  if (!currentRoom || !myTurn || playerCount < 2) return;
  rollBtn.disabled = true;
  socket.emit("rollDice", currentRoom);
});

socket.on("diceResult", data => {
  diceText.textContent = "🎲 " + data.dice;

  if (data.player === myPlayerIndex) {
    currentDice = data.dice;
    statusText.textContent = "Dice: " + data.dice + ". Select your token.";
  } else {
    statusText.textContent = "Opponent rolled " + data.dice;
  }

  updateRollButton();
});

document.querySelectorAll(".red-home .pieces span").forEach((token, i) => {
  token.addEventListener("click", () => selectToken(0, i));
});

document.querySelectorAll(".green-home .pieces span").forEach((token, i) => {
  token.addEventListener("click", () => selectToken(1, i));
});

document.querySelectorAll(".blue-home .pieces span").forEach((token, i) => {
  token.addEventListener("click", () => selectToken(2, i));
});

document.querySelectorAll(".yellow-home .pieces span").forEach((token, i) => {
  token.addEventListener("click", () => selectToken(3, i));
});

socket.on("gameWon", data => {
  statusText.textContent = data.player === myPlayerIndex ? "You won!" : "Opponent won!";
  rollBtn.disabled = true;
});

socket.on("roomError", message => {
  statusText.textContent = message;
});

socket.on("connect_error", () => {
  statusText.textContent = "Connection error. Refresh the page.";
});
