// Chat history: reads saved chats from Supabase and shows them in a panel.
(function () {
  var dialog = document.getElementById('history-dialog');
  var openBtn = document.getElementById('history-btn');
  var closeBtn = document.getElementById('history-close');
  var backBtn = document.getElementById('history-back');
  var title = document.getElementById('history-title');
  var body = document.getElementById('history-body');

  var ROW_LIMIT = 200; // latest rows loaded per contract
  var LIST_LIMIT = 100; // contracts shown in the list

  /* ---------- Data ---------- */
  // Prior Q&A for one contract, oldest first (the latest ROW_LIMIT rows).
  function fetchConversation(name) {
    return window.Supa.select(
      'chat_messages?select=question,response,citation,reasoning,created_at' +
      '&contract_name=eq.' + encodeURIComponent(name) +
      '&order=created_at.desc&limit=' + ROW_LIMIT
    ).then(function (rows) { return rows.reverse(); });
  }

  // One row per contract: name, question count, last activity (newest first).
  function fetchList() {
    return window.Supa.select(
      'chat_history_summary?select=contract_name,question_count,last_message_at' +
      '&order=last_message_at.desc&limit=' + LIST_LIMIT
    );
  }

  window.ChatHistory = { fetchConversation: fetchConversation, fetchList: fetchList };

  /* ---------- Views ---------- */
  var token = 0; // ignore results from a view the user has already left

  function clear() { body.innerHTML = ''; }

  function showLoading() {
    clear();
    body.setAttribute('aria-busy', 'true');
    for (var i = 0; i < 3; i++) {
      var s = document.createElement('div');
      s.className = 'skeleton';
      s.setAttribute('aria-hidden', 'true');
      body.appendChild(s);
    }
    var sr = document.createElement('span');
    sr.className = 'sr-only';
    sr.textContent = 'Loading chat history…';
    body.appendChild(sr);
  }

  function showMessage(text, retry) {
    clear();
    body.removeAttribute('aria-busy');
    var box = document.createElement('div');
    box.className = 'history-state';
    var p = document.createElement('p');
    p.textContent = text;
    box.appendChild(p);
    if (retry) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn-secondary';
      b.textContent = 'Try again';
      b.addEventListener('click', retry);
      box.appendChild(b);
    }
    body.appendChild(box);
  }

  function formatTime(iso) {
    var d = new Date(iso);
    return isNaN(d) ? '' : d.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  }

  function showList() {
    var my = ++token;
    title.textContent = 'Chat history';
    backBtn.hidden = true;
    showLoading();
    fetchList().then(function (rows) {
      if (my !== token) return;
      if (!rows.length) { showMessage('No chat history yet'); return; }
      clear();
      body.removeAttribute('aria-busy');
      var list = document.createElement('ul');
      list.className = 'history-list';
      rows.forEach(function (r) {
        var li = document.createElement('li');
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'history-item';
        var n = document.createElement('span');
        n.className = 'history-name';
        n.textContent = r.contract_name;
        var meta = document.createElement('span');
        meta.className = 'history-meta';
        meta.textContent = r.question_count + (r.question_count === 1 ? ' question' : ' questions') +
          ' · Last message ' + formatTime(r.last_message_at);
        btn.appendChild(n);
        btn.appendChild(meta);
        btn.addEventListener('click', function () { showConversation(r.contract_name); });
        li.appendChild(btn);
        list.appendChild(li);
      });
      body.appendChild(list);
    }).catch(function (err) {
      if (my !== token) return;
      console.warn('Could not load chat history:', err);
      showMessage('We couldn’t load your chat history. Please check your connection and try again.', showList);
    });
  }

  function showConversation(name) {
    var my = ++token;
    title.textContent = name;
    backBtn.hidden = false;
    showLoading();
    fetchConversation(name).then(function (rows) {
      if (my !== token) return;
      if (!rows.length) { showMessage('No messages saved for this contract yet.'); return; }
      clear();
      body.removeAttribute('aria-busy');
      var thread = document.createElement('div');
      thread.className = 'history-thread';
      var cr = window.ContractReview;
      rows.forEach(function (r) {
        thread.appendChild(cr.buildMessage(r.question, 'user'));
        thread.appendChild(cr.buildAnswer({
          response: r.response,
          citation: r.citation || [],
          reasoning: r.reasoning || ''
        }));
      });
      body.appendChild(thread);
    }).catch(function (err) {
      if (my !== token) return;
      console.warn('Could not load conversation:', err);
      showMessage('We couldn’t load this conversation. Please try again.', function () { showConversation(name); });
    });
  }

  /* ---------- Open / close ---------- */
  openBtn.addEventListener('click', function () {
    dialog.showModal(); // refetches every time, so new messages always appear
    showList();
  });
  backBtn.addEventListener('click', showList);
  closeBtn.addEventListener('click', function () { dialog.close(); });
  dialog.addEventListener('click', function (e) { if (e.target === dialog) dialog.close(); });
})();
