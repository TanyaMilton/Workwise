(function () {
  var dropzone = document.getElementById('dropzone');
  var fileInput = document.getElementById('file-input');
  var frame = document.getElementById('pdf-frame');
  var fileName = document.getElementById('file-name');
  var fileSize = document.getElementById('file-size');
  var replaceBtn = document.getElementById('replace-btn');
  var errorEl = document.getElementById('upload-error');
  var form = document.getElementById('chat-form');
  var input = document.getElementById('chat-input');
  var sendBtn = document.getElementById('send-btn');
  var messages = document.getElementById('messages');
  var suggestions = document.getElementById('suggestions');

  // Two webhooks: one takes the PDF once after upload, the other takes each chat message.
  var CONFIG = window.APP_CONFIG || {};
  var INGEST_URL = CONFIG.ingestWebhookUrl;
  var CHAT_URL = CONFIG.chatWebhookUrl;
  var currentUrl = null;
  var currentFile = null; // the uploaded contract (used for the preview and ingestion)
  var ready = false;      // the contract has been indexed, so chat is allowed
  var uploadId = 0;       // identifies the latest upload so stale results are ignored
  var busy = false;       // a chat request is in flight

  fileName.classList.add('empty');
  input.disabled = true; // chat unlocks once a contract has been indexed

  /* ---------- Contract upload & preview ---------- */
  function showError(msg) {
    errorEl.textContent = msg;
    errorEl.hidden = !msg;
  }

  function formatSize(bytes) {
    if (bytes < 1024 * 1024) return Math.max(1, Math.round(bytes / 1024)) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  function loadFile(file) {
    if (!file) return;
    var isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    if (!isPdf) {
      showError('That file isn’t a PDF. Please choose a PDF contract.');
      return;
    }
    showError('');
    currentFile = file;
    ready = false;
    var thisUpload = ++uploadId;
    if (currentUrl) URL.revokeObjectURL(currentUrl);
    currentUrl = URL.createObjectURL(file);

    // The browser's built-in PDF viewer scrolls inside the left panel,
    // independently of the chat on the right.
    frame.src = currentUrl;
    frame.hidden = false;
    dropzone.hidden = true;

    fileName.textContent = file.name;
    fileName.classList.remove('empty');
    fileSize.textContent = formatSize(file.size);
    replaceBtn.hidden = false;

    updateSend();
    var status = addMessage('Indexing contract…', 'bot');
    ingest(file)
      .then(function () {
        if (thisUpload !== uploadId) return;
        ready = true;
        status.textContent = 'Loaded “' + file.name + '”. What would you like to know?';
        updateSend();
        input.focus();
        restoreHistory(contractName(file), status, thisUpload);
      })
      .catch(function (err) {
        if (thisUpload !== uploadId) return;
        var offline = err instanceof TypeError;
        status.className = 'msg bot error';
        status.textContent = (offline
          ? 'I couldn’t reach the indexing service. Check your connection and that the n8n workflow is active.'
          : 'Indexing failed: ' + err.message) + ' Use “Replace file” to upload the contract again.';
      });
  }

  // Sends the PDF once, as binary form-data (field "data"), to the ingestion webhook.
  function ingest(file) {
    var body = new FormData();
    body.append('data', file, file.name);
    return fetch(INGEST_URL, { method: 'POST', body: body }).then(function (res) {
      if (!res.ok) throw new Error('The server returned ' + res.status + (res.statusText ? ' ' + res.statusText : '') + '.');
    });
  }

  dropzone.addEventListener('click', function () { fileInput.click(); });
  dropzone.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); }
  });
  replaceBtn.addEventListener('click', function () { fileInput.click(); });
  fileInput.addEventListener('change', function () {
    loadFile(fileInput.files[0]);
    fileInput.value = '';
  });

  ['dragenter', 'dragover'].forEach(function (ev) {
    dropzone.addEventListener(ev, function (e) {
      e.preventDefault();
      dropzone.classList.add('dragover');
    });
  });
  ['dragleave', 'drop'].forEach(function (ev) {
    dropzone.addEventListener(ev, function (e) {
      e.preventDefault();
      dropzone.classList.remove('dragover');
    });
  });
  dropzone.addEventListener('drop', function (e) {
    loadFile(e.dataTransfer.files[0]);
  });
  // Dropping a file outside the drop zone shouldn't navigate away from the app.
  window.addEventListener('dragover', function (e) { e.preventDefault(); });
  window.addEventListener('drop', function (e) { e.preventDefault(); });

  /* ---------- Chat ---------- */
  function buildMessage(text, who) {
    var el = document.createElement('div');
    el.className = 'msg ' + who;
    el.textContent = text;
    return el;
  }

  function addMessage(text, who) {
    var el = buildMessage(text, who);
    messages.appendChild(el);
    scrollToEnd();
    return el;
  }

  function scrollToEnd() {
    messages.scrollTop = messages.scrollHeight;
  }

  function showTyping() {
    var el = document.createElement('div');
    el.className = 'msg bot typing';
    el.setAttribute('aria-label', 'Assistant is typing');
    el.innerHTML = '<span></span><span></span><span></span>';
    messages.appendChild(el);
    scrollToEnd();
    return el;
  }

  // Renders the webhook's { response, citation[], reasoning } as an assistant reply.
  function buildAnswer(data) {
    var el = document.createElement('div');
    el.className = 'msg bot answer';

    var main = document.createElement('p');
    main.className = 'answer-text';
    main.textContent = data.response;
    el.appendChild(main);

    if (data.citation.length) {
      var cites = document.createElement('div');
      cites.className = 'answer-section';
      var label = document.createElement('div');
      label.className = 'answer-label';
      label.textContent = data.citation.length === 1 ? 'Citation' : 'Citations';
      cites.appendChild(label);
      data.citation.forEach(function (c) {
        var q = document.createElement('blockquote');
        q.className = 'citation';
        q.textContent = c;
        cites.appendChild(q);
      });
      el.appendChild(cites);
    }

    if (data.reasoning) {
      var why = document.createElement('div');
      why.className = 'answer-section';
      var wl = document.createElement('div');
      wl.className = 'answer-label';
      wl.textContent = 'Reasoning';
      var wt = document.createElement('p');
      wt.className = 'reasoning';
      wt.textContent = data.reasoning;
      why.appendChild(wl);
      why.appendChild(wt);
      el.appendChild(why);
    }

    return el;
  }

  function addAnswer(data) {
    messages.appendChild(buildAnswer(data));
    scrollToEnd();
  }

  // Normalises the webhook JSON to { response: string, citation: string[], reasoning: string }.
  function parseAnswer(raw) {
    if (Array.isArray(raw)) raw = raw[0]; // n8n can wrap the result in an array
    // n8n's AI nodes often return { output: "<JSON as text>" }; unwrap it.
    if (raw && raw.output !== undefined) {
      var out = raw.output;
      if (typeof out === 'string') {
        try { out = JSON.parse(out.trim().replace(/^```(?:json)?\s*|\s*```$/g, '')); }
        catch (e) { out = { response: out }; }
      }
      raw = out;
    }
    if (!raw || typeof raw.response !== 'string') {
      throw new Error('The webhook reply was missing a "response" field.');
    }
    var cites = Array.isArray(raw.citation) ? raw.citation : [];
    return {
      response: raw.response,
      citation: cites.filter(function (c) { return typeof c === 'string' && c.trim(); }),
      reasoning: typeof raw.reasoning === 'string' ? raw.reasoning : ''
    };
  }

  // Display name of the contract: file name without its extension, trimmed.
  function contractName(file) {
    var name = file && file.name ? file.name.replace(/\.[^.]*$/, '').trim() : '';
    return name || 'Untitled contract';
  }

  // Saves one Q&A to Supabase. Fire-and-forget: it never blocks or breaks the chat,
  // and any failure is only logged to the console.
  function saveChat(question, answer, name) {
    try {
      if (!window.Supa) return;
      Promise.resolve(window.Supa.insert('chat_messages', {
        contract_name: name,
        question: question,
        response: answer.response,
        citation: answer.citation.length ? answer.citation : null,
        reasoning: answer.reasoning || null
      })).catch(function (err) { console.warn('Could not save chat message:', err); });
    } catch (err) {
      console.warn('Could not save chat message:', err);
    }
  }

  // Shows earlier questions for this contract (from Supabase) above `beforeEl`.
  function restoreHistory(name, beforeEl, uploadToken) {
    if (!window.ChatHistory || !window.Supa) return;
    var request;
    try { request = window.ChatHistory.fetchConversation(name); }
    catch (err) { console.warn('Could not load chat history:', err); return; }
    request.then(function (rows) {
      if (uploadToken !== uploadId || !rows.length) return;
      var frag = document.createDocumentFragment();
      var note = document.createElement('div');
      note.className = 'history-divider';
      note.textContent = 'Earlier conversation about this contract';
      frag.appendChild(note);
      rows.forEach(function (r) {
        frag.appendChild(buildMessage(r.question, 'user'));
        frag.appendChild(buildAnswer({
          response: r.response,
          citation: r.citation || [],
          reasoning: r.reasoning || ''
        }));
      });
      messages.insertBefore(frag, beforeEl);
      suggestions.hidden = true;
      scrollToEnd();
    }).catch(function (err) { console.warn('Could not load chat history:', err); });
  }

  window.ContractReview = { buildMessage: buildMessage, buildAnswer: buildAnswer };

  function askWebhook(message) {
    var body = new FormData();
    body.append('message', message);        // only the chat question; the contract was indexed at upload
    return fetch(CHAT_URL, { method: 'POST', body: body }).then(function (res) {
      return res.text().then(function (text) {
        if (!res.ok) throw new Error('The server returned ' + res.status + (res.statusText ? ' ' + res.statusText : '') + '.');
        try { return JSON.parse(text); }
        catch (e) { throw new Error('The server’s reply wasn’t valid JSON.'); }
      });
    });
  }

  function send(text) {
    text = text.trim();
    if (!text || busy) return;

    if (!ready && !currentFile) {
      addMessage(text, 'user');
      input.value = '';
      updateSend();
      addMessage('Please upload a contract first, then ask your question again.', 'bot');
      return;
    }

    if (!ready) return; // still indexing, or indexing failed

    suggestions.hidden = true;
    addMessage(text, 'user');
    input.value = '';
    busy = true;
    updateSend();

    var typing = showTyping();
    var savedAs = contractName(currentFile); // the contract this question belongs to, even if the file is replaced meanwhile
    askWebhook(text)
      .then(function (raw) {
        var answer = parseAnswer(raw);
        addAnswer(answer);
        saveChat(text, answer, savedAs); // after the reply is on screen; never blocks it
      })
      .catch(function (err) {
        var offline = err instanceof TypeError; // network failure or blocked by CORS
        addMessage(
          offline
            ? 'I couldn’t reach the review service. Check your connection and that the n8n workflow is active, then try again.'
            : 'Something went wrong: ' + err.message,
          'bot error'
        );
      })
      .then(function () {
        typing.remove();
        busy = false;
        updateSend();
        input.focus();
      });
  }

  function updateSend() {
    input.disabled = !ready;
    sendBtn.disabled = !ready || busy || !input.value.trim();
  }

  input.addEventListener('input', updateSend);
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    send(input.value);
  });
  suggestions.addEventListener('click', function (e) {
    var chip = e.target.closest('.chip');
    if (chip) send(chip.textContent);
  });
})();
