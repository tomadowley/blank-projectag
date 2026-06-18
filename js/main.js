// Entry point: builds procedural assets, wires input + pointer lock + UI
// overlays, and starts the game loop.

import { buildTextures } from "./assets/textures.js";
import { buildSprites } from "./assets/sprites.js";
import { resumeAudio } from "./assets/sound.js";
import { Game, STATE } from "./game.js";

const canvas = document.getElementById("screen");

const overlays = {
  menu: document.getElementById("menu"),
  pause: document.getElementById("pause"),
  gameover: document.getElementById("gameover"),
  victory: document.getElementById("victory"),
};
const messageLog = document.getElementById("message-log");

function hideAll() {
  for (const k in overlays) overlays[k].classList.add("hidden");
}

const ui = {
  showGameOver() { hideAll(); overlays.gameover.classList.remove("hidden"); exitPointerLock(); },
  showVictory(stats) {
    hideAll();
    const el = document.getElementById("victory-stats");
    el.innerHTML =
      `<div>${stats.level} cleared</div>` +
      `<div>Kills: ${stats.kills} / ${stats.total}</div>` +
      `<div>Health: ${stats.health}%</div>` +
      (stats.isFinal ? `<div style="color:#e8b04a">You cleared the final level! The horde regroups...</div>` : "");
    document.getElementById("next-btn").textContent = stats.isFinal ? "PLAY AGAIN" : "NEXT LEVEL";
    overlays.victory.classList.remove("hidden");
    exitPointerLock();
  },
  renderMessages(messages) {
    messageLog.innerHTML = "";
    for (const m of messages) {
      const div = document.createElement("div");
      div.className = "msg" + (m.t > 3 ? " fade" : "");
      div.textContent = m.text;
      messageLog.appendChild(div);
    }
  },
};

// Build assets (synchronous, procedural).
const textures = buildTextures();
const sprites = buildSprites();
const game = new Game(canvas, textures, sprites, ui);

// ---- Pointer lock ----
function requestPointerLock() {
  if (canvas.requestPointerLock) canvas.requestPointerLock();
}
function exitPointerLock() {
  if (document.exitPointerLock) document.exitPointerLock();
}

document.addEventListener("pointerlockchange", () => {
  if (document.pointerLockElement !== canvas && game.state === STATE.PLAY) {
    // lost lock -> pause
    game.setState(STATE.PAUSE);
    hideAll();
    overlays.pause.classList.remove("hidden");
  }
});

canvas.addEventListener("mousemove", (e) => {
  if (document.pointerLockElement === canvas) {
    game.input.mouseDX += e.movementX;
  }
});

canvas.addEventListener("mousedown", (e) => {
  if (game.state === STATE.PLAY) {
    if (e.button === 0) game.input.fire = true;
  }
});
window.addEventListener("mouseup", (e) => {
  if (e.button === 0) game.input.fire = false;
});

// ---- Keyboard ----
const keyMap = {
  KeyW: () => (game.input.forward = 1),
  KeyS: () => (game.input.forward = -1),
  KeyA: () => (game.input.strafe = -1),
  KeyD: () => (game.input.strafe = 1),
  ArrowLeft: () => (game.input.turn = -1),
  ArrowRight: () => (game.input.turn = 1),
  ArrowUp: () => (game.input.forward = 1),
  ArrowDown: () => (game.input.forward = -1),
};

const pressed = new Set();

window.addEventListener("keydown", (e) => {
  if (pressed.has(e.code)) return;
  pressed.add(e.code);
  resumeAudio();

  if (game.state === STATE.PLAY) {
    if (keyMap[e.code]) { keyMap[e.code](); e.preventDefault(); }
    switch (e.code) {
      case "ShiftLeft": case "ShiftRight": game.input.run = true; break;
      case "Space": game.input.use = true; e.preventDefault(); break;
      case "ControlLeft": case "ControlRight": game.input.fire = true; break;
      case "Tab": game.showMap = !game.showMap; e.preventDefault(); break;
      case "Digit1": game.switchWeapon(1); break;
      case "Digit2": game.switchWeapon(2); break;
      case "Digit3": game.switchWeapon(3); break;
      case "Digit4": game.switchWeapon(4); break;
      case "Digit5": game.switchWeapon(5); break;
      case "Digit6": game.switchWeapon(6); break;
      case "Escape": pauseGame(); break;
    }
  } else if (e.code === "Escape" && game.state === STATE.PAUSE) {
    resumeGame();
  }
});

window.addEventListener("keyup", (e) => {
  pressed.delete(e.code);
  if (game.state !== STATE.PLAY) return;
  switch (e.code) {
    case "KeyW": case "KeyS": case "ArrowUp": case "ArrowDown":
      if (!pressed.has("KeyW") && !pressed.has("ArrowUp") && !pressed.has("KeyS") && !pressed.has("ArrowDown"))
        game.input.forward = 0;
      break;
    case "KeyA": case "KeyD":
      if (!pressed.has("KeyA") && !pressed.has("KeyD")) game.input.strafe = 0;
      break;
    case "ArrowLeft": case "ArrowRight":
      if (!pressed.has("ArrowLeft") && !pressed.has("ArrowRight")) game.input.turn = 0;
      break;
    case "ShiftLeft": case "ShiftRight": game.input.run = false; break;
    case "ControlLeft": case "ControlRight": game.input.fire = false; break;
  }
});

// ---- UI buttons ----
function beginPlay() {
  hideAll();
  resumeAudio();
  requestPointerLock();
}

document.getElementById("start-btn").addEventListener("click", () => {
  game.startGame();
  beginPlay();
});
document.getElementById("resume-btn").addEventListener("click", resumeGame);
document.getElementById("restart-btn").addEventListener("click", () => {
  game.restartLevel();
  beginPlay();
});
document.getElementById("respawn-btn").addEventListener("click", () => {
  game.restartLevel();
  beginPlay();
});
document.getElementById("next-btn").addEventListener("click", () => {
  game.nextLevel();
  beginPlay();
});

function pauseGame() {
  if (game.state !== STATE.PLAY) return;
  game.setState(STATE.PAUSE);
  hideAll();
  overlays.pause.classList.remove("hidden");
  exitPointerLock();
}
function resumeGame() {
  game.setState(STATE.PLAY);
  hideAll();
  requestPointerLock();
}

game.start();
