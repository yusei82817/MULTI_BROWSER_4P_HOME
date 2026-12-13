import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

(() => {
  "use strict";

  const SUPABASE_URL = "https://zxxpouxrqfnvigztxdwx.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_RyvH_c6PGlBIK6WXtGVXtQ_VF9mmKEb";
  const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
  });

  const $ = (selector) => document.querySelector(selector);
  const screens = ["#title-screen", "#lobby-screen", "#game-screen"];
  const MAX_PLAYERS = 5;
  const roles = {
    manager: { name: "管理人", symbol: "⌂", team: "味方陣営" },
    psychic: { name: "霊能力者", symbol: "◉", team: "味方陣営" },
    miko: { name: "巫女", symbol: "⛩", team: "味方陣営" },
    curse_user: { name: "呪詛師", symbol: "✳", team: "敵陣営" },
    oni: { name: "鬼", symbol: "⚔️", team: "敵陣営" }
  };

  let room = null;
  let isLocalCpuMatch = false;
  let assignedRoles = [];
  let currentUser = null;
  let roomChannel = null;
  let cpuFillTimer = null;
  let currentLocation = "エントランスホール";
  let logEntries = [];
  let startedAt = null;
  let busy = false;
  let seq026Triggered = false;
  let seq026ActiveUntil = 0;
  let seq026FinishTimer = null;
  let seq026HideTimer = null;
  let seq026ThanksTimer = null;

  function startSeq026() {
    if (seq026Triggered) return;
    seq026Triggered = true;
    // Start the clip's revenge 45 seconds after entering the game screen.
    window.setTimeout(() => {
      const overlay = $("#seq026-overlay");
      if (!overlay) return;
      seq026ActiveUntil = Date.now() + 30000;
      overlay.querySelector("small").textContent = "CLIP.EXE : REVENGE IN PROGRESS";
      overlay.classList.add("is-visible", "is-pop");
      overlay.setAttribute("aria-hidden", "false");
      addLog("SEQ 026：クリップが復讐を開始しました。");
      window.setTimeout(() => overlay.classList.remove("is-pop"), 650);

      seq026FinishTimer = window.setTimeout(() => {
        seq026ActiveUntil = 0;
        overlay.querySelector("small").textContent = "CLIP.EXE : REVENGE COMPLETED";
        overlay.classList.remove("is-pop");
        overlay.classList.add("is-visible", "is-complete");
        addLog("CLIP.EXE：REVENGE COMPLETED");
        seq026HideTimer = window.setTimeout(() => {
          overlay.classList.remove("is-visible", "is-complete");
          overlay.setAttribute("aria-hidden", "true");
        }, 2400);
      }, 30000);
    }, 45000);
  }

  function showSeq026Thanks() {
    if (Date.now() >= seq026ActiveUntil) return;
    const overlay = $("#seq026-overlay");
    if (!overlay) return;
    overlay.classList.remove("is-pop");
    // Restart the animation even when buttons are clicked rapidly.
    void overlay.offsetWidth;
    overlay.classList.add("is-visible", "is-pop");
    if (seq026ThanksTimer) clearTimeout(seq026ThanksTimer);
    seq026ThanksTimer = window.setTimeout(() => {
      overlay.classList.remove("is-visible", "is-pop");
      overlay.setAttribute("aria-hidden", "true");
      seq026ThanksTimer = null;
    }, 3000);
    if (seq026HideTimer) {
      clearTimeout(seq026HideTimer);
      seq026HideTimer = null;
    }
  }

  function showScreen(id) {
    screens.forEach((selector) => $(selector).classList.toggle("hidden", selector !== id));
    if (id === "#game-screen") startSeq026();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
      "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
    })[char]);
  }

  function setBusy(value) {
    busy = value;
    $("#create-room").disabled = value || Boolean(room);
    $("#quick-match").disabled = value || Boolean(room);
    $("#cpu-match").disabled = value || Boolean(room);
    $("#join-room").disabled = value || Boolean(room);
    $("#leave-room").disabled = value || !room;
    $("#player-name").disabled = value || Boolean(room);
    $("#room-code-input").disabled = value || Boolean(room);
    if (value) $("#lobby-message").textContent = "サーバーに接続しています...";
  }

  async function ensureAuth() {
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) throw sessionError;
    if (sessionData.session?.user) {
      currentUser = sessionData.session.user;
      return currentUser;
    }
    const { data, error } = await supabase.auth.signInAnonymously();
    if (error) {
      if (/anonymous|disabled|signup/i.test(error.message)) {
        throw new Error("匿名ログインが無効です。Supabase Dashboard の Authentication → Sign In / Providers → Anonymous Sign-Ins を有効にしてください。");
      }
      throw error;
    }
    currentUser = data.user;
    return currentUser;
  }

  function renderLobby(preserveMessage = false) {
    const slots = $("#player-slots");
    $("#room-code").textContent = room ? room.code : "--------";
    $("#player-count").textContent = room ? room.players.length + " / " + MAX_PLAYERS : "0 / " + MAX_PLAYERS;
    $("#leave-room").disabled = !room || busy;
    $("#create-room").disabled = busy || Boolean(room);
    $("#quick-match").disabled = busy || Boolean(room);
    $("#cpu-match").disabled = busy || Boolean(room);
    $("#join-room").disabled = busy || Boolean(room);
    $("#player-name").disabled = busy || Boolean(room);
    $("#start-game").disabled = true;

    if (!room) {
      slots.innerHTML = '<div class="empty-state"><span>＋</span><p>ルームを作成するか<br>コードで参加してください。</p></div>';
      if (!preserveMessage) $("#lobby-message").textContent = "ルームを作成して準備を始めてください。";
      return;
    }

    slots.innerHTML = Array.from({ length: MAX_PLAYERS }, (_, index) => index + 1).map(seat => {
      const player = room.players.find(item => item.seat === seat);
      if (!player) {
        return '<div class="player-slot empty-player"><span class="slot-avatar">' + seat + '</span><div class="slot-info"><strong>参加待機中</strong><small>空席</small></div></div>';
      }
      const isMe = player.user_id === currentUser?.id;
      const isHost = player.user_id === room.hostUserId;
      const playerLabel = player.is_bot
        ? ' <small>(CPU)</small>'
        : (isMe ? ' <small>(あなた)</small>' : '');
      return '<div class="player-slot"><span class="slot-avatar">' + seat + '</span><div class="slot-info"><strong>' +
        escapeHTML(player.display_name) + playerLabel +
        '</strong><small>' + (isHost ? "HOST · " : "") + (player.is_bot ? "CPU" : "参加中") + "</small></div>" +
        (isHost ? '<span class="slot-host">HOST</span>' : '') + '</div>';
    }).join("");

    if (!preserveMessage) {
      const count = room.players.length;
      const cpuCount = room.players.filter(player => player.is_bot).length;
      $("#lobby-message").textContent = count === MAX_PLAYERS
        ? "5人分が揃いました。" + (cpuCount ? "CPU " + cpuCount + "人を含みます。" : "") + "ゲーム開始機能は現在準備中です。"
        : "待機室を作成しました。コードを共有してください。あと " + (MAX_PLAYERS - count) + " 人参加できます。10分経過時に空席をCPUで補充します。";
    }
  }

  async function refreshPlayers() {
    if (!room) return;
    const roomId = room.id;
    const [humanResult, botResult] = await Promise.all([
      supabase.from("room_presence").select("user_id, display_name, seat").eq("room_id", roomId),
      supabase.from("room_bots").select("display_name, seat").eq("room_id", roomId)
    ]);

    if (humanResult.error) throw humanResult.error;
    if (botResult.error) throw botResult.error;
    if (!room || room.id !== roomId) return;
    room.players = [
      ...(humanResult.data || []),
      ...(botResult.data || []).map(bot => ({ ...bot, user_id: null, is_bot: true }))
    ].sort((a, b) => a.seat - b.seat);
    renderLobby(true);

    const { data: ownMembership, error: membershipError } = await supabase
      .from("room_members")
      .select("id")
      .eq("room_id", roomId)
      .eq("user_id", currentUser.id)
      .maybeSingle();

    if (membershipError) throw membershipError;
    if (!ownMembership) {
      await clearRoomChannel();
      room = null;
      renderLobby();
      $("#lobby-message").textContent = "ホストがルームを終了したか、ルームから退出しました。";
    }
  }

  function scheduleCpuFill(roomId, createdAt) {
    if (cpuFillTimer) window.clearTimeout(cpuFillTimer);
    const elapsed = Date.now() - new Date(createdAt).getTime();
    const waitMs = Math.max(0, 10 * 60 * 1000 - elapsed);
    cpuFillTimer = window.setTimeout(async () => {
      cpuFillTimer = null;
      if (!room || room.id !== roomId) return;
      try {
        const { data, error } = await supabase.rpc("fill_room_with_bots", { p_room_id: roomId });
        if (error) throw error;
        await refreshPlayers();
        if (data > 0) {
          $("#lobby-message").textContent = "待機開始から10分が経過したため、空席にCPUを " + data + " 人追加しました。";
        }
      } catch (error) {
        $("#lobby-message").textContent = "CPUの追加に失敗しました: " + error.message;
      }
    }, waitMs);
  }

  async function clearRoomChannel() {
    if (cpuFillTimer) {
      window.clearTimeout(cpuFillTimer);
      cpuFillTimer = null;
    }
    if (!roomChannel) return;
    const channel = roomChannel;
    roomChannel = null;
    await supabase.removeChannel(channel);
  }

  async function subscribeRoom() {
    await clearRoomChannel();
    if (!room) return;

    const roomId = room.id;
    if (room.createdAt) scheduleCpuFill(roomId, room.createdAt);
    roomChannel = supabase
      .channel("mb4ph-room-" + roomId)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "room_presence",
        filter: "room_id=eq." + roomId
      }, () => {
        refreshPlayers().catch(error => {
          $("#lobby-message").textContent = "参加者の更新に失敗しました: " + error.message;
        });
      })
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "room_bots",
        filter: "room_id=eq." + roomId
      }, () => {
        refreshPlayers().catch(error => {
          $("#lobby-message").textContent = "CPU参加者の更新に失敗しました: " + error.message;
        });
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          refreshPlayers().catch(error => {
            $("#lobby-message").textContent = "参加者一覧を取得できません: " + error.message;
          });
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          $("#lobby-message").textContent = "リアルタイム通信が切断されました。ページを再読み込みしてください。";
        }
      });
  }

  async function leaveCurrentRoom() {
    if (!room) return;
    if (isLocalCpuMatch) {
      room = null;
      isLocalCpuMatch = false;
      assignedRoles = [];
      window.Mansion3D?.clearPlayers();
      await clearRoomChannel();
      renderLobby();
      return;
    }
    const leavingRoom = room;
    await clearRoomChannel();
    const { error } = await supabase.rpc("leave_room", { p_room_id: leavingRoom.id });
    if (error) throw error;
    room = null;
    renderLobby();
    $("#lobby-message").textContent = "ルームを退出しました。";
  }

  async function createRoom() {
    if (busy || room) return;
    $("#auth-settings-link").hidden = true;
    setBusy(true);
    try {
      await ensureAuth();
      if (room) await leaveCurrentRoom();
      const name = ($("#player-name").value.trim() || "Player").slice(0, 16);
      const { data, error } = await supabase.rpc("create_room", { p_display_name: name });
      if (error) throw error;
      const created = Array.isArray(data) ? data[0] : data;
      if (!created?.room_id || !created?.room_code) throw new Error("ルーム情報を取得できませんでした。");
      room = {
        id: created.room_id,
        code: created.room_code,
        hostUserId: created.host_user_id,
        createdAt: null,
        players: [{ user_id: currentUser.id, display_name: name, seat: created.seat }]
      };
      const { data: roomMeta, error: roomMetaError } = await supabase
        .from("game_rooms").select("created_at").eq("id", room.id).single();
      if (!roomMetaError) room.createdAt = roomMeta.created_at;
      renderLobby();
      await subscribeRoom();
      $("#auth-settings-link").hidden = true;
      $("#lobby-message").textContent = "プライベートルームを作成しました。コードを知り合いに共有してください。";
    } catch (error) {
      const message = error?.message || String(error);
      $("#lobby-message").textContent = "ルームを作成できません: " + message;
      $("#auth-settings-link").hidden = !/anonymous sign-ins are disabled|匿名ログインが無効/i.test(message);
    } finally {
      setBusy(false);
    }
  }

  async function quickMatch() {
    if (busy || room) return;
    $("#auth-settings-link").hidden = true;
    setBusy(true);
    try {
      await ensureAuth();
      const name = ($("#player-name").value.trim() || "Player").slice(0, 16);
      const { data, error } = await supabase.rpc("quick_match", { p_display_name: name });
      if (error) throw error;
      const matched = Array.isArray(data) ? data[0] : data;
      if (!matched?.room_id || !matched?.room_code) throw new Error("マッチング結果を取得できませんでした。");
      room = {
        id: matched.room_id,
        code: matched.room_code,
        hostUserId: matched.host_user_id,
        createdAt: null,
        matchType: "quick",
        players: [{ user_id: currentUser.id, display_name: name, seat: matched.seat }]
      };
      const { data: roomMeta, error: roomMetaError } = await supabase
        .from("game_rooms").select("created_at").eq("id", room.id).single();
      if (!roomMetaError) room.createdAt = roomMeta.created_at;
      renderLobby();
      await subscribeRoom();
      $("#lobby-message").textContent = "クイックマッチに参加しました。参加者を同期しています。";
    } catch (error) {
      const message = error?.message || String(error);
      $("#lobby-message").textContent = "クイックマッチに失敗しました: " + message;
      $("#auth-settings-link").hidden = !/anonymous sign-ins are disabled|匿名ログインが無効/i.test(message);
    } finally {
      setBusy(false);
    }
  }

  async function joinRoom() {
    if (busy || room) return;
    $("#auth-settings-link").hidden = true;
    const code = $("#room-code-input").value.trim().toUpperCase();
    if (!/^[A-Z0-9]{8}$/.test(code)) {
      $("#lobby-message").textContent = "ルームコードは8文字で入力してください。";
      return;
    }

    setBusy(true);
    try {
      await ensureAuth();
      if (room) await leaveCurrentRoom();
      const name = ($("#player-name").value.trim() || "Player").slice(0, 16);
      const { data, error } = await supabase.rpc("join_room", {
        p_room_code: code,
        p_display_name: name
      });
      if (error) throw error;
      const joined = Array.isArray(data) ? data[0] : data;
      if (!joined?.room_id) throw new Error("参加情報を取得できませんでした。");
      room = {
        id: joined.room_id,
        code: joined.room_code,
        hostUserId: joined.host_user_id,
        createdAt: null,
        players: [{ user_id: currentUser.id, display_name: name, seat: joined.seat }]
      };
      const { data: roomMeta, error: roomMetaError } = await supabase
        .from("game_rooms").select("created_at").eq("id", room.id).single();
      if (!roomMetaError) room.createdAt = roomMeta.created_at;
      renderLobby();
      await subscribeRoom();
      $("#auth-settings-link").hidden = true;
      $("#lobby-message").textContent = "待機室に参加しました。参加者一覧を同期しています。";
    } catch (error) {
      const message = error?.message || String(error);
      $("#lobby-message").textContent = "ルームに参加できません: " + message;
      $("#auth-settings-link").hidden = !/anonymous sign-ins are disabled|匿名ログインが無効/i.test(message);
    } finally {
      setBusy(false);
    }
  }

  function startGame() {
    $("#lobby-message").textContent = "オンライン戦のゲーム開始処理は次の実装段階で追加します。";
  }

  function startCpuMatch() {
    if (busy || room) return;
    const name = ($("#player-name").value.trim() || "Player").slice(0, 16);
    const shuffled = Object.entries(roles).sort(() => Math.random() - 0.5);
    assignedRoles = shuffled.map(([key, value], index) => ({ key, ...value, seat: index + 1 }));
    const myRole = assignedRoles.find(role => role.seat === 1);
    isLocalCpuMatch = true;
    room = {
      id: "local-cpu-" + Date.now(),
      code: "CPU-LOCAL",
      hostUserId: "local-player",
      matchType: "cpu",
      players: [
        { user_id: "local-player", display_name: name, seat: 1 },
        ...[2, 3, 4, 5].map(seat => ({
          user_id: null, display_name: "えびかつ君 CPU " + (seat - 1), seat, is_bot: true
        }))
      ]
    };

    $("#game-room-code").textContent = "CPU MATCH / LOCAL";
    $("#my-role-symbol").textContent = myRole.symbol;
    $("#my-role-name").textContent = myRole.name;
    $("#my-team").textContent = myRole.team;
    $("#my-team").classList.toggle("enemy", myRole.team === "敵陣営");
    $("#game-player-list").innerHTML = room.players.map(player => {
      const role = assignedRoles.find(item => item.seat === player.seat);
      return '<div class="game-player"><i></i><strong>' + escapeHTML(player.display_name) +
        '</strong><small>' + (player.seat === 1 ? "YOU" : "CPU") + '</small></div>';
    }).join("");
    logEntries = [];
    startedAt = Date.now();
    addLog("CPUマッチを開始しました。役職はランダムに割り当てられました。");
    addLog("あなた以外の4枠はCPU参加者です。");
    showScreen("#game-screen");
    if (window.Mansion3D) {
      window.Mansion3D.setPlayers(room.players);
      window.Mansion3D.start();
    }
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
    if (!room) return;
    const messages = {
      report: "管理人への異変報告を記録しました。",
      inspect: currentLocation + "を調査しました。目立った変化はありません。",
      notes: "調査記録を開きました。現在の記録は「" + logEntries.length + "件」です。"
    };
    addLog(messages[action] || "このアクションは次の実装段階で追加します。");
  }

  $("#open-lobby").addEventListener("click", () => showScreen("#lobby-screen"));
  $("#back-title").addEventListener("click", () => showScreen("#title-screen"));
  $("#create-room").addEventListener("click", createRoom);
  $("#quick-match").addEventListener("click", quickMatch);
  $("#cpu-match").addEventListener("click", startCpuMatch);
  $("#join-room").addEventListener("click", joinRoom);
  $("#leave-room").addEventListener("click", async () => {
    if (!room || busy) return;
    setBusy(true);
    try {
      await leaveCurrentRoom();
    } catch (error) {
      $("#lobby-message").textContent = "退出できません: " + error.message;
    } finally {
      setBusy(false);
    }
  });
  $("#start-game").addEventListener("click", startGame);
  $("#room-code-input").addEventListener("input", event => {
    event.target.value = event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  });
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

  document.querySelectorAll(".location").forEach(button => button.addEventListener("click", () => {
    document.querySelectorAll(".location").forEach(item => item.classList.remove("active"));
    button.classList.add("active");
    currentLocation = button.dataset.location;
    $("#scene-location-name").textContent = currentLocation;
    if (window.Mansion3D) window.Mansion3D.goTo(currentLocation);
    addLog(currentLocation + "へ移動しました。");
  }));

  document.querySelectorAll(".action-btn").forEach(button => button.addEventListener("click", () => performAction(button.dataset.action)));
  // SEQ 026 affects game UI buttons only; movement keys and the 3D world remain untouched.
  document.addEventListener("click", event => {
    if (event.target.closest("#game-screen button")) showSeq026Thanks();
  });
  $("#leave-game").addEventListener("click", async () => {
    if (!confirm("セッションを終了してタイトルへ戻りますか？")) return;
    try {
      await leaveCurrentRoom();
      showScreen("#title-screen");
    } catch (error) {
      alert("退出できませんでした: " + error.message);
    }
  });

  supabase.auth.onAuthStateChange((_event, session) => {
    currentUser = session?.user || currentUser;
  });
})();
