import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';

export async function POST(request: Request) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY is not configured in .env.local' },
        { status: 500 }
      );
    }

    const { reviewText } = await request.json();

    if (!reviewText || typeof reviewText !== 'string' || !reviewText.trim()) {
      return NextResponse.json(
        { error: 'Review text is required' },
        { status: 400 }
      );
    }

    const ai = new GoogleGenAI({ apiKey });
    const modelName = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    const prompt = `You are an AI review analyst. Analyze the following customer review and return strictly valid JSON matching this schema:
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

Review to analyze: "${reviewText.trim()}"`;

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

    const data = JSON.parse(responseText);

    return NextResponse.json({ success: true, data });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json(
      { error: message },
      { status: 500 }
    );
  }
}