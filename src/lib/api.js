import axios from "axios";

const BACKEND_URL =
  (typeof process !== "undefined" && process.env?.REACT_APP_BACKEND_URL) ||
  (typeof import.meta !== "undefined" && import.meta.env?.VITE_BACKEND_URL) ||
  "";
export const API = BACKEND_URL ? `${BACKEND_URL}/api` : "/api";

const client = axios.create({ baseURL: API });

export const getAssets = () => client.get("/assets").then((r) => r.data);
export const getMovers = () => client.get("/movers").then((r) => r.data);
export const getModels = () => client.get("/models").then((r) => r.data);
export const getCandles = (symbol, interval, limit = 300) =>
  client.get("/candles", { params: { symbol, interval, limit } }).then((r) => r.data);
export const searchSymbols = (q) =>
  client.get("/search", { params: { q } }).then((r) => r.data);
export const postForecast = (body) => client.post("/forecast", body).then((r) => r.data);
export const postBacktest = (body) => client.post("/backtest", body).then((r) => r.data);
export const getBacktest = (jobId) => client.get(`/backtest/${jobId}`).then((r) => r.data);
export const getBacktestHistory = (symbol) =>
  client.get("/backtest/history", { params: symbol ? { symbol } : {} }).then((r) => r.data);
export const postScan = (body) => client.post("/scan", body).then((r) => r.data);
export const getDigest = () => client.get("/digest/latest").then((r) => r.data);
export const runDigest = () => client.post("/digest/run").then((r) => r.data);

export const analyzeAgents = (body) => client.post("/agents/analyze", body).then((r) => r.data);
export const getBot = () => client.get("/bot").then((r) => r.data);
export const botStart = () => client.post("/bot/start").then((r) => r.data);
export const botStop = () => client.post("/bot/stop").then((r) => r.data);
export const botStep = () => client.post("/bot/step").then((r) => r.data);
export const botReset = (initial) => client.post("/bot/reset", { initial }).then((r) => r.data);
export const getBotTrades = () => client.get("/bot/trades").then((r) => r.data);
export const getExchanges = () => client.get("/exchanges").then((r) => r.data);
export const getConnections = () => client.get("/connections").then((r) => r.data);
export const saveConnection = (exchange, credentials) =>
  client.post("/connections", { exchange, credentials }).then((r) => r.data);
export const deleteConnection = (exchange) =>
  client.delete(`/connections/${exchange}`).then((r) => r.data);
export const testConnection = (exchange) =>
  client.post(`/connections/${exchange}/test`).then((r) => r.data);
export const setManualBrokerMode = (enabled = true) =>
  client.post("/connections/manual", { enabled }).then((r) => r.data);
export const setBotMode = (mode, exchange) =>
  client.post("/bot/mode", { mode, exchange }).then((r) => r.data);
export const setKillSwitch = (enabled, pct) =>
  client.post("/bot/killswitch", { enabled, pct }).then((r) => r.data);
export const getDiscord = () => client.get("/discord").then((r) => r.data);
export const saveDiscord = (body) => client.post("/discord", body).then((r) => r.data);
export const deleteDiscord = () => client.delete("/discord").then((r) => r.data);
export const testDiscord = () => client.post("/discord/test").then((r) => r.data);
export const getWatchlist = () => client.get("/watchlist").then((r) => r.data);
export const addWatch = (symbol, name) =>
  client.post("/watchlist", { symbol, name }).then((r) => r.data);
export const removeWatch = (symbol) =>
  client.delete(`/watchlist/${symbol}`).then((r) => r.data);

// Subscription, Metered API Spend & Renewal-Aware Upgrade
export const getBilling = () => client.get("/billing").then((r) => r.data);
export const buyTopUpPack = () => client.post("/billing/topup").then((r) => r.data);
export const upgradePlan = (plan, effective = "now") =>
  client.post("/billing/upgrade", { plan, effective }).then((r) => r.data);
export const simulateBillingState = (body) =>
  client.post("/billing/simulate", body).then((r) => r.data);

// Staged Trade Drafts (Mode 1: Draft & Verify) & Daily Schedule Stub (Mode 2)
export const getDrafts = () => client.get("/drafts").then((r) => r.data);
export const confirmDraft = (id, body) =>
  client.post(`/drafts/${id}/confirm`, body).then((r) => r.data);
export const dismissDraft = (id) =>
  client.post(`/drafts/${id}/dismiss`).then((r) => r.data);
export const getExecutionSchedule = () =>
  client.get("/execution/schedule").then((r) => r.data);
