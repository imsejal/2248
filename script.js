/**
 * 2248 Game
 * Features: score + best score (localStorage), moves, undo, new game,
 * keyboard (arrows/WASD) + mobile swipe, win/lose overlays,
 * theme + sound toggles (persisted).
 */

const SIZE = 4;
const WIN_TILE = 2248;

let board = [];
let score = 0;
let bestScore = 0;
let moves = 0;
let hasWon = false;
let keepPlaying = false;
let previousState = null; // { board, score, moves }

let soundEnabled = true;
let currentTheme = "light";

/* ---------- Audio ---------- */
const sounds = {
  start: new Audio("assets/music/start.mp3"),
  slide: new Audio("assets/music/swap.mp3"),
  gameover: new Audio("assets/music/game-over.wav"),
  click: new Audio("assets/music/click.wav"),
};

function playSound(name) {
  if (!soundEnabled) return;
  const s = sounds[name];
  if (!s) return;
  try {
    s.currentTime = 0;
    const p = s.play();
    if (p && typeof p.catch === "function") p.catch(() => {});
  } catch (_) {
    // Ignore audio errors (autoplay restrictions etc.)
  }
}

function stopAllSounds() {
  Object.values(sounds).forEach((s) => {
    try {
      s.pause();
      s.currentTime = 0;
    } catch (_) {}
  });
}

/* ---------- DOM helpers ---------- */
const $ = (id) => document.getElementById(id);

function setText(id, value) {
  const el = $(id);
  if (el) el.textContent = String(value);
}

/* ---------- Persistence ---------- */
function loadBestScore() {
  const v = Number(localStorage.getItem("bestScore2248"));
  bestScore = Number.isFinite(v) && v > 0 ? v : 0;
}

function saveBestScore() {
  localStorage.setItem("bestScore2248", String(bestScore));
}

function loadSettings() {
  const savedTheme = localStorage.getItem("theme2248");
  if (savedTheme === "dark" || savedTheme === "light") {
    currentTheme = savedTheme;
  }
  const savedSound = localStorage.getItem("sound2248");
  if (savedSound === "0") soundEnabled = false;
  if (savedSound === "1") soundEnabled = true;
}

function saveSettings() {
  localStorage.setItem("theme2248", currentTheme);
  localStorage.setItem("sound2248", soundEnabled ? "1" : "0");
}

/* ---------- Board ---------- */
function createEmptyBoard() {
  return Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
}

function cloneBoard(b) {
  return b.map((row) => row.slice());
}

function boardsEqual(a, b) {
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (a[r][c] !== b[r][c]) return false;
    }
  }
  return true;
}

function getEmptyCells(b) {
  const cells = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (b[r][c] === 0) cells.push({ r, c });
    }
  }
  return cells;
}

function spawnTile(b) {
  const empty = getEmptyCells(b);
  if (empty.length === 0) return null;
  const pick = empty[Math.floor(Math.random() * empty.length)];
  // 90% chance of 2, 10% chance of 4
  const value = Math.random() < 0.9 ? 2 : 4;
  b[pick.r][pick.c] = value;
  return { ...pick, value };
}

/* ---------- Rendering ---------- */
function setupBoardDOM() {
  const boardEl = $("board");
  boardEl.innerHTML = "";
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const tile = document.createElement("div");
      tile.id = `tile-${r}-${c}`;
      tile.className = "tile";
      tile.setAttribute("role", "gridcell");
      tile.setAttribute("aria-label", "empty");
      boardEl.appendChild(tile);
    }
  }
}

function renderBoard(spawnedCell) {
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const tile = $(`tile-${r}-${c}`);
      const value = board[r][c];
      tile.textContent = value ? String(value) : "";
      tile.className = "tile";
      if (value) {
        tile.classList.add(`x${value}`);
        tile.setAttribute("aria-label", String(value));
      } else {
        tile.setAttribute("aria-label", "empty");
      }
      if (spawnedCell && spawnedCell.r === r && spawnedCell.c === c) {
        tile.classList.add("tile-new");
      }
    }
  }
}

function updateScoreboard() {
  setText("score", score);
  setText("best-score", bestScore);
  setText("moves", moves);
  const undoBtn = $("undo-button");
  if (undoBtn) undoBtn.disabled = !previousState;
}

function updateBestScore() {
  if (score > bestScore) {
    bestScore = score;
    saveBestScore();
  }
  updateScoreboard();
}

