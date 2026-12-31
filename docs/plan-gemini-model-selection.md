# Brainstorm & Plan: Dynamic Gemini Model Querying & Selection

## 1. Goal
1. Allow the user/host to dynamically query and select from the active models available on their Google Gemini API key.
2. Replace hardcoded legacy model names (`gemini-1.5-flash`) with dynamic model selection, defaulting to modern flash models (`gemini-2.5-flash` / `gemini-2.0-flash`) or whatever models are active on their free tier.
3. Allow manual model ID override (write-in).

## 2. Technical Solution
### Gemini Models API Query:
- Endpoint: `GET https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`
- Filter: Models where `supportedGenerationMethods` includes `"generateContent"`.
- Strip `models/` prefix for display, or support full paths seamlessly.
- Timeout & Retries: 10s timeout via `AbortController` (Rule 3).

### State & Storage:
- Store chosen model in `localStorage` as `bw_gemini_model`.
- Pass `model` dynamically to `botService.generateSpectrumGuess(...)` and `generateSpectrumClue(...)`.
- The URL format in `botService.ts`:
  `https://generativelanguage.googleapis.com/v1beta/${modelId.startsWith('models/') ? modelId : 'models/' + modelId}:generateContent?key=${apiKey}`

### UI / Modal Controls:
- In `BotSettingsModal.tsx`:
  - Show a "Fetch Available Models 🔄" button next to the API key.
  - Dropdown populated with discovered models (e.g. `Gemini 2.5 Flash`, `Gemini 2.0 Flash`, `Gemini 2.5 Pro`, etc.).
  - Custom model input field for entering any specific or experimental model name.

## 3. Verification Plan
- Unit tests:
  - Verify model URL formatting in `botService.ts`.
  - Verify parsing of Gemini `/v1beta/models` response.
- Build check: `npm run build`.
- Test suite: `npm test`.
