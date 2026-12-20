import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';

interface BulkStats {
  total: number;
  positive: number;
  negative: number;
  neutral: number;
}

function normalizeReviews(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  return input
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean)
    .slice(0, 50);
}

export async function POST(request: Request) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY is not configured in .env.local' },
        { status: 500 }
      );
    }

    const body = await request.json();
    const bulkReviews = normalizeReviews(body?.reviews);
    const singleReview =
      typeof body?.reviewText === 'string' ? body.reviewText.trim() : '';

    const isBulk = bulkReviews.length > 0;
    const reviewsToAnalyze = isBulk ? bulkReviews : singleReview ? [singleReview] : [];

    if (reviewsToAnalyze.length === 0) {
      return NextResponse.json(
        { error: 'Review text or reviews list is required' },
        { status: 400 }
      );
    }

    const ai = new GoogleGenAI({ apiKey });
    const modelName = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

    const formattedReviews = reviewsToAnalyze
      .map((rev, idx) => `${idx + 1}. ${rev}`)
      .join('\n');

    const prompt = isBulk
      ? `You are an AI customer review analyst for businesses. Analyze the following ${reviewsToAnalyze.length} customer reviews together and return strictly valid JSON matching this schema:
{
  "sentiment": "إيجابي" | "سلبي" | "محايد",
  "summary": "ملخص تنفيذي شامل للتقييمات باللغة العربية يوضح أبرز نقاط القوة والشكاوى",
  "breakdown": {
    "total": ${reviewsToAnalyze.length},
    "positive": 0,
    "negative": 0,
    "neutral": 0
  },
  "recommendations": [
    {
      "title": "عنوان التوصية بالعربية",
      "description": "إجراء عملي محدد لتحسين التجربة بناءً على التقييمات"
    }
  ]
}

Reviews:
${formattedReviews}`
      : `You are an AI review analyst. Analyze the following customer review and return strictly valid JSON matching this schema:
{
  "sentiment": "إيجابي" | "سلبي" | "محايد",
  "summary": "ملخص قصير ومباشر باللغة العربية",
  "recommendations": [
    {
      "title": "عنوان التوصية بالعربية",
      "description": "شرح مختصر للتوصية بالعربية"
    }
  ]
}

Review to analyze: "${reviewsToAnalyze[0]}"`;

    const response = await ai.models.generateContent({
      model: modelName,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
      },
    });

    const responseText = response.text;
    if (!responseText) {
      return NextResponse.json(
        { error: 'Empty response from Gemini API' },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(responseText);
    const rawBreakdown: Partial<BulkStats> = parsed?.breakdown || {};

    const data = {
      sentiment: parsed?.sentiment || 'محايد',
      summary: parsed?.summary || 'تم التحليل بنجاح.',
      recommendations: Array.isArray(parsed?.recommendations)
        ? parsed.recommendations
        : [],
      mode: isBulk ? 'bulk' : 'single',
      totalReviews: reviewsToAnalyze.length,
      breakdown: isBulk
        ? {
            total: reviewsToAnalyze.length,
            positive: Number(rawBreakdown.positive) || 0,
            negative: Number(rawBreakdown.negative) || 0,
            neutral: Number(rawBreakdown.neutral) || 0,
          }
        : undefined,
    };

    return NextResponse.json({ success: true, data });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json(
      { error: message },
      { status: 500 }
    );
  }
}
