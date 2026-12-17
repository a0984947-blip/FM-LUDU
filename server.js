const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static("public"));

const rooms = new Map();
const SAFE_SQUARES = [0, 8, 13, 21, 26, 34, 39, 47];

function activePlayerCount(room) {
  return room.players.filter(Boolean).length;
}

function nextActivePlayer(room, current) {
  for (let i = 1; i <= room.players.length; i++) {
    const next = (current + i) % room.players.length;
    if (room.players[next]) return next;
  }
  return current;
}

function sendGameUpdate(code, room) {
  io.to(code).emit("gameUpdate", {
    turn: room.turn,
    positions: room.positions,
    players: activePlayerCount(room),
    finished: room.finished,
    host: room.host
  });
}

function resetRoom(room) {
  room.turn = 0;
  room.dice = 0;
  room.finished = false;
  room.winner = null;
  room.positions = Array.from({ length: 4 }, () => [-1, -1, -1, -1]);
}

io.on("connection", socket => {

  socket.on("createRoom", () => {
    let code;

    do {
      code = Math.random().toString(36).substring(2, 8).toUpperCase();
    } while (rooms.has(code));

    const room = {
      players: [socket.id, null, null, null],
      host: socket.id,
      turn: 0,
      dice: 0,
      finished: false,
      winner: null,
      restartVote: null,
      positions: Array.from({ length: 4 }, () => [-1, -1, -1, -1])
    };

    rooms.set(code, room);
    socket.join(code);

    socket.emit("roomCreated", {
      code,
      playerIndex: 0
    });

    io.to(code).emit("roomReady", {
      players: activePlayerCount(room)
    });

    sendGameUpdate(code, room);
    socket.emit("voice-existing-peers", {
      peers: room.players.filter(id => id && id !== socket.id)
    });
  });

  socket.on("joinRoom", rawCode => {
    const code = String(rawCode || "").trim().toUpperCase();
    const room = rooms.get(code);

    if (!room) {
      socket.emit("roomError", "Room not found!");
      return;
    }

    if (room.finished) {
      socket.emit("roomError", "Game finished. Start a new room!");
      return;
    }

    if (room.players.includes(socket.id)) return;

    if (activePlayerCount(room) >= 4) {
      socket.emit("roomError", "Room is full!");
      return;
    }

    const occupied = activePlayerCount(room);
    const playerIndex = occupied === 1
      ? 2
      : room.players.findIndex(player => !player);

    room.players[playerIndex] = socket.id;
    socket.join(code);

    socket.emit("roomJoined", {
      code,
      playerIndex
    });

    io.to(code).emit("roomReady", {
      players: activePlayerCount(room)
    });

    sendGameUpdate(code, room);
socket.emit("voice-existing-peers", {
  peers: room.players.filter(id => id && id !== socket.id)
});
  });

  socket.on("rollDice", rawCode => {
    const code = String(rawCode || "").trim().toUpperCase();
    const room = rooms.get(code);

    if (!room || room.finished) return;
    if (activePlayerCount(room) < 2) return;
    if (room.players[room.turn] !== socket.id) return;
    if (room.dice !== 0) return;

    const player = room.turn;
    const dice = Math.floor(Math.random() * 6) + 1;

    room.dice = dice;

    io.to(code).emit("diceResult", {
      dice,
      player
    });

    const hasLegalMove = room.positions[player].some(position => {
      if (position === -1) return dice === 6;
      if (position === 56) return false;
      return position + dice <= 56;
    });

    if (!hasLegalMove) {
      room.dice = 0;
      room.turn = nextActivePlayer(room, player);

      io.to(code).emit(
        "roomError",
        "No valid move. Turn passed!"
      );

      sendGameUpdate(code, room);
    }
  });

  socket.on("moveToken", data => {
    if (!data || typeof data.code !== "string") return;

    const code = data.code.trim().toUpperCase();
    const room = rooms.get(code);

    if (!room || room.finished) return;
    if (activePlayerCount(room) < 2) return;

    const playerIndex = room.players.indexOf(socket.id);

    if (playerIndex < 0 || playerIndex !== room.turn) return;
    if (room.dice < 1 || room.dice > 6) return;

    const tokenIndex = Number(data.tokenIndex);

    if (!Number.isInteger(tokenIndex) ||
        tokenIndex < 0 ||
        tokenIndex > 3) return;

    const currentPosition = room.positions[playerIndex][tokenIndex];

    if (currentPosition === -1 && room.dice !== 6) {
      socket.emit("roomError", "You need a 6 to move out!");
      return;
    }

    if (currentPosition === 56) {
      socket.emit("roomError", "This token has finished!");
      return;
    }

    const newPosition =
      currentPosition === -1 ? 0 : currentPosition + room.dice;

    if (newPosition > 56) {
      socket.emit("roomError", "Move not possible!");
      return;
    }

    room.positions[playerIndex][tokenIndex] = newPosition;

    let captured = false;

    if (newPosition <= 50) {
      const targetSquare =
        (playerIndex * 13 + newPosition) % 52;

      if (!SAFE_SQUARES.includes(targetSquare)) {
        const opponents = [];

        for (let p = 0; p < 4; p++) {
          if (p === playerIndex || !room.players[p]) continue;

          for (let t = 0; t < 4; t++) {
            const opponentPosition = room.positions[p][t];

            if (opponentPosition < 0 || opponentPosition > 50) {
              continue;
            }

            const opponentSquare =
              (p * 13 + opponentPosition) % 52;

            if (opponentSquare === targetSquare) {
              opponents.push({ player: p, token: t });
            }
          }
        }

        if (opponents.length === 1) {
          const opponent = opponents[0];

          room.positions[opponent.player][opponent.token] = -1;
          captured = true;
        }
      }
    }

    const rolledSix = room.dice === 6;
    room.dice = 0;

    if (room.positions[playerIndex].every(position => position === 56)) {
      room.finished = true;
      room.winner = playerIndex;

      io.to(code).emit("gameWon", {
        player: playerIndex
      });

      sendGameUpdate(code, room);
      return;
    }

    if (!rolledSix && !captured) {
      room.turn = nextActivePlayer(room, playerIndex);
    }

    sendGameUpdate(code, room);
  });

  socket.on("restartGame", rawCode => {
    const code = String(rawCode || "").trim().toUpperCase();
    const room = rooms.get(code);

    if (!room) return;
    if (!room.players.includes(socket.id)) return;
    if (room.restartVote) {
      socket.emit("roomError", "Restart vote is already active!");
      return;
    }

    const voters = room.players.filter(Boolean);
    const votes = { [socket.id]: true };

    room.restartVote = {
      voters,
      votes,
      proposer: socket.id,
      timer: setTimeout(() => {
        if (!room.restartVote || room.restartVote.votes !== votes) return;
        room.restartVote = null;
        io.to(code).emit("restartVoteCancelled", "Restart vote timed out.");
      }, 30000)
    };

    io.to(code).emit("restartVoteRequest", {
      proposer: socket.id,
      votes: 1,
      total: voters.length
    });

    if (voters.every(id => votes[id] === true)) {
      clearTimeout(room.restartVote.timer);
      room.restartVote = null;
      resetRoom(room);
      io.to(code).emit("gameRestarted", {
        turn: 0,
        positions: room.positions
      });
      sendGameUpdate(code, room);
    }
  });

  socket.on("restartVoteResponse", data => {
    if (!data || typeof data !== "object") return;

    const code = String(data.code || "").trim().toUpperCase();
    const room = rooms.get(code);
    if (!room || !room.restartVote) return;

    const vote = room.restartVote;
    if (!vote.voters.includes(socket.id)) return;
    if (vote.votes[socket.id] !== undefined) return;

    if (data.accept !== true) {
      clearTimeout(vote.timer);
      room.restartVote = null;
      io.to(code).emit("restartVoteCancelled", "A player rejected the restart.");
      return;
    }

    vote.votes[socket.id] = true;
    const approved = vote.voters.filter(id => vote.votes[id] === true).length;

    io.to(code).emit("restartVoteUpdate", {
      votes: approved,
      total: vote.voters.length
    });

    if (approved === vote.voters.length) {
      clearTimeout(vote.timer);
      room.restartVote = null;
      resetRoom(room);
      io.to(code).emit("gameRestarted", {
        turn: 0,
        positions: room.positions
      });
      sendGameUpdate(code, room);
    }
  });

  socket.on("leaveRoom", rawCode => {
    const code = String(rawCode || "").trim().toUpperCase();
    const room = rooms.get(code);

    if (!room) return;

    const playerIndex = room.players.indexOf(socket.id);

    if (playerIndex === -1) return;

    room.players[playerIndex] = null;
    room.positions[playerIndex] = [-1, -1, -1, -1];

    socket.leave(code);

    if (room.host === socket.id) {
      room.host = room.players.find(Boolean) || null;
    }

    if (activePlayerCount(room) === 0) {
      rooms.delete(code);
      return;
    }

    if (room.turn === playerIndex) {
      room.dice = 0;
      room.turn = nextActivePlayer(room, playerIndex);
    }

    io.to(code).emit("playerLeft", {
      playerIndex,
      players: activePlayerCount(room)
    });

    sendGameUpdate(code, room);
  });

  // Voice-chat signaling: only room members can exchange messages.
  socket.on("voice-ready", rawCode => {
    const code = String(rawCode || "").trim().toUpperCase();
    const room = rooms.get(code);

    if (!room || !room.players.includes(socket.id)) return;

    socket.to(code).emit("voice-peer-joined", {
      peerId: socket.id
    });
  });

  socket.on("voice-offer", data => {
    if (!data || typeof data.code !== "string") return;

    const code = data.code.trim().toUpperCase();
    const room = rooms.get(code);

    if (!room || !room.players.includes(socket.id)) return;
    if (!room.players.includes(data.target)) return;

    io.to(data.target).emit("voice-offer", {
      from: socket.id,
      offer: data.offer
    });
  });

  socket.on("voice-answer", data => {
    if (!data || typeof data.code !== "string") return;

    const code = data.code.trim().toUpperCase();
    const room = rooms.get(code);

    if (!room || !room.players.includes(socket.id)) return;
    if (!room.players.includes(data.target)) return;

    io.to(data.target).emit("voice-answer", {
      from: socket.id,
      answer: data.answer
    });
  });

  socket.on("voice-ice", data => {
    if (!data || typeof data.code !== "string") return;

    const code = data.code.trim().toUpperCase();
    const room = rooms.get(code);

    if (!room || !room.players.includes(socket.id)) return;
    if (!room.players.includes(data.target)) return;

    io.to(data.target).emit("voice-ice", {
      from: socket.id,
      candidate: data.candidate
    });
  });

  socket.on("disconnect", () => {
    for (const [code, room] of rooms) {
      const playerIndex = room.players.indexOf(socket.id);

      if (playerIndex === -1) continue;

      room.players[playerIndex] = null;
      room.positions[playerIndex] = [-1, -1, -1, -1];

      socket.to(code).emit("voice-peer-left", {
        peerId: socket.id
      });

      if (room.host === socket.id) {
        room.host = room.players.find(Boolean) || null;
      }

      if (activePlayerCount(room) === 0) {
        rooms.delete(code);
        continue;
      }

      if (room.turn === playerIndex) {
        room.dice = 0;
        room.turn = nextActivePlayer(room, playerIndex);
      }

      io.to(code).emit("playerLeft", {
        playerIndex,
        players: activePlayerCount(room)
      });

      sendGameUpdate(code, room);
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, "0.0.0.0", () => {
  console.log("FM LUDU server running on port 3000");
});
