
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

function updateRollButton() {
  rollBtn.disabled = !(
    currentRoom &&
    playerCount >= 2 &&
    myTurn &&
    currentDice === 0
  );
}

function makeTrack() {
  const previousPositions = new Map();

  document.querySelectorAll(".track-piece").forEach(el => {
    const id = el.dataset.tokenId;

    if (id) {
      previousPositions.set(id, el.getBoundingClientRect());
    }

    el.remove();
  });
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
function getSelectableTokens() {
  if (currentDice === 0) return [];

  return positions[myPlayerIndex]
    .map((position, index) => {
      if (position === 56) return -1;
      if (position === -1 && currentDice === 6) return index;
      if (position >= 0 && position + currentDice <= 56) {
        return index;
      }
      return -1;
    })
    .filter(index => index !== -1);
}
function selectToken(player, index) {
  if (player !== myPlayerIndex) return;

  if (!myTurn || currentDice === 0 || playerCount < 2) {
    statusText.textContent =
      "Wait for your turn and roll the dice!";
    return;
  }

  selectableTokens = getSelectableTokens();

  if (!selectableTokens.includes(index)) {
    statusText.textContent = "Invalid token! Select another.";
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
function renderTokens() {
  document.querySelectorAll(
    ".track-piece"
  ).forEach(el => el.remove());

  const homeSelectors = [
    ".red-home .pieces span",
    ".green-home .pieces span",
    ".blue-home .pieces span",
    ".yellow-home .pieces span"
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

      let point;

      if (position <= 50) {
        const start = player * 13;
        point = path[(start + position) % 52];
      } else {
        point = homeLanes[player][position - 51];
      }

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
piece.dataset.tokenId = player + "-" + token;
      piece.textContent = colors[player];

      piece.style.position = "absolute";
      piece.style.width = "50%";
      piece.style.height = "50%";
      piece.style.left = (index % 2) * 50 + "%";
      piece.style.top = Math.floor(index / 2) * 50 + "%";
      piece.style.display = "grid";
      piece.style.placeItems = "center";
      piece.style.fontSize = "13px";
      piece.style.zIndex = "5";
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
          piece.style.transition = "transform 0.3s ease";
          piece.style.transform = "translate(0, 0)";
        });
      }
    });
  }
}

function showTurn(turn) {
  const color = playerColors[turn];

  if (turn === myPlayerIndex) {
    statusText.textContent =
      "🟢 " + color + " TURN — Your turn! Roll the dice.";
  } else {
    statusText.textContent =
      "⏳ " + color + " TURN — Opponent's turn!";
  }
}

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

socket.on("roomCreated", data => {
  currentRoom = data.code;
  myPlayerIndex = data.playerIndex;
  playerCount = 1;

  roomInput.value = data.code;

  statusText.textContent =
    "Room created! Waiting for players.";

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

  statusText.textContent =
    "Players connected: " + playerCount;

  updateRollButton();
});

socket.on("gameUpdate", data => {
  playerCount = data.players ?? playerCount;

  myTurn = data.turn === myPlayerIndex;
  positions = data.positions || positions;

  currentDice = 0;

  renderTokens();
  updateRollButton();

  if (playerCount >= 2) {
    showTurn(data.turn);
  } else {
    statusText.textContent =
      "Waiting for at least 2 players...";
  }
});

rollBtn.addEventListener("click", () => {
  if (
    !currentRoom ||
    !myTurn ||
    playerCount < 2 ||
    currentDice !== 0
  ) return;

  rollBtn.disabled = true;
diceText.classList.remove("rolling");
void diceText.offsetWidth;
diceText.classList.add("rolling");
  socket.emit("rollDice", currentRoom);
});

socket.on("diceResult", data => {
const diceFaces = ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];

diceText.innerHTML =
  '<span class="dice-face">' + diceFaces[data.dice] +
  '</span><span class="dice-point">' + data.dice +
  '</span><small class="dice-label">DICE</small>';
  if (data.player === myPlayerIndex) {
    currentDice = data.dice;
selectableTokens = getSelectableTokens();

if (selectableTokens.length === 1) {
  statusText.textContent =
    "Only one valid token! Select it.";
} else if (selectableTokens.length === 0) {
  statusText.textContent =
    "No valid token available.";
}
    statusText.textContent =
      playerColors[data.player] +
      " TURN — Dice: " + data.dice +
      ". Select your token.";
  } else {
    statusText.textContent =
      playerColors[data.player] +
      " rolled " + data.dice;
  }

  updateRollButton();
});

socket.on("gameWon", data => {
  statusText.textContent =
    data.player === myPlayerIndex
      ? "🏆 You won!"
      : playerColors[data.player] + " WON!";

  rollBtn.disabled = true;
});

socket.on("roomError", message => {
  statusText.textContent = message;
});

socket.on("connect_error", () => {
  statusText.textContent =
    "Connection error. Refresh the page.";
});
