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

  var WEBHOOK_URL = 'https://workwisehr.app.n8n.cloud/webhook-test/d236d572-272d-4136-84a6-69d3d04a1ef4';
  var currentUrl = null;
  var currentFile = null; // the uploaded contract, sent with every question
  var busy = false;       // a request is in flight

  fileName.classList.add('empty');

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

    addMessage('Loaded “' + file.name + '”. What would you like to know?', 'bot');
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
  function addMessage(text, who) {
    var el = document.createElement('div');
    el.className = 'msg ' + who;
    el.textContent = text;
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
  function addAnswer(data) {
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

    messages.appendChild(el);
    scrollToEnd();
  }

  // Normalises the webhook JSON to { response: string, citation: string[], reasoning: string }.
  function parseAnswer(raw) {
    if (Array.isArray(raw)) raw = raw[0]; // n8n can wrap the result in an array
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

  function askWebhook(file, message) {
    var body = new FormData();
    body.append('file', file, file.name);   // the contract
    body.append('message', message);        // the chat question
    return fetch(WEBHOOK_URL, { method: 'POST', body: body }).then(function (res) {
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

    if (!currentFile) {
      addMessage(text, 'user');
      input.value = '';
      updateSend();
      addMessage('Please upload a contract first, then ask your question again.', 'bot');
      return;
    }

    suggestions.hidden = true;
    addMessage(text, 'user');
    input.value = '';
    busy = true;
    updateSend();

    var typing = showTyping();
    askWebhook(currentFile, text)
      .then(function (raw) { addAnswer(parseAnswer(raw)); })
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
    sendBtn.disabled = busy || !input.value.trim();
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
