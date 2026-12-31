import React, { useState } from 'react';
import { Bot, Dices, Lock, RefreshCw, X } from 'lucide-react';
import { botService, GeminiModelInfo } from '../../services/botService';
import {
  DEFAULT_GEMINI_MODEL,
  GEMINI_MODEL_PRESETS,
  ThinkingPreference
} from '../../services/geminiPresets';

const DEFAULT_PRESET_MODELS: GeminiModelInfo[] = GEMINI_MODEL_PRESETS.map((m) => ({
  id: m.id,
  displayName: m.displayName
}));

interface BotSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  apiKey: string;
  onSaveApiKey: (key: string) => void;
  model: string;
  onSaveModel: (model: string) => void;
  creativeModel: string;
  onSaveCreativeModel: (model: string) => void;
  thinkingLevel: ThinkingPreference;
  onSaveThinkingLevel: (level: ThinkingPreference) => void;
}

export const BotSettingsModal: React.FC<BotSettingsModalProps> = ({
  isOpen,
  onClose,
  apiKey,
  onSaveApiKey,
  model,
  onSaveModel,
  creativeModel,
  onSaveCreativeModel,
  thinkingLevel,
  onSaveThinkingLevel
}) => {
  const [keyInput, setKeyInput] = useState(apiKey);
  const isInitialCustom = model && !DEFAULT_PRESET_MODELS.some((m) => m.id === model);
  const [selectedModel, setSelectedModel] = useState<string>(
    isInitialCustom ? 'custom' : model || DEFAULT_GEMINI_MODEL
  );
  const [customModel, setCustomModel] = useState<string>(isInitialCustom ? model : '');
  const [selectedCreativeModel, setSelectedCreativeModel] = useState<string>(
    creativeModel || ''
  );
  const [selectedThinking, setSelectedThinking] = useState<ThinkingPreference>(
    thinkingLevel || 'auto'
  );
  const [availableModels, setAvailableModels] = useState<GeminiModelInfo[]>(DEFAULT_PRESET_MODELS);
  const [loadingModels, setLoadingModels] = useState<boolean>(false);
  const [fetchStatus, setFetchStatus] = useState<string>('');
  const [testStatus, setTestStatus] = useState<string>('');

  if (!isOpen) return null;

  const handleFetchModels = async () => {
    if (!keyInput.trim()) {
      setFetchStatus('Please enter an API key first to query models.');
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
        setFetchStatus(`Found ${models.length} available models for your API key.`);
        const exists = models.some((m) => m.id === selectedModel);
        if (!exists && selectedModel !== 'custom') {
          const preferred =
            models.find((m) => m.id.includes('2.5-flash') || m.id.includes('2.0-flash')) ||
            models[0];
          setSelectedModel(preferred.id);
        }
      }
    } catch (err: any) {
      setFetchStatus(`Failed to fetch models: ${err.message || 'Network error'}`);
    } finally {
      setLoadingModels(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const finalModel =
      selectedModel === 'custom'
        ? customModel.trim() || DEFAULT_GEMINI_MODEL
        : selectedModel || DEFAULT_GEMINI_MODEL;
    onSaveApiKey(keyInput.trim());
    onSaveModel(finalModel);
    onSaveCreativeModel(selectedCreativeModel.trim());
    onSaveThinkingLevel(selectedThinking);
    onClose();
  };

  const handleTest = async () => {
    if (!keyInput.trim()) {
      setTestStatus('Please enter an API key first.');
      return;
    }
    const modelToUse =
      (selectedModel === 'custom' ? customModel.trim() : selectedModel) || 'gemini-4-hydrogen';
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
        setTestStatus(`Success: Model '${modelToUse}' is active and responding.`);
      } else {
        const err = await res.text().catch(() => '');
        setTestStatus(`API Error (${res.status}): ${err.slice(0, 100)}`);
      }
    } catch (err: any) {
      clearTimeout(timeoutId);
      if (err.name === 'AbortError') {
        setTestStatus('Request timed out after 10 seconds.');
      } else {
        setTestStatus('Network error reaching Google Gemini API.');
      }
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="card-print-lg bg-[#faf6ec] p-6 md:p-7 flex flex-col max-w-lg w-full max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b-2 border-dashed border-[#c9bfa9] pb-3 mb-4">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded bg-[#2b5b6c] text-[#faf6ec] border-2 border-[#1f2022] flex items-center justify-center">
              <Bot className="w-4 h-4" />
            </span>
            <h3 className="font-display text-3xl font-extrabold uppercase tracking-wider text-[#1f2022]">
              AI &amp; Bot Settings
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded border-2 border-transparent hover:border-[#1f2022] text-[#5b564b] hover:text-[#1f2022] transition"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="flex flex-col gap-4">
          <div>
            <label className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#5b564b] mb-1.5">
              Google Gemini API Key (Optional)
            </label>
            <input
              type="password"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="AIzaSy..."
              className="input-print w-full px-3.5 py-2.5 text-sm font-mono"
            />
            <p className="font-mono text-[10px] text-[#5b564b] mt-1.5">
              Used when <strong>Gemini Bot</strong> plays. Free key available at{' '}
              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noreferrer"
                className="text-[#2b5b6c] underline font-bold"
              >
                Google AI Studio
              </a>
              .
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#5b564b]">
                Default / Guessing Model
              </label>
              <button
                type="button"
                onClick={handleFetchModels}
                disabled={loadingModels}
                className="font-mono text-[10px] font-bold uppercase text-[#2b5b6c] hover:underline disabled:opacity-50 inline-flex items-center gap-1"
              >
                <RefreshCw className={`w-3 h-3 ${loadingModels ? 'animate-spin' : ''}`} />
                <span>{loadingModels ? 'Fetching...' : 'Query Models'}</span>
              </button>
            </div>

            <select
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              className="input-print w-full px-3.5 py-2.5 text-sm font-medium"
            >
              {availableModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.displayName || m.id}
                </option>
              ))}
              <option value="custom">Custom Model ID...</option>
            </select>

            {selectedModel === 'custom' && (
              <input
                type="text"
                value={customModel}
                onChange={(e) => setCustomModel(e.target.value)}
                placeholder="e.g. gemini-4-hydrogen"
                className="input-print w-full mt-2 px-3.5 py-2 text-xs font-mono"
              />
            )}

            {fetchStatus && (
              <p className="font-mono text-[11px] text-[#3d3a33] mt-1.5 bg-[#ede5d4] p-2 rounded border border-[#b8ae99]">
                {fetchStatus}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#5b564b] mb-1">
                Clue, Drawing &amp; Vision Override
              </label>
              <select
                value={selectedCreativeModel}
                onChange={(e) => setSelectedCreativeModel(e.target.value)}
                className="input-print w-full px-3 py-2 text-xs font-medium"
              >
                <option value="">Same as default</option>
                {availableModels
                  .filter((m) => !m.id.toLowerCase().includes('decision'))
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.displayName || m.id}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#5b564b] mb-1">
                Thinking Level
              </label>
              <select
                value={selectedThinking}
                onChange={(e) => setSelectedThinking(e.target.value as ThinkingPreference)}
                className="input-print w-full px-3 py-2 text-xs font-medium"
              >
                <option value="auto">Auto (Low on heavy, Med on fast)</option>
                <option value="OFF">Off (Fastest)</option>
                <option value="MINIMAL">Minimal</option>
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
              </select>
            </div>
          </div>
          <p className="font-mono text-[10px] text-[#5b564b] -mt-2">
            Timeouts automatically retry with a lower thinking level before falling back.
          </p>

          <div className="p-3 rounded bg-[#ede5d4] border-[1.5px] border-[#b8ae99] flex flex-col gap-1">
            <span className="font-mono text-[11px] font-bold text-[#1f2022] inline-flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-[#2b5b6c]" />
              Secret Safety
            </span>
            <p className="font-mono text-[10px] text-[#5b564b] leading-relaxed">
              Stored <strong>only in your browser&rsquo;s localStorage</strong>. Never sent to other
              players or transmitted over WebRTC.
            </p>
          </div>

          <div className="p-3 rounded bg-[#fceae7] border-[1.5px] border-[#c83e2b]/50 flex flex-col gap-1">
            <span className="font-mono text-[11px] font-bold text-[#8d2416] inline-flex items-center gap-1.5">
              <Dices className="w-3.5 h-3.5" />
              Chaos Bot (&ldquo;Guess Goblin&rdquo;)
            </span>
            <p className="font-mono text-[10px] text-[#6d322a]">
              No key needed — plays purely on luck with deadpan excuses.
            </p>
          </div>

          {testStatus && (
            <div className="font-mono text-[11px] p-2.5 rounded bg-[#fffdf8] border-[1.5px] border-[#1f2022] text-center">
              {testStatus}
            </div>
          )}

          <div className="flex items-center gap-2 pt-3 border-t-2 border-dashed border-[#c9bfa9]">
            <button
              type="button"
              onClick={handleTest}
              className="btn-stamp px-3.5 py-2 bg-[#ede5d4] text-[#1f2022] text-sm"
            >
              Test Model
            </button>
            <div className="flex-1" />
            <button
              type="button"
              onClick={() => {
                setKeyInput('');
                onSaveApiKey('');
                setSelectedModel(DEFAULT_GEMINI_MODEL);
                setCustomModel('');
                setSelectedCreativeModel('');
                setSelectedThinking('auto');
                onSaveModel(DEFAULT_GEMINI_MODEL);
                onSaveCreativeModel('');
                onSaveThinkingLevel('auto');
                setTestStatus(`API key cleared and model reset to ${DEFAULT_GEMINI_MODEL}.`);
              }}
              className="font-mono text-xs font-bold uppercase text-[#c83e2b] px-2.5 py-2 hover:bg-[#fceae7] rounded transition"
            >
              Clear
            </button>
            <button
              type="submit"
              className="btn-stamp px-5 py-2 bg-[#d9a441] text-[#1f2022] text-base"
            >
              Save Settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
