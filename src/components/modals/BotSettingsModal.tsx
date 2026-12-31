import React, { useState } from 'react';
import { botService, GeminiModelInfo } from '../../services/botService';

const DEFAULT_PRESET_MODELS: GeminiModelInfo[] = [
  { id: 'gemini-3-flash-preview', displayName: 'Gemini 3 Flash Preview (Recommended & Latest)' },
  { id: 'gemini-3.7-flash', displayName: 'Gemini 3.7 Flash' },
  { id: 'gemini-2.5-flash', displayName: 'Gemini 2.5 Flash' },
  { id: 'gemini-2.0-flash', displayName: 'Gemini 2.0 Flash' },
  { id: 'gemini-2.5-pro', displayName: 'Gemini 2.5 Pro (High intelligence)' },
  { id: 'gemini-2.0-pro-exp', displayName: 'Gemini 2.0 Pro Experimental' }
];

interface BotSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  apiKey: string;
  onSaveApiKey: (key: string) => void;
  model: string;
  onSaveModel: (model: string) => void;
}

export const BotSettingsModal: React.FC<BotSettingsModalProps> = ({
  isOpen,
  onClose,
  apiKey,
  onSaveApiKey,
  model,
  onSaveModel
}) => {
  const [keyInput, setKeyInput] = useState(apiKey);
  const isInitialCustom = model && !DEFAULT_PRESET_MODELS.some((m) => m.id === model);
  const [selectedModel, setSelectedModel] = useState<string>(
    isInitialCustom ? 'custom' : model || 'gemini-3-flash-preview'
  );
  const [customModel, setCustomModel] = useState<string>(isInitialCustom ? model : '');
  const [availableModels, setAvailableModels] = useState<GeminiModelInfo[]>(DEFAULT_PRESET_MODELS);
  const [loadingModels, setLoadingModels] = useState<boolean>(false);
  const [fetchStatus, setFetchStatus] = useState<string>('');
  const [testStatus, setTestStatus] = useState<string>('');

  if (!isOpen) return null;

  const handleFetchModels = async () => {
    if (!keyInput.trim()) {
      setFetchStatus('⚠️ Please enter an API key first to query models.');
      return;
    }
    setLoadingModels(true);
    setFetchStatus('Querying available models from Google Gemini API...');
    try {
      const models = await botService.fetchAvailableGeminiModels(keyInput.trim());
      if (models.length === 0) {
        setFetchStatus('No text-generation models found for this API key.');
      } else {
        setAvailableModels(models);
        setFetchStatus(`✅ Found ${models.length} available models for your API key.`);
        const exists = models.some((m) => m.id === selectedModel);
        if (!exists && selectedModel !== 'custom') {
          const preferred =
            models.find((m) => m.id.includes('2.5-flash') || m.id.includes('2.0-flash')) ||
            models[0];
          setSelectedModel(preferred.id);
        }
      }
    } catch (err: any) {
      setFetchStatus(`❌ Failed to fetch models: ${err.message || 'Network error'}`);
    } finally {
      setLoadingModels(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const finalModel =
      selectedModel === 'custom'
        ? customModel.trim() || 'gemini-2.5-flash'
        : selectedModel || 'gemini-2.5-flash';
    onSaveApiKey(keyInput.trim());
    onSaveModel(finalModel);
    onClose();
  };

  const handleTest = async () => {
    if (!keyInput.trim()) {
      setTestStatus('Please enter an API key first.');
      return;
    }
    const modelToUse =
      (selectedModel === 'custom' ? customModel.trim() : selectedModel) || 'gemini-2.5-flash';
    const formattedModel = modelToUse.startsWith('models/') ? modelToUse : `models/${modelToUse}`;

    setTestStatus(`Testing connection with ${modelToUse}...`);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/${formattedModel}:generateContent?key=${encodeURIComponent(
        keyInput.trim()
      )}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: 'Respond with: {"status": "ok"}' }] }],
          generationConfig: { response_mime_type: 'application/json' }
        }),
        signal: controller.signal
      });

      clearTimeout(timeoutId);

      if (res.ok) {
        setTestStatus(`✅ Success! Model '${modelToUse}' is active and working.`);
      } else {
        const err = await res.text().catch(() => '');
        setTestStatus(`❌ API Error (${res.status}): ${err.slice(0, 100)}`);
      }
    } catch (err: any) {
      clearTimeout(timeoutId);
      if (err.name === 'AbortError') {
        setTestStatus('❌ Request timed out after 10 seconds.');
      } else {
        setTestStatus('❌ Network error reaching Google Gemini API.');
      }
    }
  };

  return (
    <div
      className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="bg-slate-900 border border-slate-700 rounded-3xl p-6 md:p-8 flex flex-col max-w-lg w-full shadow-2xl max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
          <div className="flex items-center gap-2">
            <span className="text-2xl">🤖</span>
            <h3 className="text-lg font-bold text-white">AI & Bot Settings</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white text-lg font-bold"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSave} className="flex flex-col gap-4">
          {/* API Key */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Google Gemini API Key (Optional)
            </label>
            <input
              type="password"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="AIzaSy..."
              className="w-full bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded-xl px-4 py-2.5 text-sm font-mono text-white outline-none transition"
            />
            <p className="text-[11px] text-slate-400 mt-1.5">
              Used when <strong>🤖 Gemini Bot</strong> plays. Get a 100% free API key at{' '}
              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noreferrer"
                className="text-indigo-400 underline hover:text-indigo-300"
              >
                Google AI Studio
              </a>{' '}
              (no credit card required).
            </p>
          </div>

          {/* Model Selection */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                Gemini Model
              </label>
              <button
                type="button"
                onClick={handleFetchModels}
                disabled={loadingModels}
                className="text-[11px] font-semibold text-indigo-400 hover:text-indigo-300 disabled:opacity-50 transition flex items-center gap-1"
              >
                {loadingModels ? '🔄 Fetching...' : '🔄 Query Available Models'}
              </button>
            </div>

            <select
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded-xl px-4 py-2.5 text-sm text-white outline-none transition"
            >
              {availableModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.displayName || m.id}
                </option>
              ))}
              <option value="custom">✏️ Custom Model ID...</option>
            </select>

            {selectedModel === 'custom' && (
              <div className="mt-2">
                <input
                  type="text"
                  value={customModel}
                  onChange={(e) => setCustomModel(e.target.value)}
                  placeholder="e.g. gemini-2.5-flash or models/gemini-2.0-flash"
                  className="w-full bg-slate-950 border border-slate-700 focus:border-indigo-500 rounded-xl px-4 py-2 text-xs font-mono text-white outline-none transition"
                />
              </div>
            )}

            {fetchStatus && (
              <p className="text-[11px] text-slate-400 mt-1.5 bg-slate-950/60 p-2 rounded-lg border border-slate-800">
                {fetchStatus}
              </p>
            )}
          </div>

          {/* Privacy Note */}
          <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300 flex flex-col gap-1.5">
            <span className="font-bold text-indigo-400 flex items-center gap-1.5">
              🔒 Privacy & Secret Safety:
            </span>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Your API key is stored <strong>only in your browser’s local storage</strong>. It is
              never shared with other players or transmitted across WebRTC.
            </p>
          </div>

          {/* Chaos Bot Note */}
          <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300 flex flex-col gap-1">
            <span className="font-bold text-amber-400 flex items-center gap-1.5">
              🎲 Chaos Bot ("Rando"):
            </span>
            <p className="text-[11px] text-slate-400">
              No API key? No problem! You can add <strong>Chaos Bot</strong> anytime. It plays on
              pure blind luck with hilarious deadpan excuses.
            </p>
          </div>

          {/* Test Status Feedback */}
          {testStatus && (
            <div className="text-xs p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-center">
              {testStatus}
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={handleTest}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition"
            >
              Test Model
            </button>
            <div className="flex-1"></div>
            <button
              type="button"
              onClick={() => {
                setKeyInput('');
                onSaveApiKey('');
                setSelectedModel('gemini-3-flash-preview');
                setCustomModel('');
                onSaveModel('gemini-3-flash-preview');
                setTestStatus('API key cleared and model reset to gemini-3-flash-preview.');
              }}
              className="px-3 py-2.5 rounded-xl text-xs text-rose-400 hover:bg-rose-950/40 transition"
            >
              Clear
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md transition"
            >
              Save Settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
