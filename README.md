# Workwise Contract Review

A simple web app for reviewing a contract with an AI assistant. Upload a PDF, read it on the left, and ask questions about it in the chat on the right.

Built with plain HTML, CSS and JavaScript. No frameworks, no npm, no build step.

## Key features

- **Two-column layout.** The contract is on the left and the chat is on the right. Each panel scrolls on its own, so you can read while you ask questions.
- **PDF upload and preview.** Click or drag and drop a PDF. It shows in the left panel using your browser's built-in PDF viewer. Non-PDF files are rejected with a clear message.
- **Index once, then chat.** When you upload a PDF it is sent once to an n8n *ingestion* webhook ("Indexing contract…"). Chat unlocks when indexing succeeds. Each question then goes to a separate *chat* webhook as text only.
- **Answers with evidence.** Each reply shows the answer, the supporting clauses as citations, and a short explanation of the reasoning.
- **Saved chat history.** Every question and answer is saved to Supabase. Click **Chat history** to see your contracts, how many questions each has, and reopen a past conversation. If you upload a contract with the same name again, its earlier conversation reappears in the chat.
- **Feedback form.** The **Feedback** button opens a form (rating 1–5 and a comment are required; name and email are optional) that saves to Supabase.
- **Friendly states.** Typing indicator, suggested starter questions, loading, empty and error messages.

## Run it locally

1. Download or clone this repository.
2. Copy `config.example.js` to `config.js` and fill in your own values (see **Configuration** below). `config.js` is not in the repository on purpose.
3. Double-click `index.html` to open it in your browser (Chrome, Safari or Firefox).
4. Upload a PDF contract, wait for "Loaded…", then ask a question.

No install is needed.

## Configuration

All URLs and keys live in `config.js`, which defines `window.APP_CONFIG`. It is loaded by `index.html` before the other scripts and is listed in `.gitignore`, so your real values are never committed.

| Setting | What it is |
| --- | --- |
| `supabaseUrl` | Your Supabase project URL |
| `supabaseAnonKey` | Your Supabase **public** (anon / publishable) key |
| `ingestWebhookUrl` | n8n webhook that receives the PDF once, after upload |
| `chatWebhookUrl` | n8n webhook that receives each chat message |

Never put a Supabase service-role (secret) key in `config.js`. It runs in the browser, so anything in it is visible to anyone who opens the app.

## Webhook setup (n8n)

- **Ingestion webhook:** receives a `multipart/form-data` POST with the PDF in a field named `data`. It must reply with a success status (200).
- **Chat webhook:** receives a `multipart/form-data` POST with one field, `message` (the question). The file is not sent. The workflow assumes one contract is loaded at a time (a single shared vector store that is rewritten on each upload).
- The chat webhook must reply with JSON in this shape. A reply wrapped as `{ "output": "<that JSON as text>" }` also works.

  ```json
  {
    "response": "The final answer",
    "citation": ["Section 2: the exact clause text"],
    "reasoning": "One or two sentences on how the citations support the answer"
  }
  ```

- In n8n, test URLs (`/webhook-test/`) only work for one call after you click **Execute workflow**. For regular use, activate the workflow and use the `/webhook/` URL.
- Because the page runs in a browser, set each Webhook node's **Options → Allowed Origins (CORS)** so the browser is allowed to call it.

## Supabase setup

Create two tables with row-level security (RLS) turned on:

- `feedback` — `id`, `rating` (1–5), `feedback`, `name`, `email`, `created_at`. Public **insert** only.
- `chat_messages` — `id`, `contract_name`, `question`, `response`, `citation` (text[]), `reasoning`, `created_at`, with an index on `(contract_name, created_at)`. Public **insert** and **select** only.
- A view `chat_history_summary` (security invoker) that returns, per `contract_name`, the question count and the time of the last message. It powers the history list.

The app has no login, so chat history is readable by anyone who has the app's public key, and is keyed by contract file name only. Don't use it for confidential contracts without adding authentication.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page structure, including the Feedback and Chat history dialogs |
| `styles.css` | Layout and styling |
| `app.js` | Upload, preview, ingestion, chat and saving logic |
| `feedback.js` | Feedback form validation and submit |
| `history.js` | Chat history list and conversation view |
| `supabase.js` | Small Supabase REST helper |
| `config.example.js` | Template for your own `config.js` |
