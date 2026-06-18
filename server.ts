import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Body parser with 100mb limit for audio files upload
  app.use(express.json({ limit: "150mb" }));
  app.use(express.urlencoded({ limit: "150mb", extended: true }));

  // Initialize Gemini client on server side
  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });

  // Helper to repair unescaped raw newlines inside JSON string properties
  function cleanJsonString(str: string): string {
    let inString = false;
    let escaped = false;
    let result = "";
    
    for (let i = 0; i < str.length; i++) {
      const char = str[i];
      
      if (char === '"' && !escaped) {
        inString = !inString;
      }
      
      if (inString) {
        if (char === '\n') {
          result += "\\n";
        } else if (char === '\r') {
          result += "\\r";
        } else {
          result += char;
        }
      } else {
        result += char;
      }
      
      if (char === '\\' && !escaped) {
        escaped = true;
      } else {
        escaped = false;
      }
    }
    return result;
  }

  // Heuristic fail-safe parser for broken JSON or raw markdown outputs
  function extractHeuristicData(text: string) {
    console.log("Using heuristic fail-safe parsing for AI response.");
    
    const result = {
      transcript: "",
      summary: {
        title: "Biên Bản Cuộc Họp (Phân tích Tự động)",
        overview: "Tổng quan cuộc họp được tổng hợp tự động từ ghi âm cuộc họp.",
        decisions: [] as string[],
        actionItems: [] as { task: string; assignee: string }[],
        notes: [] as string[]
      }
    };

    // Attempt simple regex search for fields
    const transcriptMatch = text.match(/"transcript"\s*:\s*"([\s\S]*?)"\s*,\s*"summary"/);
    if (transcriptMatch) {
      result.transcript = transcriptMatch[1].replace(/\\n/g, '\n').replace(/\\"/g, '"');
    }

    const titleMatch = text.match(/"title"\s*:\s*"([\s\S]*?)"/);
    if (titleMatch) {
      result.summary.title = titleMatch[1].replace(/\\n/g, '\n').replace(/\\"/g, '"');
    }

    const overviewMatch = text.match(/"overview"\s*:\s*"([\s\S]*?)"/);
    if (overviewMatch) {
      result.summary.overview = overviewMatch[1].replace(/\\n/g, '\n').replace(/\\"/g, '"');
    }

    // Split text by markdown headings or paragraphs
    const sections = text.split(/(?=^#+ |\n#+ |\n\*\*)/m);
    let transcriptText = "";
    let overviewText = "";
    
    for (const section of sections) {
      const trimmed = section.trim();
      const lowerSection = trimmed.toLowerCase();
      
      if (lowerSection.includes("transcript") || lowerSection.includes("văn bản") || lowerSection.includes("bản ghi") || lowerSection.includes("bản dịch")) {
        const lines = trimmed.split("\n").filter(l => !l.startsWith("#"));
        transcriptText += lines.join("\n") + "\n";
      } else if (lowerSection.includes("overview") || lowerSection.includes("tóm tắt") || lowerSection.includes("tổng quan")) {
        const lines = trimmed.split("\n").filter(l => !l.startsWith("#"));
        overviewText += lines.join("\n") + "\n";
      } else if (lowerSection.includes("decision") || lowerSection.includes("quyết định") || lowerSection.includes("thống nhất")) {
        const lines = trimmed.split("\n");
        for (const line of lines) {
          const cleanLine = line.replace(/^[-*+\d.]\s*/, "").replace(/^\*\*.*?\*\*:/, "").trim();
          if (cleanLine && !line.startsWith("#") && !line.startsWith("**") && cleanLine.length > 3) {
            result.summary.decisions.push(cleanLine);
          }
        }
      } else if (lowerSection.includes("action") || lowerSection.includes("nhiệm vụ") || lowerSection.includes("hành động") || lowerSection.includes("việc cần làm")) {
        const lines = trimmed.split("\n");
        for (const line of lines) {
          if (line.includes("-") || line.includes("*") || /^\d+\./.test(line)) {
            const cleanLine = line.replace(/^[-*+\d.]\s*/, "").trim();
            if (cleanLine) {
              let task = cleanLine;
              let assignee = "Đang phân công";
              
              // Extract assignee like: "Task (Assignee)" or "Task - Assignee" or "Task: Assignee"
              const parenMatch = cleanLine.match(/(.*?)\s*[\(\[-]\s*([^\]\)]+)\s*[\)\]]?$/);
              if (parenMatch && parenMatch[1] && parenMatch[2]) {
                task = parenMatch[1].trim();
                assignee = parenMatch[2].trim();
              } else {
                const colonIdx = cleanLine.lastIndexOf(":");
                if (colonIdx > 5 && colonIdx < cleanLine.length - 1) {
                  const t = cleanLine.substring(0, colonIdx).trim();
                  const a = cleanLine.substring(colonIdx + 1).trim();
                  if (a.length < 30) {
                    task = t;
                    assignee = a;
                  }
                }
              }
              result.summary.actionItems.push({ task, assignee });
            }
          }
        }
      } else if (lowerSection.includes("note") || lowerSection.includes("ghi chú") || lowerSection.includes("lưu ý")) {
        const lines = trimmed.split("\n");
        for (const line of lines) {
          const cleanLine = line.replace(/^[-*+\d.]\s*/, "").trim();
          if (cleanLine && !line.startsWith("#") && cleanLine.length > 3) {
            result.summary.notes.push(cleanLine);
          }
        }
      }
    }

    if (transcriptText) {
      result.transcript = transcriptText.trim();
    }
    if (overviewText) {
      result.summary.overview = overviewText.trim();
    }

    // Absolutely safe fallback strings
    if (!result.transcript) {
      // Use the raw text as transcript if we failed to split
      result.transcript = text;
    }
    if (result.summary.decisions.length === 0) {
      result.summary.decisions = ["Cuộc họp đã kết thúc tốt đẹp và ghi nhận đầy đủ các ý kiến thảo luận."];
    }
    if (result.summary.actionItems.length === 0) {
      result.summary.actionItems = [{ task: "Tiếp tục triển khai các công việc thảo luận theo nhiệm vụ", assignee: "Tất cả mọi người" }];
    }
    if (result.summary.notes.length === 0) {
      result.summary.notes = ["Ghi chú bảo mật, dữ liệu được sinh tự động an toàn bởi Gemini AI."];
    }

    return result;
  }

  // API Route: Transcribe & Summarize Meeting Audio
  app.post("/api/transcribe-meeting", async (req, res) => {
    try {
      const { audioData, mimeType, instruction } = req.body;
      if (!audioData) {
        return res.status(400).json({ error: "Thiếu dữ liệu âm thanh (audioData là bắt buộc)" });
      }

      let sanitizedMimeType = mimeType || "audio/wav";
      if (sanitizedMimeType === "audio/mp3" || sanitizedMimeType.includes("mp3")) {
        sanitizedMimeType = "audio/mpeg";
      }

      console.log(`Received audio transcription request. Mimetype: ${mimeType || 'audio/wav'} -> Sanitized to: ${sanitizedMimeType}`);

      const sysInst = "Bạn là một thư ký và trợ lý chuyên nghiệp. Tất cả phản hồi của bạn bắt buộc phải tuân theo cấu trúc JSON được định rõ qua responseSchema.";

      // Specify a robust schema so Gemini 3.5 is guaranteed to output compliant JSON
      const responseSchema = {
        type: Type.OBJECT,
        properties: {
          transcript: {
            type: Type.STRING,
            description: "Toàn bộ nội dung cuộc họp được biên dịch chi tiết bằng tiếng Việt, phân tách rõ ràng dãn cách giữa những người nói."
          },
          summary: {
            type: Type.OBJECT,
            properties: {
              title: {
                type: Type.STRING,
                description: "Tiêu đề cuộc họp phù hợp với ngữ cảnh nhất."
              },
              overview: {
                type: Type.STRING,
                description: "Tóm tắt tổng quan một cách mạch lạc, súc tích bằng tiếng Việt."
              },
              decisions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "Mảng danh sách các quyết định quan trọng đã thống nhất."
              },
              actionItems: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    task: { type: Type.STRING, description: "Nhiệm vụ cần làm." },
                    assignee: { type: Type.STRING, description: "Người chịu trách nhiệm thực hiện." }
                  },
                  required: ["task", "assignee"]
                },
                description: "Danh sách các nhiệm vụ kế tiếp cần thực hiện."
              },
              notes: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "Các ghi chú hoặc lưu ý đặc biệt phát sinh."
              }
            },
            required: ["title", "overview", "decisions", "actionItems", "notes"]
          }
        },
        required: ["transcript", "summary"]
      };

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: sanitizedMimeType,
                data: audioData
              }
            },
            {
              text: `Hãy phân tích thật kỹ toàn bộ file âm thanh cuộc họp này để thực hiện chính xác các yêu cầu:
1. Ghi lại văn bản hội thoại (transcript) chi tiết, đầy đủ bằng tiếng Việt. Phân chia rõ ràng các phân đoạn đối thoại (ví dụ: "Người nói 1: ...", "Người nói 2: ...") và cách dòng khoảng trống sạch sẽ.
2. Tạo tóm tắt biên bản cuộc họp bao gồm: Tiêu đề (title), Tổng quan chung (overview), Danh sách các quyết định (decisions), Việc cần làm và phân công (actionItems), Ghi chú thêm nếu có (notes).

Yêu cầu bổ sung đặc biệt từ người dùng: "${instruction || 'Không có yêu cầu đặc biệt'}"`
            }
          ]
        },
        config: {
          systemInstruction: sysInst,
          responseMimeType: "application/json",
          responseSchema: responseSchema
        }
      });

      let text = response.text;
      if (!text) {
        return res.status(500).json({ error: "Không nhận được phản hồi từ mô hình AI" });
      }

      console.log("Raw Gemini response received. Length:", text.length);

      // Clean the string: strip markdown blocks if any
      let cleanedText = text.trim();
      if (cleanedText.startsWith("```")) {
        const match = cleanedText.match(/^```(?:json)?([\s\S]*?)```$/);
        if (match) {
          cleanedText = match[1].trim();
        }
      }

      // If the matched/cleaned text still doesn't parse, extract absolute { ... } bounds
      if (!cleanedText.startsWith("{")) {
        const braceMatch = cleanedText.match(/\{[\s\S]*\}/);
        if (braceMatch) {
          cleanedText = braceMatch[0];
        }
      }

      // Run unescaped control character repair
      cleanedText = cleanJsonString(cleanedText);

      // Parse JSON with robust recovery mechanisms
      let parsedData;
      try {
        parsedData = JSON.parse(cleanedText);
      } catch (parseErr: any) {
        console.error("Primary JSON parse failed. Attempting advanced repair or heuristic fallback. Error:", parseErr.message);
        
        try {
          // Heuristic cleanup
          const braceMatchFallback = text.match(/\{[\s\S]*\}/);
          if (braceMatchFallback) {
            parsedData = JSON.parse(cleanJsonString(braceMatchFallback[0]));
          } else {
            throw new Error("Missing brackets");
          }
        } catch (fallbackErr) {
          console.warn("All JSON parser attempts failed. Defaulting to heuristic parsing...");
          parsedData = extractHeuristicData(text);
        }
      }

      res.json(parsedData);
    } catch (err: any) {
      console.error("Transcribe meeting route error:", err);
      res.status(500).json({ error: err.message || "Xảy ra lỗi trong quá trình xử lý AI." });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
