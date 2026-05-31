import { useState, useRef, useEffect } from "react";

const API_URL = "https://api.anthropic.com/v1/messages";

async function callClaude(messages, systemPrompt) {
  const res = await fetch(API_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1000,
      system: systemPrompt,
      messages,
    }),
  });
  if (!res.ok) throw new Error(`API error ${res.status}`);
  const data = await res.json();
  return data.content.map((b) => b.text || "").join("");
}

function parseStyle(raw) {
  try {
    const clean = raw.replace(/```json|```/g, "").trim();
    return JSON.parse(clean);
  } catch {
    return null;
  }
}

function formatMessage(text) {
  const lines = text.split("\n");
  const out = [];
  let key = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed) { out.push(<br key={key++} />); continue; }

    if (trimmed.startsWith("### ") || trimmed.startsWith("## ")) {
      out.push(<div key={key++} style={{ fontFamily: "'Syne',sans-serif", fontWeight: 700, fontSize: 14, color: "#ffb347", marginTop: 14, marginBottom: 6 }}>{trimmed.replace(/^#{2,3}\s/, "")}</div>);
    } else if (trimmed.match(/^[-•]\s/)) {
      out.push(<div key={key++} style={{ paddingLeft: 16, marginBottom: 3 }}>• {trimmed.replace(/^[-•]\s/, "")}</div>);
    } else if (trimmed.match(/^\d+\.\s/)) {
      out.push(<div key={key++} style={{ paddingLeft: 16, marginBottom: 3 }}>{trimmed}</div>);
    } else if (trimmed.match(/^\*\*(.+)\*\*$/)) {
      out.push(<div key={key++} style={{ fontWeight: 600, marginBottom: 4 }}>{trimmed.replace(/\*\*/g, "")}</div>);
    } else {
      const withBold = trimmed.replace(/\*\*(.+?)\*\*/g, "%%BOLD%%$1%%ENDBOLD%%");
      const parts = withBold.split(/(%%BOLD%%.*?%%ENDBOLD%%)/g).map((p, pi) => {
        if (p.startsWith("%%BOLD%%")) return <strong key={pi}>{p.replace(/%%BOLD%%|%%ENDBOLD%%/g, "")}</strong>;
        return p;
      });
      out.push(<p key={key++} style={{ marginBottom: 6, lineHeight: 1.7 }}>{parts}</p>);
    }
  }
  return out;
}

const QUICK_PROMPTS = [
  { icon: "📝", label: "YouTube script (60s)", text: "Write a 60-second YouTube video script in the same style as my reference video" },
  { icon: "📱", label: "TikTok concept", text: "Create a TikTok video concept with hooks, transitions, and captions matching my reference style" },
  { icon: "🛍️", label: "Product ad script", text: "Write a product ad video script using the same energy and style as my reference" },
  { icon: "🎥", label: "Shot list & storyboard", text: "Describe a detailed shot list and storyboard that replicates my reference video style" },
  { icon: "🎵", label: "Music & color grade", text: "What music, color grade, and editing style would match my reference video?" },
];

const WELCOME_CHIPS = [
  "How does style analysis work?",
  "Write a viral TikTok script about productivity",
  "Write a cinematic YouTube intro script with dramatic pacing",
  "Give me a complete video production brief for a travel vlog",
];

export default function FrameForge() {
  const [messages, setMessages] = useState([]);
  const [history, setHistory] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [videoFile, setVideoFile] = useState(null);
  const [styleProfile, setStyleProfile] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function handleVideoUpload(file) {
    if (!file || !file.type.startsWith("video/")) return;
    setVideoFile(file);
    setStyleProfile(null);
    addAiMessage(null, true); // typing

    const systemPrompt = `You are a video style analyst. Given a video filename, infer its likely style and return ONLY a JSON object with: styleDescription (string), tags (string[]), pacing ("slow"|"medium"|"fast"), tone (string), editingStyle (string), colorPalette (string), audienceVibe (string). No markdown, no extra text.`;
    const userMsg = `Analyze style of: "${file.name}" (${(file.size / 1024 / 1024).toFixed(1)}MB, ${file.type})`;

    try {
      const raw = await callClaude([{ role: "user", content: userMsg }], systemPrompt);
      const profile = parseStyle(raw);
      setStyleProfile(profile);

      const desc = profile
        ? `📹 Analyzed **${file.name}**.\n\n**Style:** ${profile.styleDescription}\n\n**Editing:** ${profile.editingStyle}\n**Color:** ${profile.colorPalette}\n**Pacing:** ${profile.pacing}\n**Tone:** ${profile.tone}\n\nNow ask me to write scripts, shot lists, or concepts — I'll match this exact style.`
        : `📹 Got your video **${file.name}**! I'll use it as the style reference. Ask me to write scripts, storyboards, or concepts.`;

      replaceTyping(desc);
    } catch {
      setVideoFile(null);
      replaceTyping("❌ Couldn't analyze the video. Please try again.");
    }
  }

  function addAiMessage(text, isTyping = false) {
    setMessages((prev) => [...prev, { role: "ai", text, isTyping }]);
  }

  function replaceTyping(text) {
    setMessages((prev) => {
      const copy = [...prev];
      const idx = copy.findLastIndex((m) => m.isTyping);
      if (idx !== -1) copy[idx] = { role: "ai", text, isTyping: false };
      else copy.push({ role: "ai", text, isTyping: false });
      return copy;
    });
  }

  async function sendMessage(text) {
    const msg = (text || input).trim();
    if (!msg || loading) return;
    setInput("");

    setMessages((prev) => [...prev, { role: "user", text: msg }]);
    const newHistory = [...history, { role: "user", content: msg }];
    setHistory(newHistory);
    setLoading(true);
    addAiMessage(null, true);

    const styleCtx = styleProfile
      ? `\n\nREFERENCE VIDEO STYLE PROFILE:\n${JSON.stringify(styleProfile, null, 2)}\n\nAll video content you create must match this style profile precisely.`
      : "";

    const system = `You are FrameForge, an elite video content strategist and scriptwriter. You specialize in writing compelling video scripts (YouTube, TikTok, Instagram Reels, ads), crafting shot lists, developing video concepts, and matching video styles. Be specific, creative, and professional. Use markdown headers and bullet points for structure.${styleCtx}`;

    try {
      const reply = await callClaude(newHistory, system);
      replaceTyping(reply);
      setHistory([...newHistory, { role: "assistant", content: reply }]);
    } catch (e) {
      replaceTyping("❌ Something went wrong. Please try again.");
    }
    setLoading(false);
  }

  function handleKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  }

  const showWelcome = messages.length === 0;

  const s = {
    root: { display: "flex", flexDirection: "column", height: "100vh", background: "#0a0a0f", color: "#e8e8f0", fontFamily: "'DM Mono', monospace", fontSize: 13 },
    header: { padding: "16px 24px", borderBottom: "1px solid #2a2a3a", background: "#111118", display: "flex", alignItems: "center", gap: 12, flexShrink: 0 },
    logo: { width: 32, height: 32, background: "linear-gradient(135deg,#ff5c35,#ffb347)", borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 15 },
    logoText: { fontFamily: "'Syne',sans-serif", fontWeight: 800, fontSize: 17, letterSpacing: -0.5 },
    styleBanner: { background: "rgba(255,92,53,0.09)", borderBottom: "1px solid rgba(255,92,53,0.22)", padding: "7px 24px", fontSize: 11, color: "#ff5c35", display: "flex", alignItems: "center", gap: 8 },
    main: { display: "flex", flex: 1, overflow: "hidden" },
    sidebar: { width: 260, borderRight: "1px solid #2a2a3a", background: "#111118", display: "flex", flexDirection: "column", padding: 16, gap: 14, overflowY: "auto", flexShrink: 0 },
    sideTitle: { fontFamily: "'Syne',sans-serif", fontSize: 10, fontWeight: 700, letterSpacing: 2, textTransform: "uppercase", color: "#7070a0", marginBottom: 4 },
    uploadZone: { border: `1.5px dashed ${dragOver ? "#ff5c35" : "#2a2a3a"}`, borderRadius: 12, padding: "22px 14px", textAlign: "center", cursor: "pointer", background: dragOver ? "rgba(255,92,53,0.06)" : "transparent", transition: "all 0.2s", position: "relative" },
    chatArea: { flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" },
    messages: { flex: 1, overflowY: "auto", padding: "24px 28px", display: "flex", flexDirection: "column", gap: 18 },
    bubble: (role) => ({ background: role === "ai" ? "#16161f" : "#1e1e2e", border: "1px solid #2a2a3a", borderRadius: 14, borderTopLeftRadius: role === "ai" ? 4 : 14, borderTopRightRadius: role === "user" ? 4 : 14, padding: "12px 16px", maxWidth: 680, fontSize: 13, lineHeight: 1.7 }),
    inputBar: { borderTop: "1px solid #2a2a3a", padding: "14px 20px", background: "#111118", display: "flex", gap: 10, alignItems: "flex-end", flexShrink: 0 },
    inputWrap: { flex: 1, background: "#1a1a24", border: "1px solid #2a2a3a", borderRadius: 12, padding: "10px 14px", display: "flex", alignItems: "flex-end", gap: 8 },
    sendBtn: { width: 40, height: 40, borderRadius: 10, background: loading ? "#333" : "linear-gradient(135deg,#ff5c35,#ffb347)", border: "none", cursor: loading ? "not-allowed" : "pointer", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18, flexShrink: 0, color: "#fff" },
    quickBtn: { background: "#1a1a24", border: "1px solid #2a2a3a", borderRadius: 8, padding: "8px 11px", fontFamily: "'DM Mono',monospace", fontSize: 11, color: "#e8e8f0", cursor: "pointer", textAlign: "left", lineHeight: 1.4, width: "100%" },
    tag: (accent) => ({ display: "inline-block", background: accent ? "rgba(255,92,53,0.1)" : "#1a1a24", border: `1px solid ${accent ? "#ff5c35" : "#2a2a3a"}`, borderRadius: 20, padding: "3px 9px", fontSize: 10, color: accent ? "#ff5c35" : "#e8e8f0", margin: "2px 2px", fontFamily: "'DM Mono',monospace" }),
  };

  return (
    <div style={s.root}>
      {/* Google Fonts */}
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Syne:wght@400;600;700;800&family=DM+Mono:wght@400;500&display=swap" />

      {/* Header */}
      <div style={s.header}>
        <div style={s.logo}>🎬</div>
        <div style={s.logoText}>Frame<span style={{ color: "#ff5c35" }}>Forge</span></div>
        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 7, fontSize: 11, color: "#7070a0" }}>
          <span style={{ width: 7, height: 7, borderRadius: "50%", background: "#4caf84", boxShadow: "0 0 6px #4caf84", display: "inline-block" }} />
          AI Active
        </div>
      </div>

      {/* Style banner */}
      {styleProfile && (
        <div style={s.styleBanner}>
          🎨 Style locked from: <strong>{videoFile?.name.replace(/\.[^.]+$/, "")}</strong> — all videos will match this aesthetic
        </div>
      )}

      <div style={s.main}>
        {/* Sidebar */}
        <div style={s.sidebar}>
          <div>
            <div style={s.sideTitle}>Upload Reference</div>
            {!videoFile ? (
              <div
                style={s.uploadZone}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files[0]; if (f?.type.startsWith("video/")) handleVideoUpload(f); }}
                onClick={() => fileInputRef.current?.click()}
              >
                <input ref={fileInputRef} type="file" accept="video/*" style={{ display: "none" }} onChange={(e) => { if (e.target.files[0]) handleVideoUpload(e.target.files[0]); }} />
                <div style={{ fontSize: 28, marginBottom: 8 }}>📹</div>
                <div style={{ fontSize: 11, color: "#7070a0", lineHeight: 1.5 }}>
                  <strong style={{ color: "#ff5c35", display: "block", fontFamily: "'Syne',sans-serif", fontSize: 12, marginBottom: 3 }}>Drop a video here</strong>
                  AI extracts style, pacing, tone & aesthetic
                </div>
              </div>
            ) : (
              <div style={{ border: "1px solid #2a2a3a", borderRadius: 10, overflow: "hidden" }}>
                <div style={{ background: "#1a1a24", padding: "12px 14px", fontSize: 11, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <span style={{ color: "#e8e8f0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 170 }}>📹 {videoFile.name}</span>
                  <button onClick={() => { setVideoFile(null); setStyleProfile(null); }} style={{ background: "none", border: "none", color: "#7070a0", cursor: "pointer", fontSize: 14 }}>✕</button>
                </div>
                {styleProfile && (
                  <div style={{ padding: "10px 12px" }}>
                    {styleProfile.tags?.map((t, i) => <span key={i} style={s.tag(i < 3)}>{t}</span>)}
                  </div>
                )}
              </div>
            )}
          </div>

          <div>
            <div style={{ ...s.sideTitle, marginBottom: 10 }}>Quick Prompts</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {QUICK_PROMPTS.map((q) => (
                <button key={q.label} style={s.quickBtn} onClick={() => sendMessage(q.text)}>
                  {q.icon} {q.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Chat */}
        <div style={s.chatArea}>
          <div style={s.messages}>
            {showWelcome && (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", flex: 1, textAlign: "center", padding: 40, gap: 12, minHeight: 300 }}>
                <div style={{ fontSize: 48, marginBottom: 8 }}>🎬</div>
                <div style={{ fontFamily: "'Syne',sans-serif", fontSize: 24, fontWeight: 800 }}>Video Style AI</div>
                <p style={{ color: "#7070a0", fontSize: 13, maxWidth: 380, lineHeight: 1.7 }}>Upload a reference video and I'll analyze its style — then help you create new videos that match it perfectly.</p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center", marginTop: 8 }}>
                  {WELCOME_CHIPS.map((c) => (
                    <button key={c} onClick={() => sendMessage(c)} style={{ background: "#1a1a24", border: "1px solid #2a2a3a", borderRadius: 20, padding: "7px 14px", fontSize: 11, cursor: "pointer", color: "#e8e8f0", fontFamily: "'DM Mono',monospace" }}>{c}</button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m, i) => (
              <div key={i} style={{ display: "flex", gap: 12, flexDirection: m.role === "user" ? "row-reverse" : "row", alignSelf: m.role === "user" ? "flex-end" : "flex-start" }}>
                <div style={{ width: 30, height: 30, borderRadius: 8, background: m.role === "ai" ? "linear-gradient(135deg,#ff5c35,#ffb347)" : "#1a1a24", border: m.role === "user" ? "1px solid #2a2a3a" : "none", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, flexShrink: 0, marginTop: 2 }}>
                  {m.role === "ai" ? "🎬" : "👤"}
                </div>
                <div style={s.bubble(m.role)}>
                  {m.isTyping ? (
                    <div style={{ display: "flex", gap: 4, padding: "4px 2px" }}>
                      {[0, 0.2, 0.4].map((d, i) => (
                        <span key={i} style={{ width: 6, height: 6, background: "#7070a0", borderRadius: "50%", display: "inline-block", animation: `bounce 1.2s ${d}s infinite` }} />
                      ))}
                    </div>
                  ) : (
                    formatMessage(m.text || "")
                  )}
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>

          <div style={s.inputBar}>
            <div style={s.inputWrap}>
              <textarea
                ref={textareaRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Describe the video you want to create…"
                rows={1}
                style={{ flex: 1, background: "transparent", border: "none", outline: "none", fontFamily: "'DM Mono',monospace", fontSize: 13, color: "#e8e8f0", resize: "none", lineHeight: 1.6 }}
              />
            </div>
            <button style={s.sendBtn} onClick={() => sendMessage()} disabled={loading}>→</button>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes bounce { 0%,100%{transform:translateY(0);opacity:1} 50%{transform:translateY(-5px);opacity:0.4} }
        ::-webkit-scrollbar{width:4px} ::-webkit-scrollbar-track{background:transparent} ::-webkit-scrollbar-thumb{background:#2a2a3a;border-radius:4px}
        textarea::placeholder{color:#7070a0}
        button:hover{opacity:0.85}
      `}</style>
    </div>
  );
}
