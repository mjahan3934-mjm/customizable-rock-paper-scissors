'use strict';

(function () {
  const $ = function (id) { return document.getElementById(id); };

  const EMOJI_MAP = {
    rock: '🪨', paper: '📄', scissors: '✂️', fire: '🔥', water: '💧',
    thunder: '⚡', lightning: '⚡', dragon: '🐉', shadow: '🌑', phoenix: '🦅',
    osiris: '👑', borg: '🤖', ice: '🧊', storm: '🌪️', wolf: '🐺',
    titan: '🗿', crystal: '💎', void: '🕳️', atlas: '🏔️', nova: '✨',
    blade: '🗡️', comet: '☄️', meteor: '☄️', hydra: '🐍', vortex: '🌀',
    ember: '🔥', gaia: '🌍', kronos: '⏳', prism: '🔺', falcon: '🦅',
    sphinx: '🦁', aurora: '🌌', tornado: '🌪️', obsidian: '⬛'
  };
  const FALLBACK_EMOJIS = ['🎯', '🛡️', '⚔️', '🔮', '🌟', '🎲', '🐲', '🚀', '🌙', '🌋'];

  let currentMoves = [];
  let currentRound = null;
  let lastResult = null;
  let settingsDraft = [];
  let draggedIndex = null;


  async function api(path, options) {
    const config = Object.assign({ headers: { 'Content-Type': 'application/json' } }, options || {});
    const response = await fetch(path, config);
    let data;
    try {
      data = await response.json();
    } catch (e) {
      throw new Error('Server returned an unreadable response.');
    }
    if (!response.ok) throw new Error(data.error || 'Request failed (' + response.status + ').');
    return data;
  }

  function emojiFor(name, index) {
    const mapped = EMOJI_MAP[String(name || '').toLowerCase()];
    if (mapped) return mapped;
    return FALLBACK_EMOJIS[index % FALLBACK_EMOJIS.length];
  }

  function showToast(message, variant) {
    const toastEl = $('appToast');
    const toast = bootstrap.Toast.getOrCreateInstance(toastEl);
    $('appToastBody').textContent = message;
    toastEl.className = 'toast align-items-center border-0 bg-' + (variant || 'info');
    toast.show();
  }

  function toHex(buffer) {
    return Array.from(new Uint8Array(buffer))
      .map(function (b) { return b.toString(16).padStart(2, '0'); })
      .join('');
  }

  function equalStrings(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
  }


  async function loadGame() {
    $('selectionSection').classList.remove('d-none');
    $('resultSection').classList.add('d-none');
    $('verifySection').classList.add('d-none');
    $('hmacValue').value = 'Loading...';

    try {
      const data = await api('/api/game');
      currentRound = data;
      currentMoves = data.moves;
      $('hmacValue').value = data.hmac;
      $('moveCountBadge').textContent = data.moveCount + ' moves in play · ' +
        GameRules.halfOf(data.moveCount) + ' beaten / ' + GameRules.halfOf(data.moveCount) + ' beat you per move';
      renderMoves();
      renderRulesModal();
      renderQuickQuestions();
    } catch (err) {
      $('hmacValue').value = 'Error';
      showToast(err.message, 'danger');
    }
  }

  function renderMoves() {
    const grid = $('movesGrid');
    grid.innerHTML = '';
    currentMoves.forEach(function (name, index) {
      const col = document.createElement('div');
      col.className = 'col';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'move-card';
      btn.style.animationDelay = (index * 35) + 'ms';
      btn.dataset.index = String(index);

      const order = document.createElement('span');
      order.className = 'move-order font-monospace';
      order.textContent = '#' + (index + 1);

      const emoji = document.createElement('span');
      emoji.className = 'move-emoji';
      emoji.textContent = emojiFor(name, index);

      const label = document.createElement('span');
      label.className = 'move-name';
      label.textContent = name;

      btn.append(order, emoji, label);
      btn.addEventListener('click', function () { playMove(index, btn); });
      col.appendChild(btn);
      grid.appendChild(col);
    });
  }

  function setMoveButtonsDisabled(disabled, selectedBtn) {
    document.querySelectorAll('.move-card').forEach(function (btn) {
      btn.disabled = disabled;
      btn.classList.toggle('selected', btn === selectedBtn);
    });
  }

  async function playMove(index, btn) {
    if (!currentRound) return;
    const playerMove = currentMoves[index];
    setMoveButtonsDisabled(true, btn);
    btn.innerHTML += '<div class="mt-2 spinner-border spinner-border-sm text-info" role="status"></div>';

    try {
      const data = await api('/api/play', {
        method: 'POST',
        body: JSON.stringify({ roundId: currentRound.roundId, playerMove: playerMove })
      });
      lastResult = data;
      renderResult(data);
      renderVerification(data);
      verifyCommitmentLocally(data);
    } catch (err) {
      showToast(err.message, 'danger');
      await loadGame();
    }
  }

  function renderResult(data) {
    $('selectionSection').classList.add('d-none');

    const banner = $('resultBanner');
    banner.className = 'result-banner ' + data.outcome.toLowerCase();
    banner.textContent = data.outcome === 'WIN' ? '🏆 WIN' : data.outcome === 'LOSE' ? '💥 LOSE' : '🤝 DRAW';

    const playerIndex = data.moves.indexOf(data.playerMove);
    const computerIndex = data.moves.indexOf(data.computerMove);
    $('playerEmoji').textContent = emojiFor(data.playerMove, playerIndex);
    $('playerMoveName').textContent = data.playerMove;
    $('computerEmoji').textContent = emojiFor(data.computerMove, computerIndex);
    $('computerMoveName').textContent = data.computerMove;

    let explanation;
    if (data.outcome === 'DRAW') {
      explanation = 'Both picked ' + data.playerMove + ' — a draw!';
    } else if (data.outcome === 'WIN') {
      explanation = data.playerMove + ' beats ' + data.computerMove + '. Nice move! ' +
        'Your move also beats: ' + data.beats.join(', ') + '.';
    } else {
      explanation = data.computerMove + ' beats ' + data.playerMove + '. ' +
        'Your move beats: ' + data.beats.join(', ') + '.';
    }
    $('resultExplanation').textContent = explanation;
    $('resultSection').classList.remove('d-none');
  }

  
  function renderVerification(data) {
    $('verifySection').classList.remove('d-none');
    $('revealMove').value = data.computerMove;
    $('revealSecret').value = data.secret;
    $('recomputedHmac').value = '';
    $('verifyDetails').textContent = '';
    const badge = $('verifyBadge');
    badge.className = 'badge bg-secondary';
    badge.textContent = 'Verifying...';
  }

  async function verifyCommitmentLocally(data) {
    if (!data) return;
    const badge = $('verifyBadge');
    const details = $('verifyDetails');

    if (!window.crypto || !window.crypto.subtle) {
      
      details.textContent = 'Browser Web Crypto unavailable here; verified via server recomputation instead.';
      return verifyOnServer(data);
    }

    try {
      const encoder = new TextEncoder();
      const key = await crypto.subtle.importKey(
        'raw',
        encoder.encode(data.secret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
      );
      const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(data.computerMove));
      const computed = toHex(signature);
      const valid = equalStrings(computed, data.hmac);

      $('recomputedHmac').value = computed;
      badge.className = 'badge ' + (valid ? 'bg-success-soft' : 'bg-danger-soft');
      badge.textContent = valid ? '✅ Commitment verified' : '❌ Verification failed';
      details.textContent = valid
        ? 'Match confirmed: the revealed move and secret reproduce the exact HMAC shown before you chose. The computer could not have changed its move.'
        : 'Mismatch! The recomputed hash does not equal the original commitment.';
      return valid;
    } catch (err) {
      badge.className = 'badge bg-danger-soft';
      badge.textContent = '❌ Verification error';
      details.textContent = err.message;
      return false;
    }
  }

  async function verifyOnServer(data) {
    if (!data) return;
    try {
      const result = await api('/api/verify', {
        method: 'POST',
        body: JSON.stringify({
          hmac: data.hmac,
          secret: data.secret,
          computerMove: data.computerMove
        })
      });
      const badge = $('verifyBadge');
      badge.className = 'badge ' + (result.valid ? 'bg-success-soft' : 'bg-danger-soft');
      badge.textContent = result.valid ? '✅ Server check passed' : '❌ Server check failed';
      $('verifyDetails').textContent = result.valid
        ? 'Server recomputation independently matches the original commitment.'
        : 'Server recomputation did NOT match the original commitment.';
      showToast(result.valid ? 'Commitment verified on server!' : 'Verification failed!', result.valid ? 'success' : 'danger');
    } catch (err) {
      showToast(err.message, 'danger');
    }
  }



  function renderRulesModal() {
    const container = $('rulesList');
    container.innerHTML = '';
    const intro = document.createElement('p');
    intro.className = 'small text-light-muted';
    intro.textContent = 'Each move beats the ' + GameRules.halfOf(currentMoves.length) +
      ' move(s) immediately before it in the current order (wrapping around), and loses to the rest.';
    container.appendChild(intro);

    GameRules.describeRules(currentMoves).forEach(function (rule) {
      const row = document.createElement('div');
      row.className = 'rules-list-item';
      const strong = document.createElement('strong');
      strong.textContent = rule.move + ' beats ';
      const beats = document.createElement('span');
      beats.className = 'text-light-muted';
      beats.textContent = rule.beats.join(', ');
      const loses = document.createElement('div');
      loses.className = 'small text-light-muted';
      loses.textContent = 'Loses to: ' + rule.losesTo.join(', ');
      row.append(strong, beats, loses);
      container.appendChild(row);
    });
  }

  function renderQuickQuestions() {
    const box = $('quickQuestions');
    box.innerHTML = '';
    const questions = [
      'What move wins against ' + currentMoves[0] + '?',
      'Does ' + currentMoves[1 % currentMoves.length] + ' beat ' + currentMoves[0] + '?',
      'What moves can defeat ' + currentMoves[currentMoves.length - 1] + '?',
      'What is the best possible strategy?'
    ];
    questions.forEach(function (q) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'btn btn-sm btn-outline-info';
      chip.textContent = q;
      chip.addEventListener('click', function () { askHelp(q); });
      box.appendChild(chip);
    });
  }

  function addChatMessage(text, who) {
    const msg = document.createElement('div');
    msg.className = 'chat-msg ' + who;
    msg.textContent = text;
    $('chatBox').appendChild(msg);
    $('chatBox').scrollTop = $('chatBox').scrollHeight;
  }

  async function askHelp(question) {
    const q = String(question || '').trim();
    if (!q) return;
    addChatMessage(q, 'user');
    $('helpInput').value = '';
    try {
      const data = await api('/api/help', {
        method: 'POST',
        body: JSON.stringify({ question: q })
      });
      addChatMessage(data.answer, 'bot');
    } catch (err) {
      addChatMessage('Sorry, I could not answer that right now: ' + err.message, 'bot');
    }
  }


  function showSettingsError(message) {
    const alert = $('settingsAlert');
    alert.className = 'alert alert-danger';
    alert.innerHTML = '<i class="bi bi-exclamation-triangle-fill"></i> ';
    alert.appendChild(document.createTextNode(message));
  }

  function clearSettingsAlert() {
    const alert = $('settingsAlert');
    alert.className = 'alert d-none';
    alert.textContent = '';
  }

  async function openSettings() {
    clearSettingsAlert();
    $('newMoveInput').value = '';
    try {
      const data = await api('/api/settings');
      settingsDraft = data.moves.slice();
      renderSettingsList();
      bootstrap.Modal.getOrCreateInstance($('settingsModal')).show();
    } catch (err) {
      showToast(err.message, 'danger');
    }
  }

  function updateSettingsMeta() {
    const count = settingsDraft.length;
    $('settingsCount').textContent = String(count);
    $('halfHint').textContent = count >= 3 && count % 2 === 1
      ? 'previous ' + GameRules.halfOf(count) : 'previous half';
  }

  function renderSettingsList() {
    const list = $('settingsMoveList');
    list.innerHTML = '';

    settingsDraft.forEach(function (name, index) {
      const li = document.createElement('li');
      li.className = 'settings-item';
      li.draggable = true;
      li.dataset.index = String(index);

      const handle = document.createElement('i');
      handle.className = 'bi bi-grip-vertical drag-handle';
      handle.title = 'Drag to reorder';

      const order = document.createElement('span');
      order.className = 'order-pill font-monospace';
      order.textContent = '#' + (index + 1);

      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'form-control form-control-sm';
      input.maxLength = GameRules.MAX_NAME_LENGTH;
      input.value = name;
      input.setAttribute('aria-label', 'Move ' + (index + 1) + ' name');
      input.addEventListener('input', function () {
        settingsDraft[index] = input.value;
        checkDraftItemValidity(index, input);
      });
      input.addEventListener('blur', function () {
        settingsDraft[index] = input.value.trim().replace(/\s+/g, ' ');
        input.value = settingsDraft[index];
        checkDraftItemValidity(index, input);
      });

      const upBtn = makeIconButton('bi-arrow-up', 'Move up', index === 0, function () {
        swapDraft(index, index - 1);
      });
      const downBtn = makeIconButton('bi-arrow-down', 'Move down', index === settingsDraft.length - 1, function () {
        swapDraft(index, index + 1);
      });
      const delBtn = makeIconButton('bi-trash', 'Remove move', false, function () {
        settingsDraft.splice(index, 1);
        renderSettingsList();
      }, true);

      li.append(handle, order, input, upBtn, downBtn, delBtn);

      li.addEventListener('dragstart', function (e) {
        draggedIndex = index;
        li.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(index));
      });
      li.addEventListener('dragend', function () {
        draggedIndex = null;
        list.querySelectorAll('.settings-item').forEach(function (el) {
          el.classList.remove('dragging', 'drag-over');
        });
      });
      li.addEventListener('dragover', function (e) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        if (draggedIndex !== index) li.classList.add('drag-over');
      });
      li.addEventListener('dragleave', function () {
        li.classList.remove('drag-over');
      });
      li.addEventListener('drop', function (e) {
        e.preventDefault();
        li.classList.remove('drag-over');
        const from = draggedIndex !== null ? draggedIndex : Number(e.dataTransfer.getData('text/plain'));
        if (!Number.isInteger(from) || from < 0 || from >= settingsDraft.length || from === index) return;
        const [moved] = settingsDraft.splice(from, 1);
        settingsDraft.splice(index, 0, moved);
        draggedIndex = null;
        renderSettingsList();
      });

      list.appendChild(li);
      checkDraftItemValidity(index, input);
    });

    updateSettingsMeta();
  }

  function checkDraftItemValidity(index, input) {
    const value = settingsDraft[index].trim();
    const isDuplicate = settingsDraft.some(function (m, i) {
      return i !== index && m.trim().toLowerCase() === value.toLowerCase() && value !== '';
    });
    input.classList.toggle('is-invalid', !value || isDuplicate);
    input.closest('.settings-item').classList.toggle('invalid', !value || isDuplicate);
  }

  function makeIconButton(icon, title, disabled, onClick, danger) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'icon-btn' + (danger ? ' danger' : '');
    btn.title = title;
    btn.setAttribute('aria-label', title);
    btn.disabled = disabled;
    btn.innerHTML = '<i class="bi ' + icon + '"></i>';
    btn.addEventListener('click', onClick);
    return btn;
  }

  function swapDraft(a, b) {
    const tmp = settingsDraft[a];
    settingsDraft[a] = settingsDraft[b];
    settingsDraft[b] = tmp;
    renderSettingsList();
  }

  function addNamedMove() {
    clearSettingsAlert();
    const input = $('newMoveInput');
    const name = input.value.trim().replace(/\s+/g, ' ');
    if (!name) {
      showSettingsError('Enter a move name, or click "Random" to generate one.');
      input.focus();
      return;
    }
    if (settingsDraft.some(function (m) { return m.trim().toLowerCase() === name.toLowerCase(); })) {
      showSettingsError('"' + name + '" is already in the list. Move names must be unique.');
      input.focus();
      return;
    }
    settingsDraft.push(name);
    input.value = '';
    renderSettingsList();
    input.focus();
  }

  async function addRandomMove() {
    clearSettingsAlert();
    try {
      const data = await api('/api/random-name', {
        method: 'POST',
        body: JSON.stringify({ exclude: settingsDraft })
      });
      settingsDraft.push(data.name);
      renderSettingsList();
    } catch (err) {
      showSettingsError(err.message);
    }
  }

  async function saveSettings() {
    clearSettingsAlert();
   
    settingsDraft = settingsDraft.map(function (m) {
      return typeof m === 'string' ? m.trim().replace(/\s+/g, ' ') : '';
    });

    const validation = GameRules.validateMoves(settingsDraft);
    if (!validation.valid) {
      showSettingsError(validation.error + ' Current count: ' + settingsDraft.length + '.');
      return;
    }

    try {
      const data = await api('/api/settings', {
        method: 'POST',
        body: JSON.stringify({ moves: settingsDraft })
      });
      bootstrap.Modal.getOrCreateInstance($('settingsModal')).hide();
      currentMoves = data.moves;
      currentRound = data.game;
      lastResult = null;
      $('hmacValue').value = data.game.hmac;
      $('moveCountBadge').textContent = data.moves.length + ' moves in play · ' +
        GameRules.halfOf(data.moves.length) + ' beaten / ' + GameRules.halfOf(data.moves.length) + ' beat you per move';
      $('resultSection').classList.add('d-none');
      $('verifySection').classList.add('d-none');
      $('selectionSection').classList.remove('d-none');
      renderMoves();
      renderRulesModal();
      renderQuickQuestions();
      showToast(data.message, 'success');
    } catch (err) {
      showSettingsError(err.message);
    }
  }

  

  $('openSettingsBtn').addEventListener('click', openSettings);
  $('playAgainBtn').addEventListener('click', loadGame);
  $('addMoveBtn').addEventListener('click', addNamedMove);
  $('addRandomMoveBtn').addEventListener('click', addRandomMove);
  $('saveSettingsBtn').addEventListener('click', saveSettings);
  $('newMoveInput').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); addNamedMove(); }
  });

  $('verifyBtn').addEventListener('click', async function () {
    const ok = await verifyCommitmentLocally(lastResult);
    if (ok) showToast('HMAC verified locally in your browser!', 'success');
  });
  $('verifyServerBtn').addEventListener('click', function () { verifyOnServer(lastResult); });

  $('copyHmacBtn').addEventListener('click', async function () {
    try {
      await navigator.clipboard.writeText($('hmacValue').value);
      $('copyFeedback').textContent = 'Copied to clipboard!';
    } catch (e) {
      $('copyFeedback').textContent = 'Select the text above to copy it.';
    }
  });

  $('helpForm').addEventListener('submit', function (e) {
    e.preventDefault();
    askHelp($('helpInput').value);
  });
  $('helpModal').addEventListener('shown.bs.modal', function () {
    if ($('chatBox').children.length === 0) {
      addChatMessage('Hi! I answer questions using the current ' + currentMoves.length +
        '-move rules. Ask me things like "What move wins against ' + currentMoves[0] + '?"', 'bot');
    }
    $('helpInput').focus();
  });

  loadGame();
})();