/* ---------- Move logic ---------- */
function slideAndMergeLine(line) {
  const original = line.slice();
  let nums = line.filter((n) => n !== 0);
  let gained = 0;

  for (let i = 0; i < nums.length - 1; i++) {
    if (nums[i] === nums[i + 1]) {
      nums[i] *= 2;
      gained += nums[i];
      nums[i + 1] = 0;
    }
  }
  nums = nums.filter((n) => n !== 0);
  while (nums.length < SIZE) nums.push(0);

  const moved = nums.some((v, i) => v !== original[i]);
  return { line: nums, gained, moved };
}

function move(direction) {
  const before = cloneBoard(board);
  let gainedTotal = 0;
  let moved = false;

  const applyLineToRow = (r, newRow) => {
    for (let c = 0; c < SIZE; c++) board[r][c] = newRow[c];
  };
  const applyLineToCol = (c, newCol) => {
    for (let r = 0; r < SIZE; r++) board[r][c] = newCol[r];
  };

  if (direction === "left") {
    for (let r = 0; r < SIZE; r++) {
      const { line, gained, moved: m } = slideAndMergeLine(board[r]);
      if (m) moved = true;
      gainedTotal += gained;
      applyLineToRow(r, line);
    }
  } else if (direction === "right") {
    for (let r = 0; r < SIZE; r++) {
      const reversed = board[r].slice().reverse();
      const { line, gained, moved: m } = slideAndMergeLine(reversed);
      if (m) moved = true;
      gainedTotal += gained;
      applyLineToRow(r, line.reverse());
    }
  } else if (direction === "up") {
    for (let c = 0; c < SIZE; c++) {
      const col = [];
      for (let r = 0; r < SIZE; r++) col.push(board[r][c]);
      const { line, gained, moved: m } = slideAndMergeLine(col);
      if (m) moved = true;
      gainedTotal += gained;
      applyLineToCol(c, line);
    }
  } else if (direction === "down") {
    for (let c = 0; c < SIZE; c++) {
      const col = [];
      for (let r = 0; r < SIZE; r++) col.push(board[r][c]);
      const reversed = col.reverse();
      const { line, gained, moved: m } = slideAndMergeLine(reversed);
      if (m) moved = true;
      gainedTotal += gained;
      applyLineToCol(c, line.reverse());
    }
  }

  if (!moved) {
    board = before; // safety (should be identical)
    return false;
  }

  // Save undo state (state BEFORE this move)
  previousState = {
    board: before,
    score: score,
    moves: moves,
  };

  score += gainedTotal;
  moves += 1;
  updateBestScore();
  return true;
}

function canMove(b) {
  if (getEmptyCells(b).length > 0) return true;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const v = b[r][c];
      if (c < SIZE - 1 && b[r][c + 1] === v) return true;
      if (r < SIZE - 1 && b[r + 1][c] === v) return true;
    }
  }
  return false;
}

function hasWonTile(b) {
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (b[r][c] >= WIN_TILE) return true;
    }
  }
  return false;
}

/* ---------- Game flow ---------- */
function hideOverlays() {
  $("game-over-screen").classList.add("hidden");
  $("game-over-screen").setAttribute("aria-hidden", "true");
  $("win-screen").classList.add("hidden");
  $("win-screen").setAttribute("aria-hidden", "true");
}

function showGameOver() {
  setText("final-score", score);
  setText("final-best", bestScore);
  $("game-over-screen").classList.remove("hidden");
  $("game-over-screen").setAttribute("aria-hidden", "false");
  playSound("gameover");
}

function showWin() {
  setText("win-score", score);
  setText("win-best", bestScore);
  $("win-screen").classList.remove("hidden");
  $("win-screen").setAttribute("aria-hidden", "false");
}

function startNewGame() {
  board = createEmptyBoard();
  score = 0;
  moves = 0;
  hasWon = false;
  keepPlaying = false;
  previousState = null;
  hideOverlays();
  setupBoardDOM();
  spawnTile(board);
  const second = spawnTile(board);
  renderBoard(second);
  updateScoreboard();
}

function handleMove(direction) {
  // Don't allow moves when a modal is showing (except win screen handled separately)
  if (!$("game-over-screen").classList.contains("hidden")) return;
  if (!$("win-screen").classList.contains("hidden")) return;

  const moved = move(direction);
  if (!moved) return;

  playSound("slide");
  const spawned = spawnTile(board);
  renderBoard(spawned);
  updateScoreboard();

  if (!hasWon && hasWonTile(board)) {
    hasWon = true;
    if (!keepPlaying) {
      showWin();
      return;
    }
  }

  if (!canMove(board)) {
    showGameOver();
  }
}

function undo() {
  if (!previousState) return;
  board = cloneBoard(previousState.board);
  score = previousState.score;
  moves = previousState.moves;
  previousState = null; // single-step undo
  hideOverlays();
  // If they undid after winning, allow win to be shown again only if they reach it again.
  if (hasWon && !hasWonTile(board)) {
    hasWon = false;
    keepPlaying = false;
  }
  // If they already had reached 2248 and kept playing, keep hasWon true.
  if (hasWonTile(board)) {
    hasWon = true;
  }
  updateBestScore();
  renderBoard(null);
}

