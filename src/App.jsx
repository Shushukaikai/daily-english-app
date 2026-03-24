import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Mic,
  RotateCcw,
  Star,
  Volume2,
  Gift,
  Square,
  AlertCircle,
} from "lucide-react";
import "./App.css";

const LESSONS = [
  { en: "Hello.", zh: "你好。" },
  { en: "Good morning.", zh: "早上好。" },
  { en: "Thank you.", zh: "谢谢你。" },
  { en: "You're welcome.", zh: "不客气。" },
  { en: "How are you?", zh: "你好吗？" },
  { en: "I am fine.", zh: "我很好。" },
  { en: "My name is Kai.", zh: "我的名字是凯。" },
  { en: "Nice to meet you.", zh: "很高兴见到你。" },
  { en: "Please sit down.", zh: "请坐。" },
  { en: "See you tomorrow.", zh: "明天见。" },
  { en: "I want water.", zh: "我想要水。" },
  { en: "I want tea.", zh: "我想要茶。" },
  { en: "How much is this?", zh: "这个多少钱？" },
  { en: "Where is the bathroom?", zh: "洗手间在哪里？" },
  { en: "I need help.", zh: "我需要帮助。" },
  { en: "I am hungry.", zh: "我饿了。" },
  { en: "I am tired.", zh: "我累了。" },
  { en: "I am from China.", zh: "我来自中国。" },
  { en: "I am retired.", zh: "我退休了。" },
  { en: "I like walking.", zh: "我喜欢散步。" },
  { en: "This is my son.", zh: "这是我的儿子。" },
  { en: "This is my daughter.", zh: "这是我的女儿。" },
  { en: "I have a grandson.", zh: "我有一个孙子。" },
  { en: "I have a granddaughter.", zh: "我有一个孙女。" },
  { en: "The food is good.", zh: "这食物很好。" },
  { en: "No spicy, please.", zh: "请不要辣。" },
  { en: "I need a taxi.", zh: "我需要一辆出租车。" },
  { en: "I am lost.", zh: "我迷路了。" },
  { en: "Please speak slowly.", zh: "请说慢一点。" },
  { en: "Have a nice day.", zh: "祝你今天愉快。" },
];

const PRAISES = [
  "太好了，你完成了今天的练习！",
  "说得真不错，继续保持！",
  "今天又进步了一点点！",
  "很好，你已经越来越自然了！",
  "坚持就是胜利，你做到了！",
];

const STORAGE_KEY = "daily-english-checkin-v2";
const PASS_SCORE = 80;

function splitWords(sentence) {
  return sentence
    .replace(/[.?]/g, "")
    .split(" ")
    .filter(Boolean);
}

