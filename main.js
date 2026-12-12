(() => {
  "use strict";

  const $ = (selector) => document.querySelector(selector);
  const screens = ["#title-screen", "#lobby-screen", "#game-screen"];
  const roles = {
    manager: { name: "管理人", symbol: "⌂", team: "味方陣営" },
    psychic: { name: "霊能力者", symbol: "◉", team: "味方陣営" },
    miko: { name: "巫女", symbol: "⛩", team: "味方陣営" },
    curse_user: { name: "呪詛師", symbol: "✳", team: "敵陣営" }
  };

  let room = null;
  let selectedRole = "manager";
  let currentLocation = "エントランスホール";
  let logEntries = [];
  let startedAt = null;

  function showScreen(id) {
    screens.forEach((selector) => $(selector).classList.toggle("hidden", selector !== id));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function makeCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    return Array.from({ length: 8 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
  }

  function renderLobby() {
    const slots = $("#player-slots");
    $("#room-code").textContent = room ? room.code : "--------";
    $("#player-count").textContent = room ? room.players.length + " / 4" : "0 / 4";
    $("#add-preview-player").disabled = !room || room.players.length >= 4;
    $("#start-game").disabled = !room || room.players.length !== 4 || new Set(room.players.map(p => p.role)).size !== 4;
    if (!room) {
      slots.innerHTML = '<div class="empty-state"><span>＋</span><p>ルームを作成すると<br>プレイヤーが表示されます。</p></div>';
      $("#lobby-message").textContent = "ルームを作成して準備を始めてください。";
      return;
    }
    slots.innerHTML = room.players.map((player, index) => {
      const role = roles[player.role];
      return '<div class="player-slot"><span class="slot-avatar">' + (role ? role.symbol : "＋") + '</span><div class="slot-info"><strong>' + escapeHTML(player.name) + '</strong><small>' + (role ? role.name : "役職未設定") + '</small></div>' + (index === 0 ? '<span class="slot-host">HOST</span>' : "") + '</div>';
    }).join("");
    $("#lobby-message").textContent = room.players.length === 4
      ? "4人が揃いました。全員の役職が異なることを確認してください。"
      : "あと " + (4 - room.players.length) + " 人でゲームを開始できます。";
  }

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[char]);
  }

  function createRoom() {
    const name = $("#player-name").value.trim() || "Player 1";
    room = { code: makeCode(), players: [{ name, role: selectedRole, isHost: true }] };
    renderLobby();
  }

  function joinRoom() {
    const code = $("#room-code-input").value.trim().toUpperCase();
    if (!/^[A-Z0-9]{8}$/.test(code)) {
      $("#lobby-message").textContent = "ルームコードは8文字で入力してください。";
      return;
    }
    // Network room lookup will be connected in a later implementation step.
    $("#lobby-message").textContent = "通信機能は未接続です。現在はルームコードの形式確認のみ行えます。";
  }

  function addPreviewPlayer() {
    if (!room || room.players.length >= 4) return;
    const usedRoles = new Set(room.players.map(player => player.role));
    const nextRole = Object.keys(roles).find(role => !usedRoles.has(role));
    if (!nextRole) return;
    room.players.push({ name: "Guest " + room.players.length, role: nextRole, isHost: false });
    renderLobby();
  }

  function selectRole(role) {
    selectedRole = role;
    document.querySelectorAll(".role-card").forEach(card => card.classList.toggle("selected", card.dataset.role === role));
    if (room && room.players.length) {
      room.players[0].role = role;
      renderLobby();
    }
  }

  function startGame() {
    if (!room || room.players.length !== 4) return;
    const unique = new Set(room.players.map(player => player.role));
    if (unique.size !== 4) {
      $("#lobby-message").textContent = "役職が重複しています。4種類の役職を割り当ててください。";
      return;
    }
    startedAt = Date.now();
    $("#game-room-code").textContent = room.code;
    const me = room.players[0];
    const myRole = roles[me.role];
    $("#my-role-symbol").textContent = myRole.symbol;
    $("#my-role-name").textContent = myRole.name;
    $("#my-team").textContent = myRole.team;
    $("#my-team").classList.toggle("enemy", me.role === "curse_user");
    $("#game-player-list").innerHTML = room.players.map(player =>
      '<div class="game-player"><i></i><strong>' + escapeHTML(player.name) + '</strong><small>' + roles[player.role].name + '</small></div>'
    ).join("");
    logEntries = [];
    addLog("調査を開始しました。");
    showScreen("#game-screen");
  }

  function addLog(message) {
    const elapsed = startedAt ? Math.floor((Date.now() - startedAt) / 60000) : 0;
    const time = "23:" + String((47 + elapsed) % 60).padStart(2, "0");
    logEntries.unshift({ time, message });
    $("#log-list").innerHTML = logEntries.slice(0, 7).map(entry =>
      "<p><time>" + entry.time + "</time>" + escapeHTML(entry.message) + "</p>"
    ).join("");
  }

  function performAction(action) {
    const player = room.players[0];
    const role = player.role;
    const messages = {
      report: "管理人への異変報告を記録しました。",
      inspect: currentLocation + "を調査しました。目立った変化はありません。",
      notes: "調査記録を開きました。現在の記録は「" + logEntries.length + "件」です。"
    };
    if (action === "special") {
      if (role === "manager") messages.special = "管理人の権限：現在、退出命令を出せる対象はいません。";
      if (role === "psychic") messages.special = "霊能力者の行動：周囲の気配を確認しました。";
      if (role === "miko") messages.special = "巫女の行動：器の状態を確認しました。";
      if (role === "curse_user") messages.special = "呪詛師の行動：この試作版では能力の詳細は未実装です。";
    }
    addLog(messages[action] || messages.special || "行動を記録しました。");
  }

  $("#open-lobby").addEventListener("click", () => showScreen("#lobby-screen"));
  $("#back-title").addEventListener("click", () => showScreen("#title-screen"));
  $("#create-room").addEventListener("click", createRoom);
  $("#join-room").addEventListener("click", joinRoom);
  $("#add-preview-player").addEventListener("click", addPreviewPlayer);
  $("#start-game").addEventListener("click", startGame);
  $("#room-code-input").addEventListener("input", event => event.target.value = event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""));
  $("#copy-code").addEventListener("click", async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.code);
      $("#copy-code").textContent = "✓";
      setTimeout(() => $("#copy-code").textContent = "▢", 1200);
    } catch {
      $("#lobby-message").textContent = "コード：" + room.code + "（コピーできない場合は手動で控えてください）";
    }
  });
  document.querySelectorAll(".role-card").forEach(card => card.addEventListener("click", () => selectRole(card.dataset.role)));
  document.querySelectorAll(".location").forEach(button => button.addEventListener("click", () => {
    document.querySelectorAll(".location").forEach(item => item.classList.remove("active"));
    button.classList.add("active");
    currentLocation = button.dataset.location;
    $(".scene-caption strong").textContent = currentLocation;
    addLog(currentLocation + "へ移動しました。");
  }));
  document.querySelectorAll(".action-btn").forEach(button => button.addEventListener("click", () => performAction(button.dataset.action)));
  $("#leave-game").addEventListener("click", () => {
    if (!confirm("セッションを終了してタイトルへ戻りますか？")) return;
    room = null;
    selectedRole = "manager";
    document.querySelectorAll(".role-card").forEach(card => card.classList.toggle("selected", card.dataset.role === selectedRole));
    renderLobby();
    showScreen("#title-screen");
  });

  document.querySelector('.role-card[data-role="manager"]').classList.add("selected");
})();