/* ---------- Input ---------- */
function handleKeyDown(e) {
  const key = e.key.toLowerCase();
  let direction = null;

  if (key === "arrowleft" || key === "a") direction = "left";
  else if (key === "arrowright" || key === "d") direction = "right";
  else if (key === "arrowup" || key === "w") direction = "up";
  else if (key === "arrowdown" || key === "s") direction = "down";

  if (!direction) return;
  e.preventDefault(); // prevent page scroll
  handleMove(direction);
}

function setupSwipe() {
  const boardEl = $("board");
  let startX = 0;
  let startY = 0;
  let startTime = 0;
  let tracking = false;

  const minDistance = 30;

  boardEl.addEventListener("touchstart", (e) => {
    if (!e.changedTouches || e.changedTouches.length === 0) return;
    const t = e.changedTouches[0];
    startX = t.clientX;
    startY = t.clientY;
    startTime = Date.now();
    tracking = true;
  }, { passive: true });

  boardEl.addEventListener("touchend", (e) => {
    if (!tracking || !e.changedTouches || e.changedTouches.length === 0) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - startX;
    const dy = t.clientY - startY;
    const dt = Date.now() - startTime;
    tracking = false;

    // Ignore tiny/slow accidental touches
    if (dt > 1000) return;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    if (Math.max(absX, absY) < minDistance) return;

    if (absX > absY) {
      handleMove(dx > 0 ? "right" : "left");
    } else {
      handleMove(dy > 0 ? "down" : "up");
    }
  }, { passive: true });
}

/* ---------- Theme & sound ---------- */
function applyTheme(theme) {
  currentTheme = theme === "dark" ? "dark" : "light";
  document.body.classList.remove("light-theme", "dark-theme");
  document.body.classList.add(`${currentTheme}-theme`);

  const btn = $("theme-button");
  if (btn) {
    const isDark = currentTheme === "dark";
    btn.innerHTML = isDark
      ? '<i class="fas fa-sun" aria-hidden="true"></i>'
      : '<i class="fas fa-moon" aria-hidden="true"></i>';
    btn.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
    btn.title = isDark ? "Switch to light mode" : "Switch to dark mode";
  }
  saveSettings();
}

function toggleTheme() {
  applyTheme(currentTheme === "dark" ? "light" : "dark");
  playSound("click");
}

function applySoundUI() {
  const btn = $("sound-button");
  if (!btn) return;
  btn.innerHTML = soundEnabled
    ? '<i class="fas fa-volume-up" aria-hidden="true"></i>'
    : '<i class="fas fa-volume-mute" aria-hidden="true"></i>';
  btn.setAttribute("aria-label", soundEnabled ? "Mute sound" : "Unmute sound");
  btn.title = soundEnabled ? "Mute sound" : "Unmute sound";
}

function toggleSound() {
  soundEnabled = !soundEnabled;
  if (!soundEnabled) stopAllSounds();
  applySoundUI();
  saveSettings();
  if (soundEnabled) playSound("click");
}

/* ---------- UI wiring ---------- */
function setupUI() {
  $("new-game-button").addEventListener("click", () => {
    playSound("click");
    startNewGame();
  });

  $("undo-button").addEventListener("click", () => {
    playSound("click");
    undo();
  });

  $("howto-button").addEventListener("click", () => {
    const panel = $("howto-panel");
    const btn = $("howto-button");
    const isHidden = panel.classList.toggle("hidden");
    btn.setAttribute("aria-expanded", String(!isHidden));
    playSound("click");
  });

  $("theme-button").addEventListener("click", toggleTheme);
  $("sound-button").addEventListener("click", toggleSound);

  $("try-again-button").addEventListener("click", () => {
    playSound("click");
    startNewGame();
  });

  $("keep-playing-button").addEventListener("click", () => {
    keepPlaying = true;
    hideOverlays();
    playSound("click");
  });

  $("win-new-game-button").addEventListener("click", () => {
    playSound("click");
    startNewGame();
  });

  document.addEventListener("keydown", handleKeyDown);
  setupSwipe();
}

/* ---------- Init ---------- */
function init() {
  loadSettings();
  loadBestScore();
  applyTheme(currentTheme);
  applySoundUI();
  setupUI();
  startNewGame();
  // Try to play start sound (may be blocked by browser autoplay policy)
  if (soundEnabled) playSound("start");
}

if (document.readyState === "loading") {
  window.addEventListener("DOMContentLoaded", init);
} else {
  init();
}

