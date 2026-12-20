"use client";

import { useState, useEffect } from "react";

interface Recommendation {
  title: string;
  description: string;
}

interface Breakdown {
  total: number;
  positive: number;
  negative: number;
  neutral: number;
}

interface AnalysisData {
  id: string;
  sentiment: string;
  summary: string;
  recommendations: Recommendation[];
  mode?: "single" | "bulk";
  totalReviews?: number;
  breakdown?: Breakdown;
  timestamp?: string;
}

function parseBulkLines(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^["']|["']$/g, "").trim())
    .filter(Boolean)
    .slice(0, 50);
}

export default function Home() {
  const [mode, setMode] = useState<"single" | "bulk">("single");
  const [inputText, setInputText] = useState("");
  const [bulkText, setBulkText] = useState("");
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

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const text = await file.text();
    const lines = parseBulkLines(text);
    if (lines.length === 0) {
      setError("الملف لا يحتوي على تقييمات صالحة.");
      return;
    }

    setError("");
    setBulkText(lines.join("\n"));
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();

    const parsedBulk = parseBulkLines(bulkText);
    const trimmedSingle = inputText.trim();

    if (mode === "single" && !trimmedSingle) {
      setError("من فضلك اكتب تقييم أو نص أولاً قبل التحليل!");
      return;
    }

    if (mode === "bulk" && parsedBulk.length === 0) {
      setError("من فضلك أدخل تقييمين أو أكثر أو ارفع ملف CSV.");
      return;
    }

    setError("");
    setIsLoading(true);
    setCopied(false);

    try {
      const payload =
        mode === "bulk"
          ? { reviews: parsedBulk }
          : { reviewText: trimmedSingle };

      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "فشل تحليل التقييم من الخادم");
      }

      const apiData = result.data || {};
      const newResult: AnalysisData = {
        id:
          typeof crypto !== "undefined" && crypto.randomUUID
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        sentiment: apiData.sentiment || "محايد",
        summary: apiData.summary || "تم تحليل النص بنجاح.",
        recommendations: Array.isArray(apiData.recommendations)
          ? apiData.recommendations
          : [],
        mode: apiData.mode === "bulk" ? "bulk" : "single",
        totalReviews: apiData.totalReviews || 1,
        breakdown: apiData.breakdown,
        timestamp: new Date().toLocaleTimeString("ar-EG", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      };

      setAnalysisData(newResult);

      const updatedHistory = [newResult, ...history.slice(0, 9)];
      persistHistory(updatedHistory);

      if (mode === "single") {
        setInputText("");
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "حدث خطأ غير متوقع أثناء التحليل";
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

    const breakdownText = analysisData.breakdown
      ? `الإحصائيات: إيجابي ${analysisData.breakdown.positive} | سلبي ${analysisData.breakdown.negative} | محايد ${analysisData.breakdown.neutral}`
      : "";

    const fullText = [
      `المشاعر: ${analysisData.sentiment}`,
      breakdownText,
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

  const bulkCount = parseBulkLines(bulkText).length;

  return (
    <main className="min-h-screen bg-slate-950 text-white p-6 md:p-12 flex flex-col items-center">
      <div className="w-full max-w-2xl text-center mb-8">
        <h1 className="text-3xl md:text-4xl font-extrabold mb-2">
          ReviewPulse AI 🚀
        </h1>
        <p className="text-slate-400 text-sm md:text-base">
          لوحة تحليلات وتقييمات العملاء الذكية
        </p>
      </div>

      {/* نموذج الإدخال والتحقق */}
      <div className="w-full max-w-2xl bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-xl backdrop-blur-sm mb-8">
        <div className="flex gap-2 mb-4">
          <button
            type="button"
            onClick={() => {
              setMode("single");
              setError("");
            }}
            className={`flex-1 py-2 rounded-xl text-sm font-bold border transition-colors ${
              mode === "single"
                ? "bg-blue-600 border-blue-500 text-white"
                : "bg-slate-950 border-slate-800 text-slate-400 hover:text-white"
            }`}
          >
            تحليل فردي
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("bulk");
              setError("");
            }}
            className={`flex-1 py-2 rounded-xl text-sm font-bold border transition-colors ${
              mode === "bulk"
                ? "bg-blue-600 border-blue-500 text-white"
                : "bg-slate-950 border-slate-800 text-slate-400 hover:text-white"
            }`}
          >
            تحليل جماعي (Bulk)
          </button>
        </div>

        <form onSubmit={handleAnalyze} className="space-y-4">
          {mode === "single" ? (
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
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label className="text-sm font-semibold text-slate-300">
                  الصق عدة تقييمات (تقييم في كل سطر — حتى 50):
                </label>
                <span className="text-xs text-blue-400 font-semibold">
                  {bulkCount} تقييم جاهز
                </span>
              </div>
              <textarea
                value={bulkText}
                onChange={(e) => {
                  setBulkText(e.target.value);
                  if (error) setError("");
                }}
                placeholder={"Great coffee and fast service\nDelivery took too long\nStaff was super friendly"}
                rows={6}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-4 text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 transition-colors resize-none"
              />
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  أو ارفع ملف CSV / TXT:
                </label>
                <input
                  type="file"
                  accept=".csv,.txt"
                  onChange={handleFileUpload}
                  className="block w-full text-xs text-slate-300 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-slate-800 file:text-slate-200 hover:file:bg-slate-700"
                />
              </div>
            </div>
          )}

          {error && (
            <p className="text-rose-400 text-sm font-medium">{error}</p>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 px-6 rounded-xl transition-all shadow-lg hover:shadow-blue-500/25 disabled:opacity-50"
          >
            {isLoading
              ? "جاري التحليل..."
              : mode === "bulk"
              ? `تحليل ${bulkCount || ""} تقييم دفعة واحدة 📊`
              : "تحليل التقييم 🔍"}
          </button>
        </form>
      </div>

      {/* عرض النتيجة الحالية */}
      {analysisData && (
        <div className="w-full max-w-2xl space-y-6 mb-8">
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-xl backdrop-blur-sm space-y-5">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <h3 className="text-xl font-bold text-white">
                نتائج التحليل{" "}
                {analysisData.mode === "bulk" && (
                  <span className="text-xs font-normal text-slate-400">
                    ({analysisData.totalReviews} تقييم)
                  </span>
                )}
              </h3>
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

            {analysisData.breakdown && (
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-3">
                  <p className="text-xs text-emerald-300">إيجابي</p>
                  <p className="text-lg font-bold text-emerald-400">
                    {analysisData.breakdown.positive}
                  </p>
                </div>
                <div className="bg-rose-500/10 border border-rose-500/20 rounded-xl p-3">
                  <p className="text-xs text-rose-300">سلبي</p>
                  <p className="text-lg font-bold text-rose-400">
                    {analysisData.breakdown.negative}
                  </p>
                </div>
                <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-3">
                  <p className="text-xs text-amber-300">محايد</p>
                  <p className="text-lg font-bold text-amber-400">
                    {analysisData.breakdown.neutral}
                  </p>
                </div>
              </div>
            )}

            <p className="text-slate-300 text-base leading-relaxed">
              {analysisData.summary}
            </p>

            {analysisData.recommendations.length > 0 && (
              <div className="pt-3 border-t border-slate-800 space-y-3">
                <h4 className="text-sm font-bold text-slate-200">
                  التوصيات المقترحة:
                </h4>
                <div className="space-y-2.5">
                  {analysisData.recommendations.map((rec, idx) => (
                    <div
                      key={`${rec.title}-${idx}`}
                      className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-3.5"
                    >
                      <p className="text-sm font-semibold text-blue-400 mb-1">
                        {rec.title}
                      </p>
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
            <h4 className="text-lg font-bold text-slate-200">
              📜 سجل التحليلات السابقة:
            </h4>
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
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <span
                      className={`px-2 py-0.5 text-[11px] font-semibold rounded-full border ${getSentimentBadgeClass(
                        item.sentiment
                      )}`}
                    >
                      {item.sentiment}
                    </span>
                    {item.mode === "bulk" && (
                      <span className="text-[11px] text-blue-400">
                        Bulk ({item.totalReviews})
                      </span>
                    )}
                    <span className="text-xs text-slate-500">
                      {item.timestamp}
                    </span>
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
