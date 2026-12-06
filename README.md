# Workwise Contract Review

A simple web app for reviewing a contract with an AI assistant. Upload a PDF, read it on the left, and ask questions about it in the chat on the right.

Built with plain HTML, CSS and JavaScript. No frameworks, no npm, no build step.

## Key features

- **Two-column layout.** The contract is on the left and the chat is on the right. Each panel scrolls on its own, so you can read while you ask questions.
- **PDF upload and preview.** Click or drag and drop a PDF. It shows in the left panel using your browser's built-in PDF viewer. Non-PDF files are rejected with a clear message.
- **Chat connected to an n8n webhook.** When you press Send, the app sends your uploaded contract and your question to the webhook.
- **Answers with evidence.** Each reply shows the answer, the supporting clauses as citations, and a short explanation of the reasoning. If the contract doesn't contain the answer, the reply says so.
- **Friendly states.** It shows a typing indicator while waiting, suggested starter questions, and an error message if something goes wrong.

## Run it locally

1. Download or clone this repository.
2. Double-click `index.html` to open it in your browser (Chrome, Safari or Firefox).
3. Upload a PDF contract, type a question and press **Send**.

No install is needed.

## Webhook setup

The app talks to an n8n webhook. The address is the `WEBHOOK_URL` line near the top of `app.js`. Replace it with your own webhook address.

- The app sends a `multipart/form-data` POST with two fields: `file` (the PDF) and `message` (the question).
- The webhook must reply with JSON only, in this shape:

  ```json
  {
    "response": "The final answer",
    "citation": ["Section 2: the exact clause text"],
    "reasoning": "One or two sentences on how the citations support the answer"
  }
  ```

- In n8n, test URLs (`/webhook-test/`) only work for one call after you click **Execute workflow**. For regular use, activate the workflow and use the `/webhook/` URL.
- Because the page runs in a browser, set the Webhook node's **Options → Allowed Origins (CORS)** so the browser is allowed to call it.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page structure |
| `styles.css` | Layout and styling |
| `app.js` | Upload, preview, chat and webhook logic |
