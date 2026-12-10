// Feedback form: validates, then saves to Supabase.
(function () {
  var dialog = document.getElementById('feedback-dialog');
  var openBtn = document.getElementById('feedback-btn');
  var closeBtn = document.getElementById('feedback-close');
  var cancelBtn = document.getElementById('feedback-cancel');
  var doneBtn = document.getElementById('feedback-done');
  var form = document.getElementById('feedback-form');
  var success = document.getElementById('feedback-success');
  var banner = document.getElementById('feedback-error');
  var submitBtn = document.getElementById('feedback-submit');
  var ratingGroup = document.getElementById('rating-group');
  var comment = document.getElementById('fb-comment');
  var nameInput = document.getElementById('fb-name');
  var email = document.getElementById('fb-email');
  var ratingError = document.getElementById('rating-error');
  var commentError = document.getElementById('comment-error');
  var emailError = document.getElementById('email-error');

  var submitting = false;
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  // Inserts the feedback row into Supabase (table `feedback`, public INSERT only).
  // Resolves on success, rejects on failure. Validates again here as a safety net.
  function submitFeedback(data) {
    var rating = Number(data.rating);
    var text = (data.comment || '').trim();
    var mail = (data.email || '').trim();
    if (!(rating >= 1 && rating <= 5 && Math.floor(rating) === rating)) return Promise.reject(new Error('Invalid rating'));
    if (!text || text.length > 2000) return Promise.reject(new Error('Invalid feedback'));
    if (mail && !EMAIL_RE.test(mail)) return Promise.reject(new Error('Invalid email'));
    if (!window.Supa) return Promise.reject(new Error('Supabase is not configured'));
    return window.Supa.insert('feedback', {
      rating: rating,
      feedback: text,
      name: (data.name || '').trim() || null,
      email: mail || null
    });
  }

  function setError(el, input, msg) {
    el.textContent = msg;
    el.hidden = !msg;
    if (input) {
      input.classList.toggle('invalid', !!msg);
      if (msg) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
    }
  }

  function getRating() {
    var checked = form.querySelector('input[name="rating"]:checked');
    return checked ? Number(checked.value) : 0;
  }

  // Returns the first invalid field (to focus) or null.
  function validate() {
    var first = null;
    if (!getRating()) {
      setError(ratingError, ratingGroup, 'Please choose a rating from 1 to 5.');
      first = first || form.querySelector('input[name="rating"]');
    } else setError(ratingError, ratingGroup, '');

    if (!comment.value.trim()) {
      setError(commentError, comment, 'Please tell us what you think.');
      first = first || comment;
    } else setError(commentError, comment, '');

    var em = email.value.trim();
    if (em && !EMAIL_RE.test(em)) {
      setError(emailError, email, 'Enter a valid email address, or leave it blank.');
      first = first || email;
    } else setError(emailError, email, '');
    return first;
  }

  function clearErrors() {
    setError(ratingError, ratingGroup, '');
    setError(commentError, comment, '');
    setError(emailError, email, '');
    banner.hidden = true;
  }

  function setSubmitting(on) {
    submitting = on;
    submitBtn.disabled = on;
    submitBtn.classList.toggle('loading', on);
    submitBtn.textContent = on ? 'Sending…' : 'Submit feedback';
    cancelBtn.disabled = on;
    form.setAttribute('aria-busy', on ? 'true' : 'false');
  }

  function openDialog() {
    form.reset();
    clearErrors();
    setSubmitting(false);
    success.hidden = true;
    form.hidden = false;
    dialog.showModal();
  }

  function closeDialog() {
    if (submitting) return; // don't lose an in-flight submission
    dialog.close();
  }

  openBtn.addEventListener('click', openDialog);
  closeBtn.addEventListener('click', closeDialog);
  cancelBtn.addEventListener('click', closeDialog);
  doneBtn.addEventListener('click', function () { dialog.close(); });
  dialog.addEventListener('cancel', function (e) { if (submitting) e.preventDefault(); }); // Esc
  dialog.addEventListener('click', function (e) { if (e.target === dialog) closeDialog(); }); // backdrop

  // Clear an error as soon as the user fixes the field.
  form.addEventListener('input', function (e) {
    if (e.target === comment && comment.value.trim()) setError(commentError, comment, '');
    if (e.target === email) setError(emailError, email, '');
    if (e.target.name === 'rating') setError(ratingError, ratingGroup, '');
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (submitting) return;
    banner.hidden = true;
    var firstBad = validate();
    if (firstBad) { firstBad.focus(); return; }

    var data = {
      rating: getRating(),
      comment: comment.value.trim(),
      name: nameInput.value.trim(),
      email: email.value.trim()
    };

    setSubmitting(true);
    submitFeedback(data)
      .then(function () {
        setSubmitting(false);
        form.hidden = true;
        success.hidden = false;
        document.getElementById('feedback-success-title').focus();
      })
      .catch(function () {
        setSubmitting(false);
        banner.textContent = 'We couldn’t send your feedback. Please try again.';
        banner.hidden = false;
      });
  });
})();
