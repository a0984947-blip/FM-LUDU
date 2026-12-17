
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const root = __dirname;
process.chdir(root);

const files = [
  "server.js",
  "public/game.js",
  "public/index.html",
  "public/style.css"
];

for (const file of files) {
  if (!fs.existsSync(file)) {
    console.error("File missing:", file);
    process.exit(1);
  }
}

const backupDir = path.join(
  "backup",
  "before-update-" + Date.now()
);

fs.mkdirSync(backupDir, { recursive: true });

for (const file of files) {
  const destination = path.join(backupDir, file);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(file, destination);
}

const gamePath = "public/game.js";
let game = fs.readFileSync(gamePath, "utf8");

const micStart = game.indexOf("async function enableMicrophone() {");
const micEnd = game.indexOf("async function toggleMicrophone() {");

if (micStart === -1 || micEnd === -1 || micEnd <= micStart) {
  console.error("Microphone function section not found. No changes made.");
  process.exit(1);
}

const micReplacement = `async function enableMicrophone() {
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
    localStream.getAudioTracks().forEach(track => {
      track.enabled = false;
    });
  }

  if (micToggle) {
    micToggle.textContent = "MIC OFF";
    micToggle.classList.remove("active");
  }

  updateVoiceStatus("Microphone is off");
}

`;

game = game.slice(0, micStart) +
  micReplacement +
  game.slice(micEnd);

const cleanupStart = game.indexOf("function cleanupVoice() {");
const cleanupEnd = game.indexOf("// ---------------- BUTTON EVENTS ----------------");

if (cleanupStart === -1 || cleanupEnd === -1 || cleanupEnd <= cleanupStart) {
  console.error("Voice cleanup section not found. No changes made.");
  process.exit(1);
}

const cleanupReplacement = `function cleanupVoice() {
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

`;

game = game.slice(0, cleanupStart) +
  cleanupReplacement +
  game.slice(cleanupEnd);

fs.writeFileSync(gamePath, game);

const cssPath = "public/style.css";
let css = fs.readFileSync(cssPath, "utf8");

const selectionStyle = `
.track-piece.token-selectable {
  animation: pulse 0.8s infinite alternate;
  filter: drop-shadow(0 0 8px #fff);
}
`;

if (!css.includes(".track-piece.token-selectable")) {
  css += "\n" + selectionStyle;
}

fs.writeFileSync(cssPath, css);

try {
  execFileSync("node", ["--check", "server.js"], { stdio: "inherit" });
  execFileSync("node", ["--check", "public/game.js"], { stdio: "inherit" });
} catch (error) {
  console.error("Syntax check failed. Restore files from:", backupDir);
  process.exit(1);
}

console.log("\nUpdate completed successfully!");
console.log("Backup saved in:", backupDir);
console.log("server.js and index.html were preserved.");
