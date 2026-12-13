"use client";

import { useState, useEffect } from "react";

interface Recommendation {
  title: string;
  description: string;
}

interface AnalysisData {
  id: string;
  sentiment: string;
  summary: string;
  recommendations: Recommendation[];
  timestamp?: string;
}

export default function Home() {
  const [inputText, setInputText] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [analysisData, setAnalysisData] = useState<AnalysisData | null>(null);
  const [history, setHistory] = useState<AnalysisData[]>([]);

  useEffect(() => {
    const savedHistory = localStorage.getItem("reviewPulseHistory");
    if (savedHistory) {
      try {
        setHistory(JSON.parse(savedHistory));
      } catch (e) {
        console.error("Error loading history", e);
      }
    }
  }, []);

  const persistHistory = (items: AnalysisData[]) => {
    setHistory(items);
    localStorage.setItem("reviewPulseHistory", JSON.stringify(items));
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!inputText.trim()) {
      setError("من فضلك اكتب تقييم أو نص أولاً قبل التحليل!");
      return;
    }

    setError("");
    setIsLoading(true);
    setCopied(false);

    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reviewText: inputText.trim() }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "فشل تحليل التقييم من الخادم");
      }

      const apiData = result.data || {};
      const newResult: AnalysisData = {
        id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
        sentiment: apiData.sentiment || "محايد",
        summary: apiData.summary || "تم تحليل النص بنجاح.",
        recommendations: Array.isArray(apiData.recommendations) ? apiData.recommendations : [],
        timestamp: new Date().toLocaleTimeString("ar-EG", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      };

      setAnalysisData(newResult);

      const updatedHistory = [newResult, ...history.slice(0, 9)];
      persistHistory(updatedHistory);
      setInputText("");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "حدث خطأ غير متوقع أثناء التحليل";
      setError(message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyResult = async () => {
    if (!analysisData) return;

    const recsText = analysisData.recommendations
      .map((rec, i) => `${i + 1}. ${rec.title}: ${rec.description}`)
      .join("\n");

    const fullText = [
      `المشاعر: ${analysisData.sentiment}`,
      `الملخص: ${analysisData.summary}`,
      recsText ? `التوصيات:\n${recsText}` : "",
    ]
      .filter(Boolean)
      .join("\n\n");

    await navigator.clipboard.writeText(fullText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleLoadFromHistory = (item: AnalysisData) => {
    setAnalysisData(item);
    setError("");
    setCopied(false);
  };

  const handleDeleteItem = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = history.filter((item) => item.id !== id);
    persistHistory(updated);
    if (analysisData?.id === id) {
      setAnalysisData(null);
    }
  };

  const clearHistory = () => {
    persistHistory([]);
  };

  const getSentimentBadgeClass = (sentiment: string) => {
    if (sentiment.includes("إيجابي")) {
      return "bg-emerald-500/10 text-emerald-400 border-emerald-500/30";
    }
    if (sentiment.includes("سلبي")) {
      return "bg-rose-500/10 text-rose-400 border-rose-500/30";
    }
    return "bg-amber-500/10 text-amber-400 border-amber-500/30";
  };

  return (
    <main className="min-h-screen bg-slate-950 text-white p-6 md:p-12 flex flex-col items-center">
      <div className="w-full max-w-2xl text-center mb-8">
        <h1 className="text-3xl md:text-4xl font-extrabold mb-2">ReviewPulse AI 🚀</h1>
        <p className="text-slate-400 text-sm md:text-base">لوحة تحليلات وتقييمات العملاء الذكية</p>
      </div>

      {/* نموذج الإدخال والتحقق */}
      <div className="w-full max-w-2xl bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-xl backdrop-blur-sm mb-8">
        <form onSubmit={handleAnalyze} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-slate-300 mb-2">
              أدخل تقييم العميل أو النص للتحليل:
            </label>
            <textarea
              value={inputText}
              onChange={(e) => {
                setInputText(e.target.value);
                if (error) setError("");
              }}
              placeholder="اكتب هنا..."
              rows={4}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-4 text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 transition-colors resize-none"
            />
            {error && <p className="text-rose-400 text-sm mt-2 font-medium">{error}</p>}
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 px-6 rounded-xl transition-all shadow-lg hover:shadow-blue-500/25 disabled:opacity-50"
          >
            {isLoading ? "جاري التحليل..." : "تحليل التقييم 🔍"}
          </button>
        </form>
      </div>

      {/* عرض النتيجة الحالية */}
      {analysisData && (
        <div className="w-full max-w-2xl space-y-6 mb-8">
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-xl backdrop-blur-sm space-y-5">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <h3 className="text-xl font-bold text-white">نتائج التحليل</h3>
              <div className="flex items-center gap-2">
                <span
                  className={`px-3 py-1 text-sm font-semibold rounded-full border ${getSentimentBadgeClass(
                    analysisData.sentiment
                  )}`}
                >
                  {analysisData.sentiment}
                </span>
                <button
                  type="button"
                  onClick={handleCopyResult}
                  className="px-3 py-1 text-xs font-semibold rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-200 transition-colors"
                >
                  {copied ? "تم النسخ ✓" : "نسخ النتيجة 📋"}
                </button>
              </div>
            </div>

            <p className="text-slate-300 text-base leading-relaxed">{analysisData.summary}</p>

            {analysisData.recommendations.length > 0 && (
              <div className="pt-3 border-t border-slate-800 space-y-3">
                <h4 className="text-sm font-bold text-slate-200">التوصيات المقترحة:</h4>
                <div className="space-y-2.5">
                  {analysisData.recommendations.map((rec, idx) => (
                    <div
                      key={`${rec.title}-${idx}`}
                      className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-3.5"
                    >
                      <p className="text-sm font-semibold text-blue-400 mb-1">{rec.title}</p>
                      <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                        {rec.description}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* قسم سجل التحليلات (History Feature) باستخدام LocalStorage */}
      {history.length > 0 && (
        <div className="w-full max-w-2xl bg-slate-900/50 border border-slate-800 rounded-2xl p-6 shadow-lg">
          <div className="flex items-center justify-between mb-4">
            <h4 className="text-lg font-bold text-slate-200">📜 سجل التحليلات السابقة:</h4>
            <button
              type="button"
              onClick={clearHistory}
              className="text-xs text-rose-400 hover:text-rose-300 transition-colors"
            >
              مسح السجل
            </button>
          </div>
          <div className="space-y-3">
            {history.map((item) => (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => handleLoadFromHistory(item)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleLoadFromHistory(item);
                  }
                }}
                className="bg-slate-950/60 hover:bg-slate-900 border border-slate-800/80 rounded-xl p-4 text-sm flex justify-between items-center gap-3 cursor-pointer transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span
                      className={`px-2 py-0.5 text-[11px] font-semibold rounded-full border ${getSentimentBadgeClass(
                        item.sentiment
                      )}`}
                    >
                      {item.sentiment}
                    </span>
                    <span className="text-xs text-slate-500">{item.timestamp}</span>
                  </div>
                  <p className="text-slate-300 truncate">{item.summary}</p>
                </div>
                <button
                  type="button"
                  onClick={(e) => handleDeleteItem(item.id, e)}
                  className="text-xs text-rose-400 hover:text-rose-300 px-2 py-1 rounded hover:bg-rose-500/10 transition-colors shrink-0"
                >
                  حذف
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </main>
  );
}