function normalizeText(text) {
  return (text || "")
    .toLowerCase()
    .replace(/[^a-z\s']/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function levenshtein(a, b) {
  const s = normalizeText(a);
  const t = normalizeText(b);
  const dp = Array.from({ length: s.length + 1 }, () =>
    Array(t.length + 1).fill(0)
  );

  for (let i = 0; i <= s.length; i += 1) dp[i][0] = i;
  for (let j = 0; j <= t.length; j += 1) dp[0][j] = j;

  for (let i = 1; i <= s.length; i += 1) {
    for (let j = 1; j <= t.length; j += 1) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }

  return dp[s.length][t.length];
}

function similarityScore(target, actual) {
  const a = normalizeText(target);
  const b = normalizeText(actual);
  if (!a || !b) return 0;
  const distance = levenshtein(a, b);
  const maxLen = Math.max(a.length, b.length);
  const score = Math.round((1 - distance / maxLen) * 100);
  return Math.max(0, Math.min(100, score));
}

function scoreLabel(score) {
  if (score >= 90) return "很棒";
  if (score >= 80) return "通过";
  if (score >= 60) return "再试一次";
  return "多练练";
}

function speak(text) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = "en-US";
  utter.rate = 0.82;
  utter.pitch = 1;
  window.speechSynthesis.speak(utter);
}

function buildRecognition() {
  if (typeof window === "undefined") return null;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return null;
  const recognition = new SR();
  recognition.lang = "en-US";
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  return recognition;
}

export default function App() {
  const [currentDay, setCurrentDay] = useState(1);
  const [completedDays, setCompletedDays] = useState([]);
  const [wordResults, setWordResults] = useState([]);
  const [sentenceResult, setSentenceResult] = useState({
    transcript: "",
    score: 0,
    passed: false,
  });
  const [showPraise, setShowPraise] = useState(false);
  const [praise, setPraise] = useState(PRAISES[0]);
  const [refundUnlocked, setRefundUnlocked] = useState(false);
  const [streak, setStreak] = useState(0);
  const [lastCheckinDate, setLastCheckinDate] = useState("");
  const [recordingTarget, setRecordingTarget] = useState(null);
  const [unsupported, setUnsupported] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const recognitionRef = useRef(null);
  const praiseRef = useRef(null);

  useEffect(() => {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    try {
      const data = JSON.parse(raw);
      setCurrentDay(data.currentDay || 1);
      setCompletedDays(data.completedDays || []);
      setWordResults(data.wordResults || []);
      setSentenceResult(
        data.sentenceResult || { transcript: "", score: 0, passed: false }
      );
      setRefundUnlocked(Boolean(data.refundUnlocked));
      setStreak(data.streak || 0);
      setLastCheckinDate(data.lastCheckinDate || "");
    } catch {}
  }, []);

  useEffect(() => {
    const payload = {
      currentDay,
      completedDays,
      wordResults,
      sentenceResult,
      refundUnlocked,
      streak,
      lastCheckinDate,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  }, [
    currentDay,
    completedDays,
    wordResults,
    sentenceResult,
    refundUnlocked,
    streak,
    lastCheckinDate,
  ]);

  const lesson = LESSONS[currentDay - 1];
  const words = useMemo(() => splitWords(lesson.en), [lesson]);
  const progress = Math.round((completedDays.length / LESSONS.length) * 100);
  const allWordsDone =
    words.length > 0 && words.every((_, idx) => wordResults[idx]?.passed);
  const sentenceDone = sentenceResult.passed;
  const dayFinished = completedDays.includes(currentDay);

  useEffect(() => {
    const recognition = buildRecognition();
    recognitionRef.current = recognition;
    setUnsupported(!recognition);
    return () => {
      try {
        recognition?.stop();
      } catch {}
    };
  }, []);

  const stopRecognition = () => {
    try {
      recognitionRef.current?.stop();
    } catch {}
    setRecordingTarget(null);
  };

  const startRecognition = (type, index = null) => {
    const recognition = recognitionRef.current;
    if (!recognition) {
      setUnsupported(true);
      return;
    }

    try {
      recognition.stop();
    } catch {}

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      if (type === "word") {
        const targetWord = words[index];
        const score = similarityScore(targetWord, transcript);
        setWordResults((prev) => {
          const next = [...prev];
          next[index] = {
            transcript,
            score,
            passed: score >= PASS_SCORE,
          };
          return next;
        });
        setStatusMsg(`单词“${targetWord}”得分 ${score}`);
      } else {
        const score = similarityScore(lesson.en, transcript);
        setSentenceResult({
          transcript,
          score,
          passed: score >= PASS_SCORE,
        });
        setStatusMsg(`整句得分 ${score}`);
      }
      setRecordingTarget(null);
    };

    recognition.onerror = () => {
      setStatusMsg("没有识别清楚，请再试一次。");
      setRecordingTarget(null);
    };

    recognition.onend = () => {
      setRecordingTarget(null);
    };

    setStatusMsg("正在录音，请读英文。");
    setRecordingTarget(type === "word" ? `word-${index}` : "sentence");
    recognition.start();
  };

  const handleFinishDay = () => {
    if (!allWordsDone || !sentenceDone || dayFinished) return;

    const today = new Date().toISOString().slice(0, 10);
    let nextStreak = streak;

    if (!lastCheckinDate) {
      nextStreak = 1;
    } else {
      const last = new Date(lastCheckinDate + "T00:00:00");
      const now = new Date(today + "T00:00:00");
      const diff = Math.round((now - last) / (1000 * 60 * 60 * 24));
      if (diff === 1) nextStreak = streak + 1;
      else if (diff === 0) nextStreak = streak;
      else nextStreak = 1;
    }

    const nextCompleted = [...completedDays, currentDay].sort((a, b) => a - b);
    setCompletedDays(nextCompleted);
    setStreak(nextStreak);
    setLastCheckinDate(today);
    setPraise(PRAISES[Math.floor(Math.random() * PRAISES.length)]);
    setShowPraise(true);

    if (nextCompleted.length === LESSONS.length) {
      setRefundUnlocked(true);
    }

    if (currentDay < LESSONS.length) {
      setTimeout(() => {
        setCurrentDay((d) => Math.min(d + 1, LESSONS.length));
        setWordResults([]);
        setSentenceResult({ transcript: "", score: 0, passed: false });
        setShowPraise(false);
        setStatusMsg("");
      }, 1400);
    }
  };

  const resetToday = () => {
    stopRecognition();
    setWordResults([]);
    setSentenceResult({ transcript: "", score: 0, passed: false });
    setShowPraise(false);
    setStatusMsg("");
  };

  const jumpToDay = (day) => {
    stopRecognition();
    setCurrentDay(day);
    setWordResults([]);
    setSentenceResult({ transcript: "", score: 0, passed: false });
    setShowPraise(false);
    setStatusMsg("");
  };

  useEffect(() => {
    if (showPraise && praiseRef.current) {
      praiseRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [showPraise]);

  return (
    <div className="app-page">
      <div className="container">
        <div className="card">
          <div className="top-row">
            <div className="badge">30天英语打卡</div>
            <div className="streak">
              <Star size={16} /> 连续 {streak} 天
            </div>
          </div>
          <h1>第 {currentDay} 天</h1>
          <p className="sub">方案1：浏览器识别 + 文本匹配评分。</p>
          <div className="progress-bar">
            <div
              className="progress-fill"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="sub">总进度 {completedDays.length}/30</p>
        </div>

        {unsupported && (
          <div className="card warning-card">
            <div className="warning-row">
              <AlertCircle size={20} />
              <div>
                当前浏览器不支持语音识别。请用 Chrome 电脑版测试，并允许麦克风权限。
              </div>
            </div>
          </div>
        )}

        <div className="card">
          <div className="center">
            <div className="sentence">{lesson.en}</div>
            <div className="translation">{lesson.zh}</div>
            <div className="button-row">
              <button className="btn secondary" onClick={() => speak(lesson.en)}>
                <Volume2 size={16} /> 听整句
              </button>
              <button className="btn outline" onClick={resetToday}>
                <RotateCcw size={16} /> 重来今天
              </button>
            </div>
            {statusMsg && <div className="status-msg">{statusMsg}</div>}
          </div>

          <div className="section">
            <div className="section-title">第一步：逐个单词跟读评分</div>
            {words.map((word, idx) => {
              const result = wordResults[idx] || {
                transcript: "",
                score: 0,
                passed: false,
              };
              const recording = recordingTarget === `word-${idx}`;
              return (
                <div key={idx} className="word-card">
                  <div className="word-top">
                    <div>
                      <div className="word">{word}</div>
                      <div className="hint">目标分数：{PASS_SCORE}+ </div>
                    </div>
                    <div className="button-row">
                      <button
                        className="icon-btn secondary-icon"
                        onClick={() => speak(word)}
                      >
                        <Volume2 size={16} />
                      </button>
                      {!recording ? (
                        <button
                          className="icon-btn"
                          onClick={() => startRecognition("word", idx)}
                        >
                          <Mic size={16} />
                        </button>
                      ) : (
                        <button
                          className="icon-btn stop-btn"
                          onClick={stopRecognition}
                        >
                          <Square size={16} />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="result-text">
                    识别结果：{result.transcript || "还没有录音"}
                  </div>
                  <div className="score-row">
                    <div>
                      得分：<span className="score">{result.score}</span> / 100
                    </div>
                    <span className={`score-badge ${result.passed ? "pass" : ""}`}>
                      {scoreLabel(result.score)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="sentence-box">
            <div className="section-title">第二步：整句跟读评分</div>
            <p className="hint2">单词全部通过后，再读整句。</p>
            <div className="button-row">
              <button className="btn secondary" onClick={() => speak(lesson.en)}>
                <Volume2 size={16} /> 再听一遍
              </button>
              {recordingTarget !== "sentence" ? (
                <button
                  className="btn"
                  onClick={() => startRecognition("sentence")}
                  disabled={!allWordsDone}
                >
                  <Mic size={16} /> 开始整句评分
                </button>
              ) : (
                <button className="btn stop-main-btn" onClick={stopRecognition}>
                  <Square size={16} /> 停止录音
                </button>
              )}
            </div>
            <div className="result-text">
              识别结果：{sentenceResult.transcript || "还没有录音"}
            </div>
            <div className="score-row">
              <div>
                整句得分：
                <span className="score"> {sentenceResult.score}</span> / 100
              </div>
              <span className={`score-badge ${sentenceResult.passed ? "pass" : ""}`}>
                {scoreLabel(sentenceResult.score)}
              </span>
            </div>
          </div>

          <button
            className="btn full"
            onClick={handleFinishDay}
            disabled={!allWordsDone || !sentenceDone || dayFinished}
          >
            {dayFinished ? "今天已完成" : "完成今天打卡"}
          </button>

          {showPraise && (
            <div ref={praiseRef} className="praise-box">
              <CheckCircle2 size={30} />
              <div className="praise-title">{praise}</div>
              <div className="hint2">
                明天继续一句，30天后就能看到很大的变化。
              </div>
            </div>
          )}
        </div>

        <div className="card">
          <div className="section-title">30天进度</div>
          <div className="days-grid">
            {LESSONS.map((_, idx) => {
              const day = idx + 1;
              const done = completedDays.includes(day);
              const active = currentDay === day;
              return (
                <button
                  key={day}
                  onClick={() => jumpToDay(day)}
                  className={`day-btn ${
                    done ? "day-done" : active ? "day-active" : ""
                  }`}
                >
                  D{day}
                </button>
              );
            })}
          </div>
        </div>

        <div className="card reward-card">
          <div className="reward-row">
            <Gift size={20} />
            <div>
              <div className="section-title">30天全部完成奖励</div>
              <div className="hint2">
                连续完成全部 30 天后，可解锁“完成奖励”。当前原型中显示为退款资格提示，后续可接入真实订单与退款申请流程。
              </div>
              <div style={{ marginTop: "12px" }}>
                <span className={`refund-badge ${refundUnlocked ? "unlock" : ""}`}>
                  {refundUnlocked ? "已解锁退款资格" : "尚未解锁"}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}