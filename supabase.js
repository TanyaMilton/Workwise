// Tiny Supabase REST helper (no library, no build step).
// Uses only the public anon key from config.js (window.APP_CONFIG).
(function () {
  var cfg = window.APP_CONFIG || {};

  function request(method, path, body, extraHeaders) {
    var headers = { apikey: cfg.supabaseAnonKey, 'Content-Type': 'application/json' };
    for (var k in extraHeaders) headers[k] = extraHeaders[k];
    return fetch(cfg.supabaseUrl + '/rest/v1/' + path, {
      method: method,
      headers: headers,
      body: body === undefined ? undefined : JSON.stringify(body)
    }).then(function (res) {
      return res.text().then(function (text) {
        if (!res.ok) throw new Error('Supabase ' + res.status + ': ' + text.slice(0, 200));
        return text ? JSON.parse(text) : null;
      });
    });
  }

  window.Supa = {
    // Insert one row; nothing is read back (so only INSERT permission is needed).
    insert: function (table, row) {
      return request('POST', table, row, { Prefer: 'return=minimal' });
    },
    // GET with a PostgREST query string, e.g. 'chat_messages?select=question&limit=5'.
    select: function (path) {
      return request('GET', path);
    }
  };
})();
