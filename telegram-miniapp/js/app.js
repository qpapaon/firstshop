(function () {
  "use strict";

  const TICKER_TEXT =
    'Она: «...Кто-нибудь... Пожалуйста. Ответьте. Я вижу, что терминал поймал чей-то сигнал...»   ' +
    'Она: «Мне страшно. Я не знаю, где я. Тут темно и холодно. Помогите мне выбраться, прошу вас!»   ' +
    "— — —   ";

  const BREAKTHROUGH_TICKER =
    'Она: «Слышишь? Этот звук... Как будто кто-то скребется за дверью. Экран передо мной вспыхнул красным. Тут написано: CRITICAL ERROR. MANUAL OVERRIDE REQUIRED.»   ' +
    'Она: «Я... я ничего не понимаю в этих схемах! Тут куча проводов и какая-то панель с символами. Если я нажму не то, дверь заблокируется навсегда...»   ' +
    "— — —   ";

  const sceneConnect = document.getElementById("scene-connect");
  const sceneSympathy = document.getElementById("scene-sympathy");
  const sceneHacker = document.getElementById("scene-hacker");
  const sceneBreakthrough = document.getElementById("scene-breakthrough");
  const sceneMission = document.getElementById("scene-mission");
  const glitchOverlay = document.getElementById("glitch-overlay");

  const tickerInner = document.getElementById("ticker-inner");
  const breakthroughTickerInner = document.getElementById("breakthrough-ticker-inner");
  const connectChoices = document.getElementById("connect-choices");
  const breakthroughChoices = document.getElementById("breakthrough-choices");
  const audioHint = document.getElementById("audio-hint");
  const sympathyStream = document.getElementById("sympathy-stream");
  const sympathyInput = document.getElementById("sympathy-input");
  const sympathySend = document.getElementById("sympathy-send");
  const hackerLog = document.getElementById("hacker-log");
  const hackerInput = document.getElementById("hacker-input");
  const hackerUid = document.getElementById("hacker-uid");
  const btnBreakthroughSympathy = document.getElementById("btn-breakthrough-sympathy");
  const btnBreakthroughHacker = document.getElementById("btn-breakthrough-hacker");

  const waveCanvas = document.getElementById("wave-canvas");
  const sliderAmp = document.getElementById("slider-amp");
  const sliderFreq = document.getElementById("slider-freq");
  const missionMatchHint = document.getElementById("mission-match-hint");
  const missionHerStream = document.getElementById("mission-her-stream");
  const missionPathLabel = document.getElementById("mission-path-label");
  const missionBoost = document.getElementById("mission-boost");

  const root = document.documentElement;

  const SCENES = [sceneConnect, sceneSympathy, sceneHacker, sceneBreakthrough, sceneMission];

  if (tickerInner) {
    tickerInner.textContent = TICKER_TEXT.repeat(3);
  }
  if (breakthroughTickerInner) {
    breakthroughTickerInner.textContent = BREAKTHROUGH_TICKER.repeat(3);
  }

  let audioCtx = null;
  let humOsc = null;
  let humGain = null;
  let glitchInterval = null;

  let breakthroughCtaShown = false;
  let missionRaf = null;
  let missionPressureTimer = null;
  let missionPressureDone = false;
  let missionMatchStart = null;
  let missionSolved = false;
  let missionRefAmp = 0.35;
  let missionRefCycles = 3.2;

  const MATCH_HOLD_MS = 2500;
  const PRESSURE_MS = 25000;
  const MATCH_AMP_EPS = 0.038;
  const MATCH_CYCLES_EPS = 0.14;

  function startAmbientAudio() {
    if (audioCtx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = new AC();
    humGain = audioCtx.createGain();
    humGain.gain.value = 0.012;

    humOsc = audioCtx.createOscillator();
    humOsc.type = "sine";
    humOsc.frequency.value = 58;
    humOsc.connect(humGain);
    humGain.connect(audioCtx.destination);
    humOsc.start();

    const noiseBuf = audioCtx.createBuffer(1, audioCtx.sampleRate * 0.08, audioCtx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    glitchInterval = window.setInterval(function () {
      if (!audioCtx || audioCtx.state !== "running") return;
      if (Math.random() > 0.12) return;
      const src = audioCtx.createBufferSource();
      src.buffer = noiseBuf;
      const g = audioCtx.createGain();
      g.gain.value = 0.04 + Math.random() * 0.06;
      src.connect(g);
      g.connect(audioCtx.destination);
      src.start();
      src.stop(audioCtx.currentTime + 0.06);
    }, 280);
  }

  function playLockSound() {
    if (!audioCtx) startAmbientAudio();
    if (!audioCtx) return;
    const t0 = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(180, t0);
    osc.frequency.exponentialRampToValueAtTime(60, t0 + 0.15);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.08, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.35);
    osc.connect(g);
    g.connect(audioCtx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.4);

    const noiseBuf = audioCtx.createBuffer(1, audioCtx.sampleRate * 0.12, audioCtx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const n = audioCtx.createBufferSource();
    n.buffer = noiseBuf;
    const ng = audioCtx.createGain();
    ng.gain.setValueAtTime(0.06, t0 + 0.05);
    ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.2);
    n.connect(ng);
    ng.connect(audioCtx.destination);
    n.start(t0 + 0.05);
    n.stop(t0 + 0.22);
  }

  function hideAudioHint() {
    if (audioHint) {
      audioHint.classList.add("hidden");
    }
  }

  function tryResumeAudio() {
    if (!audioCtx) startAmbientAudio();
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume();
    }
    hideAudioHint();
  }

  document.addEventListener(
    "touchstart",
    function once() {
      tryResumeAudio();
      document.removeEventListener("touchstart", once);
    },
    { passive: true }
  );
  document.addEventListener(
    "click",
    function once() {
      tryResumeAudio();
      document.removeEventListener("click", once);
    },
    { passive: true }
  );

  if (window.Telegram && window.Telegram.WebApp) {
    const tg = window.Telegram.WebApp;
    tg.ready();
    tg.expand();
    document.documentElement.style.setProperty("--tg-theme-bg-color", tg.themeParams.bg_color || "#000000");
  }

  function applyViewportMetrics() {
    const vv = window.visualViewport;
    let appHeight = window.innerHeight;
    let keyboardInset = 0;

    if (vv) {
      appHeight = Math.round(vv.height);
      const inset = window.innerHeight - vv.height - vv.offsetTop;
      keyboardInset = Math.max(0, Math.round(inset));
    }

    root.style.setProperty("--app-height", appHeight + "px");
    root.style.setProperty("--keyboard-inset", keyboardInset + "px");
    document.body.classList.toggle("keyboard-open", keyboardInset > 24);
  }

  function focusIntoView(el) {
    if (!el) return;
    window.setTimeout(function () {
      el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
    }, 120);
  }

  applyViewportMetrics();
  window.addEventListener("resize", applyViewportMetrics);
  window.addEventListener("orientationchange", applyViewportMetrics);
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", applyViewportMetrics);
    window.visualViewport.addEventListener("scroll", applyViewportMetrics);
  }

  function showScene(el) {
    SCENES.forEach(function (s) {
      if (!s) return;
      const on = s === el;
      s.hidden = !on;
      s.classList.toggle("scene--active", on);
      s.setAttribute("aria-hidden", on ? "false" : "true");
    });
  }

  function showBreakthroughCTA() {
    if (breakthroughCtaShown) return;
    breakthroughCtaShown = true;
    if (btnBreakthroughSympathy) btnBreakthroughSympathy.hidden = false;
    if (btnBreakthroughHacker) btnBreakthroughHacker.hidden = false;
  }

  function scheduleBreakthroughCTA() {
    window.setTimeout(function () {
      showBreakthroughCTA();
    }, 3000);
  }

  function goToBreakthroughScene() {
    tryResumeAudio();
    if (breakthroughTickerInner) {
      breakthroughTickerInner.classList.remove("paused");
    }
    showScene(sceneBreakthrough);
  }

  function runGlitchThen(fn) {
    if (!glitchOverlay) {
      fn();
      return;
    }
    glitchOverlay.hidden = false;
    glitchOverlay.setAttribute("aria-hidden", "false");
    glitchOverlay.classList.add("glitch-overlay--play");
    window.setTimeout(function () {
      glitchOverlay.classList.remove("glitch-overlay--play");
      glitchOverlay.hidden = true;
      glitchOverlay.setAttribute("aria-hidden", "true");
      fn();
    }, 900);
  }

  function slidersToPhysics() {
    const a = Number(sliderAmp && sliderAmp.value) / 100;
    const f = Number(sliderFreq && sliderFreq.value) / 100;
    const ampNorm = 0.14 + a * 0.42;
    const cycles = 1.4 + f * 4.6;
    return { ampNorm: ampNorm, cycles: cycles };
  }

  function physicsToSliders(ampNorm, cycles) {
    const a = (ampNorm - 0.14) / 0.42;
    const f = (cycles - 1.4) / 4.6;
    return {
      amp: Math.max(0, Math.min(100, Math.round(a * 100))),
      freq: Math.max(0, Math.min(100, Math.round(f * 100))),
    };
  }

  function resizeWaveCanvas() {
    if (!waveCanvas) return;
    const wrap = waveCanvas.parentElement;
    const w = Math.min(wrap.clientWidth || 320, 520);
    const h = 160;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    waveCanvas.width = Math.floor(w * dpr);
    waveCanvas.height = Math.floor(h * dpr);
    waveCanvas.style.width = w + "px";
    waveCanvas.style.height = h + "px";
    const ctx = waveCanvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawWaves() {
    if (!waveCanvas) return;
    const ctx = waveCanvas.getContext("2d");
    const w = waveCanvas.clientWidth;
    const h = waveCanvas.clientHeight;
    const mid = h * 0.5;
    ctx.fillStyle = "#05080c";
    ctx.fillRect(0, 0, w, h);

    const ref = { ampNorm: missionRefAmp, cycles: missionRefCycles };
    const play = slidersToPhysics();

    function sampleY(ampNorm, cycles, x) {
      return mid + ampNorm * h * 0.38 * Math.sin((2 * Math.PI * cycles * x) / w);
    }

    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(90, 120, 160, 0.55)";
    ctx.beginPath();
    for (let x = 0; x <= w; x += 2) {
      const y = sampleY(ref.ampNorm, ref.cycles, x);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.strokeStyle = "rgba(120, 200, 160, 0.85)";
    ctx.beginPath();
    for (let x = 0; x <= w; x += 2) {
      const y = sampleY(play.ampNorm, play.cycles, x);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.fillStyle = "#4a5560";
    ctx.font = "11px system-ui,sans-serif";
    ctx.fillText("эталон", 8, 16);
    ctx.fillStyle = "#6acc90";
    ctx.fillText("ваш сигнал", 8, 30);
  }

  function checkMatch() {
    const play = slidersToPhysics();
    const da = Math.abs(play.ampNorm - missionRefAmp);
    const df = Math.abs(play.cycles - missionRefCycles);
    return da < MATCH_AMP_EPS && df < MATCH_CYCLES_EPS;
  }

  function appendHerMission(text) {
    const p = document.createElement("p");
    p.className = "her-msg";
    p.textContent = text;
    missionHerStream.appendChild(p);
    missionHerStream.scrollTop = missionHerStream.scrollHeight;
  }

  function stopMissionLoop() {
    if (missionRaf) {
      cancelAnimationFrame(missionRaf);
      missionRaf = null;
    }
    if (missionPressureTimer) {
      clearTimeout(missionPressureTimer);
      missionPressureTimer = null;
    }
  }

  function onMissionSuccess() {
    if (missionSolved) return;
    missionSolved = true;
    stopMissionLoop();
    if (missionMatchHint) {
      missionMatchHint.textContent = "ЗАЩЁЛКА СИНХРОНИЗИРОВАНА";
      missionMatchHint.classList.add("mission__match--ok");
    }
    if (sliderAmp) sliderAmp.disabled = true;
    if (sliderFreq) sliderFreq.disabled = true;
    if (missionBoost) missionBoost.disabled = true;
    tryResumeAudio();
    playLockSound();
    window.setTimeout(function () {
      appendHerMission(
        "Она (шёпот): «Получилось… Дверь поддалась. Я выхожу в коридор. Тут ещё темнее…»"
      );
    }, 400);
  }

  function missionTick() {
    if (missionSolved || !sceneMission || !sceneMission.classList.contains("scene--active")) return;
    drawWaves();
    const ok = checkMatch();
    const now = performance.now();
    if (ok) {
      if (missionMatchStart === null) missionMatchStart = now;
      if (missionMatchHint) {
        missionMatchHint.textContent = "Удерживайте совпадение…";
        missionMatchHint.classList.add("mission__match--ok");
      }
      if (now - missionMatchStart >= MATCH_HOLD_MS) {
        onMissionSuccess();
        return;
      }
    } else {
      missionMatchStart = null;
      if (missionMatchHint && !missionSolved) {
        missionMatchHint.textContent = "Подгоните амплитуду и частоту";
        missionMatchHint.classList.remove("mission__match--ok");
      }
    }
    missionRaf = requestAnimationFrame(missionTick);
  }

  function initMission(pathKey) {
    missionSolved = false;
    missionPressureDone = false;
    missionMatchStart = null;
    if (missionHerStream) missionHerStream.innerHTML = "";
    if (missionMatchHint) {
      missionMatchHint.textContent = "Подгоните амплитуду и частоту";
      missionMatchHint.classList.remove("mission__match--ok");
    }
    if (sliderAmp) sliderAmp.disabled = false;
    if (sliderFreq) sliderFreq.disabled = false;
    if (missionBoost) missionBoost.disabled = false;

    missionRefAmp = 0.16 + Math.random() * 0.38;
    missionRefCycles = 1.6 + Math.random() * 3.8;

    let wrongAmp = missionRefAmp + (Math.random() > 0.5 ? 1 : -1) * (0.16 + Math.random() * 0.22);
    let wrongCyc = missionRefCycles + (Math.random() > 0.5 ? 1 : -1) * (0.65 + Math.random() * 1.35);
    wrongAmp = Math.max(0.16, Math.min(0.55, wrongAmp));
    wrongCyc = Math.max(1.4, Math.min(6, wrongCyc));
    if (
      Math.abs(wrongAmp - missionRefAmp) < MATCH_AMP_EPS * 2 &&
      Math.abs(wrongCyc - missionRefCycles) < MATCH_CYCLES_EPS * 2
    ) {
      wrongAmp = Math.max(0.16, Math.min(0.55, missionRefAmp + 0.12));
      wrongCyc = Math.max(1.4, Math.min(6, missionRefCycles + 0.35));
    }
    const wrong1 = physicsToSliders(wrongAmp, wrongCyc);
    if (sliderAmp) sliderAmp.value = String(wrong1.amp);
    if (sliderFreq) sliderFreq.value = String(wrong1.freq);

    if (missionPathLabel) {
      missionPathLabel.textContent =
        pathKey === "control" ? "ветка: контроль / взлом" : "ветка: доверие / вместе";
    }

    resizeWaveCanvas();
    stopMissionLoop();
    missionPressureTimer = window.setTimeout(function () {
      if (missionSolved || missionPressureDone) return;
      missionPressureDone = true;
      appendHerMission(
        "Она: «Пожалуйста, быстрее! Я слышу шаги в конце коридора…»"
      );
    }, PRESSURE_MS);

    missionRaf = requestAnimationFrame(missionTick);
  }

  function applyBoostHalf() {
    const cur = slidersToPhysics();
    const amp2 = cur.ampNorm + (missionRefAmp - cur.ampNorm) * 0.5;
    const cyc2 = cur.cycles + (missionRefCycles - cur.cycles) * 0.5;
    const s = physicsToSliders(amp2, cyc2);
    if (sliderAmp) sliderAmp.value = String(s.amp);
    if (sliderFreq) sliderFreq.value = String(s.freq);
  }

  function appendSympathy(html) {
    const wrap = document.createElement("div");
    wrap.className = "msg msg--her";
    wrap.innerHTML = html;
    sympathyStream.appendChild(wrap);
    sympathyStream.scrollTop = sympathyStream.scrollHeight;
  }

  function appendYou(text) {
    const wrap = document.createElement("div");
    wrap.className = "msg msg--you";
    wrap.textContent = "Вы: «" + text + "»";
    sympathyStream.appendChild(wrap);
    sympathyStream.scrollTop = sympathyStream.scrollHeight;
  }

  function logHacker(line) {
    hackerLog.textContent += line + "\n";
    hackerLog.scrollTop = hackerLog.scrollHeight;
  }

  function initSympathy(firstLine) {
    appendSympathy(
      "<strong>Она</strong> (шёпот, с задержкой): Спасибо… Я не верила, что кто-то ответит. Я… я не помню имени. Вокруг только металл и тишина. Ты правда слышишь меня?"
    );
    appendYou(firstLine);
    window.setTimeout(function () {
      appendSympathy(
        "Если можешь — не отключайся. Я попробую описать, что вижу: длинный коридор, мигает один экран…"
      );
    }, 2200);
    scheduleBreakthroughCTA();
  }

  function initHacker() {
    const uid = "UNK-" + Math.random().toString(36).slice(2, 10).toUpperCase();
    hackerUid.textContent = "SESSION: " + uid;
    logHacker("[SYS] Handshake ACK. TLS tunnel: simulated.");
    logHacker("[SYS] Remote node: CLASSIFIED. Awaiting identifier string.");
    logHacker("");
    logHacker("REMOTE> ...сигнал слабый. Кто там? Я отвечу только если вы не сломаете канал.");
    window.setTimeout(function () {
      logHacker("");
      logHacker("[HINT] type ID <string> or HELP");
    }, 800);
    scheduleBreakthroughCTA();
  }

  connectChoices.addEventListener("click", function (e) {
    const btn = e.target.closest("[data-path]");
    if (!btn) return;
    tryResumeAudio();
    const path = btn.getAttribute("data-path");
    const warmText = document.querySelector("#connect-choices .choice--warm .choice__text");
    const coldText = document.querySelector("#connect-choices .choice--cold .choice__text");
    const firstLine =
      path === "sympathy"
        ? (warmText && warmText.textContent.replace(/[«»]/g, "").trim()) || "Я слышу тебя."
        : (coldText && coldText.textContent.replace(/[«»]/g, "").trim()) || "Соединение установлено.";

    if (tickerInner) tickerInner.classList.add("paused");
    connectChoices.querySelectorAll("button").forEach(function (b) {
      b.disabled = true;
    });

    window.setTimeout(function () {
      if (path === "sympathy") {
        showScene(sceneSympathy);
        initSympathy(firstLine);
        sympathyInput.focus();
        focusIntoView(sympathyInput);
      } else {
        showScene(sceneHacker);
        initHacker();
        hackerInput.focus();
        focusIntoView(hackerInput);
      }
    }, 180);
  });

  if (btnBreakthroughSympathy) {
    btnBreakthroughSympathy.addEventListener("click", function () {
      goToBreakthroughScene();
    });
  }
  if (btnBreakthroughHacker) {
    btnBreakthroughHacker.addEventListener("click", function () {
      goToBreakthroughScene();
    });
  }

  if (breakthroughChoices) {
    breakthroughChoices.addEventListener("click", function (e) {
      const btn = e.target.closest("[data-bt-path]");
      if (!btn || btn.disabled) return;
      tryResumeAudio();
      const pathKey = btn.getAttribute("data-bt-path");
      breakthroughChoices.querySelectorAll("button").forEach(function (b) {
        b.disabled = true;
      });
      if (breakthroughTickerInner) breakthroughTickerInner.classList.add("paused");
      runGlitchThen(function () {
        showScene(sceneMission);
        initMission(pathKey);
      });
    });
  }

  if (sliderAmp) {
    sliderAmp.addEventListener("input", function () {
      resizeWaveCanvas();
    });
  }
  if (sliderFreq) {
    sliderFreq.addEventListener("input", function () {
      resizeWaveCanvas();
    });
  }

  window.addEventListener("resize", function () {
    if (sceneMission && sceneMission.classList.contains("scene--active")) {
      resizeWaveCanvas();
    }
  });

  if (missionBoost) {
    missionBoost.addEventListener("click", function () {
      if (missionSolved) return;
      const tg = window.Telegram && window.Telegram.WebApp;
      const finishBoost = function () {
        applyBoostHalf();
        resizeWaveCanvas();
      };
      if (tg && typeof tg.showAlert === "function") {
        tg.showAlert(
          "Демо: усиление без списания Stars. В продакшене подключите openInvoice / Stars в боте.",
          finishBoost
        );
      } else if (window.confirm("Демо: усилить сигнал без оплаты?")) {
        finishBoost();
      }
    });
  }

  sympathySend.addEventListener("click", function () {
    const t = (sympathyInput.value || "").trim();
    if (!t) return;
    appendYou(t);
    sympathyInput.value = "";
    showBreakthroughCTA();
    window.setTimeout(function () {
      appendSympathy("Она: Поняла. Держись рядом — я попробую открыть следующий слой…");
    }, 600);
  });

  sympathyInput.addEventListener("keydown", function (e) {
    if (e.key === "Enter") sympathySend.click();
  });

  sympathyInput.addEventListener("focus", function () {
    applyViewportMetrics();
    focusIntoView(sympathyInput);
  });

  hackerInput.addEventListener("keydown", function (e) {
    if (e.key !== "Enter") return;
    const raw = (hackerInput.value || "").trim();
    hackerInput.value = "";
    if (!raw) return;
    logHacker("YOU> " + raw);
    showBreakthroughCTA();
    const low = raw.toLowerCase();
    if (low === "help") {
      logHacker("[SYS] Commands: ID <name>, STATUS, PING");
      return;
    }
    if (low.startsWith("id ")) {
      const id = raw.slice(3).trim() || "NULL";
      logHacker("[SYS] Identifier recorded: " + id);
      logHacker("REMOTE> Идентификатор принят. Режим наблюдения активирован.");
      return;
    }
    if (low === "status") {
      logHacker("[SYS] link=UP latency=~340ms integrity=72%");
      return;
    }
    if (low === "ping") {
      logHacker("[SYS] pong");
      return;
    }
    logHacker("REMOTE> Принято. Продолжай.");
  });

  hackerInput.addEventListener("focus", function () {
    applyViewportMetrics();
    focusIntoView(hackerInput);
  });
})();
