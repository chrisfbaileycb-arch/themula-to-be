# Provenance

Vendored verbatim from https://github.com/expo/skills
(`plugins/expo/skills/expo-data-fetching`, commit 85c7236254db761c3905f9078ce17393f3544ff8, 2026-09-09).
License: MIT, Copyright (c) 2025-present 650 Industries, Inc. (aka Expo).

Found via the curated index at https://github.com/chrisfbaileycb-arch/awesome-agent-skills
(fork of VoltAgent/awesome-agent-skills). Reviewed before vendoring: SKILL.md, both reference
files and agents/openai.yaml contain only Expo networking guidance and code samples.

Why it is here: the Draftbit build exports an Expo app, and this skill prescribes the exact client
pattern Moola expects (public base URL via env, secret in SecureStore, four-state screens, React
Query). To refresh: `npx skills@latest update expo-data-fetching` or re-copy from the source repo.
