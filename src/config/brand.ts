/**
 * Display branding only — safe to change anytime for a rebrand
 * without breaking active rooms, URLs, or saved browser settings.
 */
export const BRAND = {
  name: 'Simkus Games',
  wordmark: 'SIMKUS GAMES',
  pageTitle: 'Simkus Games — Party Boardgames',
  tagline: 'Spectrum • Cipher • Pass the Picture • P2P Tabletop',
  suiteLabel: 'Party Game Suite'
} as const;

/**
 * Brand-neutral functional & protocol identifiers.
 * Keep these decoupled from BRAND so renaming the site never breaks
 * PeerJS room discovery or wipes localStorage preferences.
 */
export const APP_PROTOCOL = {
  version: '0.9.8',
  commit: typeof __APP_COMMIT__ !== 'undefined' ? __APP_COMMIT__ : 'dev',
  peerRoomPrefix: 'party-games-',
  storageKeys: {
    geminiApiKey: 'bw_gemini_api_key',
    geminiModel: 'bw_gemini_model',
    geminiCreativeModel: 'bw_gemini_creative_model',
    geminiThinkingLevel: 'bw_gemini_thinking_level',
    playerName: 'bw_name',
    playerAvatar: 'bw_avatar',
    playerColor: 'bw_color',
    clientId: 'bw_client_id',
    cipherTheme: 'bw_cipher_theme',
    savedStrategyBots: 'bw_saved_strategy_bots',
    savedBotProfiles: 'bw_saved_bot_profiles',
    traceConsent: 'bw_trace_consent',
    roomCollectTraces: 'bw_room_collect_traces',
    humanTraces: 'bw_human_traces'
  }
} as const;
