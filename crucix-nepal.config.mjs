// Crucix Nepal Configuration — all settings with env var overrides

import './apis/utils/env.mjs'; // Load .env first

export default {
  port: parseInt(process.env.PORT) || 3118,
  publicUrl: process.env.PUBLIC_URL || null,
  refreshIntervalMinutes: parseInt(process.env.REFRESH_INTERVAL_MINUTES) || 15,

  llm: {
    provider: process.env.LLM_PROVIDER || null, // anthropic | openai | gemini | codex | openrouter | minimax | mistral | ollama | grok
    apiKey: process.env.LLM_API_KEY || null,
    model: process.env.LLM_MODEL || null,
    baseUrl: process.env.OLLAMA_BASE_URL || null,
  },

  telegram: {
    botToken: process.env.TELEGRAM_BOT_TOKEN || null,
    chatId: process.env.TELEGRAM_CHAT_ID || null,
    botPollingInterval: parseInt(process.env.TELEGRAM_POLL_INTERVAL) || 5000,
  },

  discord: {
    botToken: process.env.DISCORD_BOT_TOKEN || null,
    channelId: process.env.DISCORD_CHANNEL_ID || null,
    guildId: process.env.DISCORD_GUILD_ID || null,
    webhookUrl: process.env.DISCORD_WEBHOOK_URL || null,
  },

  // Alert thresholds — rule-based engine in server.mjs
  alerts: {
    quakeMagFlash: 5.5,      // FLASH alert at or above this magnitude
    quakeMagPriority: 4.5,   // PRIORITY alert
    aqiFlash: 300,           // hazardous air
    aqiPriority: 200,        // very unhealthy
    floodRatioFlash: 3.0,    // discharge vs GloFAS mean
    floodRatioPriority: 2.0,
    fireCountPriority: 300,  // 48h national FIRMS detections
  },
};
