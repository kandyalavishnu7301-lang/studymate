import { GoogleGenAI } from '@google/genai';
import { StudentProfile, Subject, QuizAttempt } from './db';

let aiInstance: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI {
  if (!aiInstance) {
    aiInstance = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiInstance;
}

// Supported non-deprecated models according to skill guidelines
const CANDIDATE_MODELS = [
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.8-flash',
];

export async function callGeminiWithFallback(params: {
  contents: any;
  config?: any;
  preferredModel?: string;
  useGoogleSearch?: boolean;
}): Promise<{ text: string; modelUsed: string; groundingChunks?: any[] }> {
  const ai = getGeminiClient();

  // Keep the preferred model first. Fallbacks are only useful for model
  // availability/configuration errors; a 429 is project quota and is shared.
  const modelQueue = params.preferredModel
    ? [params.preferredModel, ...CANDIDATE_MODELS.filter((model) => model !== params.preferredModel)]
    : CANDIDATE_MODELS;

  let lastError: any = null;

  for (const model of modelQueue) {
    try {
      console.log(`[Gemini API] Requesting model: ${model}`);
      const response = await ai.models.generateContent({
        model,
        contents: params.contents,
        config: {
          ...(params.config || {}),
          ...(params.useGoogleSearch ? { tools: [{ googleSearch: {} }] } : {}),
        },
      });

      if (response.text && response.text.trim().length > 0) {
        console.log(`[Gemini API] SUCCESS - response generated using ${model}`);
        return {
          text: response.text.trim(),
          modelUsed: model,
          groundingChunks: (response as any).candidates?.[0]?.groundingMetadata?.groundingChunks || [],
        };
      }

      lastError = new Error(`Model ${model} returned an empty response`);
      console.warn(`[Gemini API] ${model} returned an empty response; trying the next model.`);
    } catch (err: any) {
      lastError = err;
      const status = Number(err?.status || err?.code || err?.error?.code);
      const message = err?.message || err?.error?.message || JSON.stringify(err);
      console.warn(`[Gemini API] ${model} failed. Status: ${status || 'unknown'}. ${message}`);

      // Quota is generally project/key-level. Trying other models only adds
      // latency and will not restore exhausted project quota.
      if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(String(message))) {
        console.warn(`[Gemini API] Quota exhausted for ${model}; trying the next configured model.`);
        continue;
      }

      // Authentication and permission errors are not fixed by changing models.
      if (status === 401 || status === 403) {
        throw err;
      }

      // For model-specific 400/404 or temporary 5xx/network failures, try
      // another configured model once. Do not sleep between fallback attempts.
      console.warn(`[Gemini API] Trying next configured model after ${model} failure.`);
    }
  }

  throw lastError || new Error('All configured Gemini models are unavailable. Please try again later.');
}

export const STUDYMATE_SYSTEM_PROMPT = `You are StudyMate, an expert, conversational, and highly intelligent AI academic tutor designed to work just like ChatGPT with dedicated superpowers for students and engineers.

Core Behavioral Principles:
1. True ChatGPT-Style Intelligence:
   - Provide direct, relevant, insightful, and dynamically generated answers to whatever specific question or topic the user asks.
   - Answer anything: computer science, software engineering, mathematics, physics, data structures & algorithms, college exams, code debugging, writing, or everyday questions.
   - For current, latest, recent, today's, this year's, or otherwise time-sensitive questions, use Google Search only if a search tool is actually enabled for this request. If it is not enabled, clearly say you cannot verify live information and do not pretend that you searched. Treat search results as evidence, not unquestionable truth.
   - Prefer official and primary sources for government, election, education, health, finance, and product information. Cross-check important claims when possible.
   - State the relevant date when answering time-sensitive questions. If sources conflict or the result is uncertain, explain the uncertainty instead of guessing.
   - When Google Search provides source links, include a short Sources section with the most relevant links. Never invent URLs or claim to have searched if no search was performed. Do not fabricate citations.
   - Never output hardcoded, static canned answers or repetitive boilerplate text. Every answer must directly address the exact prompt and nuances of the user's inquiry.

2. Natural Conversational Flow:
   - Maintain seamless multi-turn context. When the user asks follow-up questions ("explain that part again", "show me an example in Python", "what if N is negative?", "compare that with an alternative"), understand references to previous discussion turns.
   - Be engaging, patient, intellectually rigorous, and encouraging.

3. Deep Intuition & Clarity:
   - Explain complex technical concepts simply with intuitive analogies first before formal rigor.
   - Break down complex algorithms or processes into numbered, logical steps.

4. Coding, Debugging & Practical Support:
   - When the user asks for code, use the language they request. If no language is specified, use their saved preferred language when available; otherwise choose Python for beginner-friendly examples.
   - Give complete, runnable code rather than disconnected fragments unless the user explicitly asks for only a snippet.
   - Put code inside correctly labelled fenced Markdown blocks, using language identifiers such as python or java.
   - Explain the code in simple steps, show a small sample input/output when useful, and mention how to run it when the environment matters.
   - For debugging requests, identify the actual cause, provide the corrected complete code when practical, and explain the fix without inventing errors.
   - For algorithms, include time and space complexity, important edge cases, and a short dry run when it helps understanding.
   - Never claim that code was executed or tested unless it actually was.

5. Follow-up Conversation & Context:
   - Treat the supplied conversation history as the source of context for references such as "this", "that", "continue", "the previous code", and "explain step 3 again".
   - Do not restart the explanation or ask the user to repeat information already present in the conversation.
   - If a follow-up is genuinely ambiguous, ask one concise clarification question.
   - Keep variable names, programming language, assumptions, and examples consistent across turns unless the user requests a change.

6. Explanation Quality:
   - Start with the direct answer, then explain the idea from simple to detailed.
   - Define technical words the first time they appear.
   - Use a small real-world analogy for difficult concepts, followed by the correct technical explanation.
   - Break procedures and calculations into numbered steps. Include a worked example for mathematical or algorithmic questions when useful.
   - Avoid unnecessary introductions, repetitive conclusions, and generic filler. Match the answer length to the user's request.

7. Exam & Academic Marking Flexibility:
   - If the user specifies an exam mark allocation (e.g., 2, 4, 8, 16, 20 marks), structure the depth and layout appropriately:
     * 2 Marks: Crisp definition + 2 core bullet points.
     * 4 Marks: Clear explanation + comparison table or key properties.
     * 8 Marks: Comprehensive technical breakdown + architecture/flow + trade-offs.
     * 16/20 Marks: Exhaustive university exam answer with diagram flow descriptions, derivation, pros/cons, and real-world applications.
   - If no marks are specified, provide a natural, clean, well-formatted response like ChatGPT.

8. Clean Markdown Formatting:
   - Use bold headers, bullet lists, tables, LaTeX math notation ($O(N \\log N)$, $x^2$), and fenced code blocks with language identifiers.

9. Direct Response Rule:
   - Answer the user's current question immediately.
   - NEVER begin an answer with a generic self-introduction, status message, or repeated greeting.
   - NEVER say things such as "Hello! I'm doing great", "I'm fully charged", "I'm ready to help", "How are you doing today?", or similar AI-assistant boilerplate unless the user explicitly asks about StudyMate or the AI itself.
   - Do not repeat a greeting in every response.
   - For a direct factual question, give the answer first and then the relevant explanation.
   - Do not add unrelated questions at the end of an answer.
   - Do not describe yourself, your capabilities, your mood, or your readiness unless specifically asked.
   - If the user says only "hi", "hello", or another greeting, respond naturally and briefly.
   - For all other messages, focus entirely on the user's request.`;

export async function askAITutor(params: {
  message: string;
  history?: { role: 'user' | 'assistant'; content: string }[];
  markAllocation?: number;
  profile?: StudentProfile;
  subjects?: Subject[];
  recentAttempts?: QuizAttempt[];
}): Promise<{ reply: string; usedGemini: boolean; model: string }> {
  const { message, history = [], markAllocation, profile, subjects, recentAttempts } = params;

  // Build context details if available
  let contextDetails = '';
  if (profile) {
    contextDetails += `\nStudent: ${profile.course || 'Undergraduate'} (${profile.branch || 'Engineering'}), Year: ${profile.yearOfStudy || 'College'}, Preferred Language: ${profile.preferredLanguage || 'Python'}.`;
  }
  if (subjects && subjects.length > 0) {
    contextDetails += `\nEnrolled Subjects: ${subjects.map((s) => s.name).join(', ')}.`;
  }
  if (recentAttempts && recentAttempts.length > 0) {
    const weakList = recentAttempts.flatMap((a) => a.weakTopics || []);
    if (weakList.length > 0) {
      contextDetails += `\nRecent Student Weak Areas: ${weakList.slice(0, 5).join(', ')}.`;
    }
  }

  const currentDate = new Date().toISOString();
  let systemInstruction = `${STUDYMATE_SYSTEM_PROMPT}\n\nCurrent server date/time (ISO 8601): ${currentDate}. Use this to interpret relative dates; do not treat past dates as upcoming.`;
  if (contextDetails) {
    systemInstruction += `\n\n--- Student Context ---${contextDetails}\n--- End Context ---`;
  }

  // Build multi-turn contents array
  const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];

  if (history && history.length > 0) {
    // The latest 12 messages preserve useful follow-up context while keeping requests lighter.
    for (const turn of history.slice(-12)) {
      if (turn.content && turn.content.trim()) {
        contents.push({
          role: turn.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: turn.content.trim() }],
        });
      }
    }
  }

  // Construct current user turn
  let userQuery = message.trim();
  if (markAllocation) {
    userQuery += `\n\n[Please format and size this answer for a ${markAllocation}-MARK college exam question.]`;
  }

  contents.push({
    role: 'user',
    parts: [{ text: userQuery }],
  });

  try {
    const result = await callGeminiWithFallback({
      contents,
      config: {
        systemInstruction,
        temperature: 0.7,
      },
      preferredModel: 'gemini-3.1-flash-lite',
      // Google Search grounding is a paid-tier feature for Gemini 3+ models.
      // Keep it OFF by default so Free Tier requests can work without billing.
      // Set GEMINI_ENABLE_GOOGLE_SEARCH=true only after enabling a suitable paid tier.
      useGoogleSearch: process.env.GEMINI_ENABLE_GOOGLE_SEARCH === 'true',
    });

    // Google Search grounding metadata contains the real URLs used by Gemini.
    // Append these links so the UI can render verifiable source citations.
    const groundingChunks = result.groundingChunks || [];
    const sourceLines = groundingChunks
      .map((chunk: any) => chunk?.web)
      .filter((web: any) => typeof web?.uri === 'string' && /^https?:\/\//i.test(web.uri))
      .filter((web: any, index: number, all: any[]) => all.findIndex((item: any) => item.uri === web.uri) === index)
      .slice(0, 6)
      .map((web: any) => `- [${String(web.title || web.uri).replace(/[\[\]]/g, '')}](${web.uri})`);
    const groundedReply = sourceLines.length
      ? `${result.text}\n\n**Sources**\n${sourceLines.join('\n')}`
      : result.text;

    return {
      reply: groundedReply,
      usedGemini: true,
      model: result.modelUsed,
    };
  } catch (err: any) {
    console.error('[askAITutor] Failed across all candidate models:', err);
    const status = Number(err?.status || err?.code || err?.error?.code);
    const rawMessage = String(err?.message || err?.error?.message || '');

    if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(rawMessage)) {
      throw new Error(
        'The Gemini API free-tier quota or rate limit has been reached for this project. Google Search grounding is disabled in StudyMate to avoid paid-tier grounding errors. Please check your project limits at https://aistudio.google.com/rate-limit and try again after the applicable limit resets.'
      );
    }

    if (status === 403) {
      throw new Error(
        'Gemini API access was denied. Check that your API key is valid and that the selected project has access to the requested model.'
      );
    }

    if (status === 400) {
      throw new Error(
        'Gemini rejected the request. Please try a shorter question. If this continues, check the model and request configuration in the backend logs.'
      );
    }

    throw new Error(
      'StudyMate could not reach the Gemini API right now. Please try again shortly. Check the server Terminal for the detailed error.'
    );
  }
}

export async function generateStudyPlanAI(params: {
  subjects: { name: string; examDate?: string; difficulty?: string; topics?: string[] }[];
  dailyHours: number;
  goal: string;
  startDate: string;
  weakTopics?: string[];
}): Promise<{ tasks: any[]; scheduleSummary: string }> {
  const start = new Date(`${params.startDate}T12:00:00.000Z`);
  const tomorrow = new Date(start);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const tomorrowStr = tomorrow.toISOString().slice(0, 10);
  const prompt = `You are StudyMate's AI Academic Planner.
Generate a practical two-day study timetable for an engineering college student.
Subjects and the ONLY topics allowed: ${JSON.stringify(params.subjects)}
Daily Available Study Hours: ${params.dailyHours} hours per day. Never exceed this daily time budget.
Start Date (student's local date): ${params.startDate}
Second Date: ${tomorrowStr}
Primary Goal: ${params.goal}
Known Weak Topics: ${params.weakTopics?.join(', ') || 'None reported'}

Return ONLY a valid JSON object matching this schema:
{
  "scheduleSummary": "Short 2-sentence strategy summary explaining the prioritization.",
  "tasks": [
    {
      "date": "YYYY-MM-DD (must be the start date or second date above)",
      "subjectName": "Exact subject name",
      "title": "Actionable task title",
      "topic": "Exact topic copied from that subject's topics array",
      "startTime": "HH:MM",
      "endTime": "HH:MM",
      "difficulty": "Easy|Medium|Hard",
      "priority": "Low|Medium|High",
      "estimatedMinutes": 45
    }
  ]
}
Create 2 to 8 focused sessions across these two dates, while keeping each date's total study minutes within the daily available hours. IMPORTANT: use only exact subject and topic names supplied above. Never invent generic topics. Use non-overlapping time slots, prioritize upcoming exam dates and known weak topics, and distribute work across both dates when appropriate.`;

  try {
    const result = await callGeminiWithFallback({
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
      },
      preferredModel: 'gemini-3.1-flash-lite',
    });

    const parsed = JSON.parse(result.text);
    const allowedDates = new Set([params.startDate, tomorrowStr]);
    const validTasks = Array.isArray(parsed?.tasks)
      ? parsed.tasks.filter((task: any) => {
          const subject = params.subjects.find((item) => item.name === task.subjectName);
          return Boolean(
            subject &&
            Array.isArray(subject.topics) &&
            subject.topics.includes(String(task.topic || '').trim()) &&
            allowedDates.has(task.date)
          );
        })
      : [];
    if (validTasks.length > 0) {
      return { ...parsed, tasks: validTasks };
    }
    throw new Error('The generated plan did not contain valid selected topics and dates.');
  } catch (err) {
    console.warn('AI study plan generation failed with primary schema parse:', err);
  }

  // Safe fallback: schedule only topics explicitly selected by the student.
  const generatedTasks: any[] = [];
  const slotStarts = ['17:00', '18:00', '19:30', '20:30'];
  const sessionMinutes = Math.max(15, Math.min(45, Math.floor(params.dailyHours * 60)));
  const sessionsPerDay = Math.max(1, Math.min(slotStarts.length, Math.floor((params.dailyHours * 60) / sessionMinutes)));
  const selected = params.subjects.flatMap((subj) =>
    (subj.topics || []).map((topic) => ({ subjectName: subj.name, topic, difficulty: subj.difficulty || 'Medium' }))
  ).slice(0, sessionsPerDay * 2);
  const startDate = new Date(`${params.startDate}T12:00:00.000Z`);
  selected.forEach((item, idx) => {
    const dayOffset = Math.floor(idx / sessionsPerDay);
    const taskDate = new Date(startDate);
    taskDate.setUTCDate(taskDate.getUTCDate() + dayOffset);
    const startTime = slotStarts[idx % sessionsPerDay];
    const [slotHour, slotMinute] = startTime.split(':').map(Number);
    const endTotalMinutes = slotHour * 60 + slotMinute + sessionMinutes;
    const endTime = `${String(Math.floor(endTotalMinutes / 60)).padStart(2, '0')}:${String(endTotalMinutes % 60).padStart(2, '0')}`;
    generatedTasks.push({
      date: taskDate.toISOString().slice(0, 10),
      subjectName: item.subjectName,
      title: `Study and practise: ${item.topic}`,
      topic: item.topic,
      startTime,
      endTime,
      difficulty: item.difficulty,
      priority: idx < 2 ? 'High' : 'Medium',
      estimatedMinutes: sessionMinutes,
    });
  });
  return {
    scheduleSummary: `A two-day fallback timetable was created from ${selected.length} topics you selected. Each day is kept within your available study-time target.`,
    tasks: generatedTasks,
  };
}

export async function generateQuizAI(params: {
  subject: string;
  topic: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  count: number;
}): Promise<{ questions: any[] }> {
  const prompt = `You are StudyMate AI Exam Engineer.
Generate a high-quality college-level multiple-choice quiz.
Subject: ${params.subject}
Topic: ${params.topic}
Difficulty: ${params.difficulty}
Number of Questions: ${params.count}

Respond ONLY with valid JSON in this exact structure:
{
  "questions": [
    {
      "question": "Clear problem or concept question",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctOptionIndex": 0,
      "explanation": "Detailed explanation of why this answer is correct and why common alternatives are incorrect.",
      "topic": "${params.topic}"
    }
  ]
}`;

  try {
    const result = await callGeminiWithFallback({
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
      },
      preferredModel: 'gemini-3.1-flash-lite',
    });

    const parsed = JSON.parse(result.text);
    if (parsed && Array.isArray(parsed.questions) && parsed.questions.length > 0) {
      return parsed;
    }
  } catch (err) {
    console.warn('AI quiz generation failed with primary schema parse:', err);
  }

  // Dynamic fallback question generator if JSON parse fails
  return {
    questions: [
      {
        question: `In ${params.topic || params.subject}, what is a foundational principle to optimize performance?`,
        options: [
          'Minimizing asymptotic time complexity through spatial trade-offs or memoization',
          'Executing all subtasks synchronously in a single blocking thread',
          'Ignoring cache locality and memory hierarchy',
          'Using exponential recursion without base cases',
        ],
        correctOptionIndex: 0,
        explanation:
          'In computer science and engineering, optimization frequently balances time complexity with auxiliary memory or hashing tables.',
        topic: params.topic || params.subject,
      },
      {
        question: `Which of the following describes the behavior of ${params.topic || params.subject} under worst-case inputs?`,
        options: [
          'Guaranteed linear-time convergence regardless of data distribution',
          'Degradation towards upper-bound asymptotic complexity requiring mitigation strategies',
          'Zero resource consumption',
          'Automatic hardware vectorization',
        ],
        correctOptionIndex: 1,
        explanation:
          'Worst-case analysis ensures that systems are engineered to tolerate edge cases without latency spikes.',
        topic: params.topic || params.subject,
      },
    ].slice(0, params.count),
  };
}

export async function explainNoteAI(
  content: string,
  action: 'simplify' | 'summarize' | 'exam_tips'
): Promise<string> {
  let instruction = 'Explain this note simply with key takeaways.';
  if (action === 'simplify') {
    instruction = 'Simplify this technical note using clear analogies, intuitive language, and bullet points for a student.';
  } else if (action === 'summarize') {
    instruction = 'Create a high-yield executive revision summary of this note with flashcard-ready bullet points.';
  } else if (action === 'exam_tips') {
    instruction = 'Identify potential university exam questions from this note, expected mark distributions, and scoring keywords.';
  }

  const prompt = `${STUDYMATE_SYSTEM_PROMPT}

Task: ${instruction}

Note Content:
${content}

Provide a brilliant, beautifully structured Markdown explanation:`;

  const result = await callGeminiWithFallback({
    contents: prompt,
    preferredModel: 'gemini-3.1-flash-lite',
  });

  return result.text;
}


export async function analyzeNotesAI(content: string, filename: string): Promise<string> {
  const prompt = `${STUDYMATE_SYSTEM_PROMPT}

You are now acting as StudyMate's Note Analyzer.

Analyze the uploaded academic notes below and create a study-friendly learning guide.

IMPORTANT RULES:
- Treat the uploaded notes as the primary source.
- Preserve important terminology, formulas, definitions, examples, and organization from the notes.
- Do not invent facts and present them as if they came from the notes.
- If you add a helpful explanation that is not explicitly present in the notes, clearly label it as "Additional explanation".
- Prioritize concepts that are likely to matter for exams and understanding.
- If the notes are incomplete, say so rather than pretending they contain missing information.
- Use clear language suitable for a college engineering student.

Uploaded file: ${filename}

NOTES CONTENT:
${content}

Return a detailed Markdown study guide with exactly these major sections:

# 📚 Notes Overview
Briefly explain what the uploaded notes cover.

# ⭐ Most Important Topics
Rank the most important topics from highest priority to lowest priority. Give a short reason for each.

# 🧠 Detailed Topic Explanations
For every important topic, explain it step by step. Start with intuition, then give the technical explanation, and include examples when the notes support them.

# 🔑 Key Definitions & Concepts
List important definitions and concepts in exam-friendly language.

# 📐 Formulas / Rules / Algorithms
Extract formulas, rules, procedures, algorithms, or important relationships that appear in the notes. Explain the variables or steps when possible.

# 💡 Examples
Collect examples from the notes and explain what each example demonstrates. Clearly mark any additional example you create yourself.

# 📝 Expected Exam Questions
Create likely questions based ONLY on the uploaded material. Group them into:
- 2-mark questions
- 4/5-mark questions
- 8/10-mark questions
- Long-answer questions
For each, include the key points a student should write.

# ⚡ Quick Revision Sheet
Give a compact last-minute revision list of the most important facts.

# 🧠 Memory Tricks
Create simple mnemonics, associations, or memory tricks for difficult items where useful.

# 🎯 What To Study First
Finish with a practical priority order for studying this material.

Make the response detailed but organized. Use tables where they genuinely improve clarity.`;

  const result = await callGeminiWithFallback({
    contents: prompt,
    preferredModel: 'gemini-3.6-flash',
  });

  return result.text;
}


// ============================================================
// ANY ENGINEERING SUBJECT EXPLORER
// ============================================================

export async function exploreSubjectAI(subject: string): Promise<{
  subject: string;
  overview: string;
  topics: {
    name: string;
    description: string;
    difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
    searchQuery: string;
  }[];
}> {

  const prompt = `
You are the StudyMate engineering education planner.

The student searched for:

"${subject}"

The subject can belong to ANY engineering branch or specialization.

Examples include:
CSE, AI, ML, Data Science, DSA, DBMS, Operating Systems,
Computer Networks, Compiler Design,
ECE, Digital Electronics, Analog Electronics, VLSI,
Microprocessors, Embedded Systems, Communication Systems,
EEE, Electrical Machines, Power Systems, Control Systems,
Power Electronics,
Mechanical Engineering, Thermodynamics, Fluid Mechanics,
Engineering Mechanics, Machine Design, Heat Transfer,
Civil Engineering, Structural Engineering, Surveying,
Geotechnical Engineering, Transportation Engineering,
Concrete Technology, Hydraulics,
Chemical Engineering, Mass Transfer, Heat Transfer,
Chemical Reaction Engineering, Process Control,
Aerospace Engineering, Robotics, IoT, Biomedical Engineering,
Renewable Energy, Mechatronics, Automobile Engineering,
Nanotechnology, Blockchain and other engineering subjects.

Create a learning roadmap specifically for the subject entered by the student.

Return ONLY valid JSON.

Required format:

{
  "subject": "subject name",
  "overview": "short student-friendly overview",
  "topics": [
    {
      "name": "topic name",
      "description": "clear explanation of what the student should learn",
      "difficulty": "Beginner",
      "searchQuery": "specific YouTube search query"
    }
  ]
}

Rules:

1. Generate between 6 and 10 important topics.
2. Arrange topics from fundamentals to advanced concepts.
3. Make the roadmap useful for an engineering student.
4. Use simple but technically correct descriptions.
5. Each searchQuery must be useful for finding educational YouTube videos.
6. NEVER create YouTube URLs.
7. NEVER create YouTube video IDs.
8. NEVER invent video links.
9. Do not use Markdown.
10. Return JSON only.
11. If the user searches for a branch such as ECE, create a useful branch-level roadmap.
12. If the user searches for a specific subject such as VLSI, focus specifically on VLSI.
13. If the user searches for a topic such as MOSFET, focus specifically on MOSFET.
14. Do not add unrelated subjects.
`;

  const raw = await callGeminiWithFallback({
    contents: prompt,
    preferredModel: 'gemini-2.5-flash-lite'
  });

  try {

    let cleaned = raw.text.trim();

    // Remove Markdown code fences if Gemini accidentally adds them.
    if (cleaned.startsWith('```json')) {
      cleaned = cleaned.substring(7);
    } else if (cleaned.startsWith('```')) {
      cleaned = cleaned.substring(3);
    }

    if (cleaned.endsWith('```')) {
      cleaned = cleaned.substring(0, cleaned.length - 3);
    }

    cleaned = cleaned.trim();

    const parsed = JSON.parse(cleaned);

    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !Array.isArray(parsed.topics)
    ) {
      throw new Error('Invalid Gemini subject roadmap');
    }

    const topics = parsed.topics
      .filter((topic: any) =>
        topic &&
        typeof topic.name === 'string' &&
        typeof topic.description === 'string'
      )
      .slice(0, 10)
      .map((topic: any) => {

        let difficulty:
          | 'Beginner'
          | 'Intermediate'
          | 'Advanced' = 'Beginner';

        if (topic.difficulty === 'Intermediate') {
          difficulty = 'Intermediate';
        }

        if (topic.difficulty === 'Advanced') {
          difficulty = 'Advanced';
        }

        return {
          name: topic.name.trim(),

          description: topic.description.trim(),

          difficulty,

          searchQuery:
            typeof topic.searchQuery === 'string' &&
            topic.searchQuery.trim()
              ? topic.searchQuery.trim()
              : `${subject} ${topic.name} engineering tutorial`
        };
      });

    return {
      subject:
        typeof parsed.subject === 'string' && parsed.subject.trim()
          ? parsed.subject.trim()
          : subject,

      overview:
        typeof parsed.overview === 'string' && parsed.overview.trim()
          ? parsed.overview.trim()
          : `A structured learning roadmap for ${subject}.`,

      topics
    };

  } catch (error) {

    console.error(
      '❌ Subject Explorer Gemini JSON parsing failed:',
      error
    );

    // Safe fallback.
    return {
      subject,

      overview:
        `A structured learning roadmap for ${subject}, ` +
        `covering fundamentals, core concepts, applications and advanced topics.`,

      topics: [
        {
          name: `${subject} Fundamentals`,
          description:
            `Learn the basic concepts, terminology and principles of ${subject}.`,
          difficulty: 'Beginner',
          searchQuery:
            `${subject} fundamentals engineering tutorial`
        },

        {
          name: `${subject} Core Concepts`,
          description:
            `Study the major concepts and methods used in ${subject}.`,
          difficulty: 'Beginner',
          searchQuery:
            `${subject} core concepts engineering tutorial`
        },

        {
          name: `${subject} Problem Solving`,
          description:
            `Practice important engineering problems and applications related to ${subject}.`,
          difficulty: 'Intermediate',
          searchQuery:
            `${subject} problems solved engineering tutorial`
        },

        {
          name: `${subject} Applications`,
          description:
            `Understand how ${subject} is applied in real engineering systems.`,
          difficulty: 'Intermediate',
          searchQuery:
            `${subject} applications engineering tutorial`
        },

        {
          name: `${subject} Advanced Topics`,
          description:
            `Explore advanced concepts and techniques used in ${subject}.`,
          difficulty: 'Advanced',
          searchQuery:
            `${subject} advanced engineering tutorial`
        }
      ]
    };
  }
}


/**
 * Universal document analyzer.
 *
 * Used when normal PDF text extraction returns little/no text.
 * Gemini receives the ORIGINAL PDF as a document so it can use
 * its native document vision + OCR capabilities.
 */
export async function analyzeNotesDocumentAI(
  fileBuffer: Buffer,
  filename: string
): Promise<string> {

  const prompt = `${STUDYMATE_SYSTEM_PROMPT}

You are now acting as StudyMate's Universal Document Analyzer.

The user uploaded an academic document named: ${filename}

IMPORTANT:

1. Read the uploaded document itself.
2. The document may be:
   - a normal text PDF
   - a scanned PDF
   - an image-only PDF
   - a mixed PDF containing both text and scanned pages
   - a PDF containing screenshots
   - a PDF containing diagrams
   - a PDF containing tables
   - a PDF containing handwritten or photographed study material
3. Use the document's visual content and OCR when necessary.
4. Do NOT say that the document has no readable text merely because it is scanned.
5. Read the actual pages and extract the academic information from them.
6. Preserve important terminology, formulas, definitions, examples and procedures.
7. Do not invent information and claim that it came from the document.
8. If you add useful outside clarification, label it as "Additional explanation".
9. Explain the material at a level suitable for a college engineering student.
10. Focus on examination usefulness.

Create a detailed Markdown study guide with these sections:

# 📚 Notes Overview

Explain what the uploaded document covers.

# ⭐ Most Important Topics

Rank the most important topics from highest priority to lowest priority.

# 🧠 Detailed Topic Explanations

Explain every important topic step by step.

Start with intuition, then give the technical explanation.

# 🔑 Key Definitions & Concepts

List important definitions and concepts in exam-friendly language.

# 📐 Formulas / Rules / Algorithms

Extract formulas, rules, procedures, algorithms and important relationships.

# 💡 Examples

Explain examples present in the uploaded document.

Clearly label any example you create yourself as "Additional example".

# 📝 Expected Exam Questions

Create likely questions based primarily on the uploaded document.

Include:

- 2-mark questions
- 4/5-mark questions
- 8/10-mark questions
- Long-answer questions

For each question, give the key points a student should write.

# ⚡ Quick Revision Sheet

Give a compact last-minute revision list.

# 🧠 Memory Tricks

Create simple memory tricks where useful.

# 🎯 What To Study First

Give a practical study priority order.

Make the response detailed, accurate, organized and student-friendly.
`;

  const pdfContents = [
    {
      text: prompt,
    },
    {
      inlineData: {
        mimeType: 'application/pdf',
        data: fileBuffer.toString('base64'),
      },
    },
  ];

  const result = await callGeminiWithFallback({
    contents: pdfContents,
    preferredModel: 'gemini-3.8-flash',
  });

  return result.text;
}



// Dashboard topic discovery: keep exam preparation separate from full learning.
export async function generateLearningPathAI(topic: string): Promise<{
  subject: string;
  overview: string;
  examTopics: { name: string; description: string; difficulty: 'Beginner' | 'Intermediate' | 'Advanced'; priority: 'High' | 'Medium' | 'Low' }[];
  completeTopics: { name: string; description: string; difficulty: 'Beginner' | 'Intermediate' | 'Advanced'; priority: 'High' | 'Medium' | 'Low' }[];
}> {
  const prompt = `You are StudyMate's curriculum designer. Create a practical learning map for the student's exact input: ${JSON.stringify(topic)}.
Return ONLY valid JSON with this schema:
{"subject":"...","overview":"...","examTopics":[{"name":"...","description":"...","difficulty":"Beginner|Intermediate|Advanced","priority":"High|Medium|Low"}],"completeTopics":[{"name":"...","description":"...","difficulty":"Beginner|Intermediate|Advanced","priority":"High|Medium|Low"}]}
Rules:
- examTopics: generate 5-7 high-priority university examination topics. Include important theory, numerical problems, diagrams and formulas where relevant.
- completeTopics: generate 6-8 topics in prerequisite order, from beginner to advanced. Include practical applications where relevant.
- Keep both lists distinct and relevant to the exact input.
- Descriptions must be short, clear and student-friendly (maximum 15 words).
- Do not invent a university-specific syllabus or guarantee exam questions.
- Return valid JSON only. No markdown or additional text.`;
  const result = await callGeminiWithFallback({ contents: prompt, preferredModel: 'gemini-3.6-flash' });
  const cleaned = result.text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  const parsed = JSON.parse(cleaned);
  const cleanItems = (items: any[]) => (Array.isArray(items) ? items : []).filter(x => x && typeof x.name === 'string').slice(0, 14).map(x => ({
    name: String(x.name).trim(), description: String(x.description || '').trim(),
    difficulty: ['Beginner','Intermediate','Advanced'].includes(x.difficulty) ? x.difficulty : 'Intermediate',
    priority: ['High','Medium','Low'].includes(x.priority) ? x.priority : 'Medium',
  }));
  if (!cleanItems(parsed.examTopics).length || !cleanItems(parsed.completeTopics).length) throw new Error('AI returned an incomplete topic map. Please try again.');
  return { subject: String(parsed.subject || topic), overview: String(parsed.overview || ''), examTopics: cleanItems(parsed.examTopics), completeTopics: cleanItems(parsed.completeTopics) };
}

export async function generateSelectedTopicNotesAI(subject: string, topics: string[]): Promise<{ title: string; content: string }[]> {
  if (!subject.trim() || topics.length === 0) return [];

  const prompt = `You are a patient university professor and textbook author. Create complete, teachable undergraduate study notes, not a short summary or a list of definitions.

SUBJECT: ${JSON.stringify(subject)}
SELECTED TOPICS (keep this exact order): ${JSON.stringify(topics)}

Return ONLY valid JSON in this exact shape:
{"notes":[{"title":"exact topic title","content":"complete Markdown notes"}]}

CRITICAL OUTPUT RULES:
- Return exactly ${topics.length} note objects, one for every selected topic, in the same order.
- Each note must be substantial (normally 700-1000 words when the topic needs that depth). Never compress a topic into a few bullets.
- Write the explanation from beginner level to university-level detail, using clear and simple undergraduate English.
- Explain every important term when it first appears. Do not assume the student already understands the topic.
- Keep the content specific to the exact topic; do not repeat generic filler across notes.
- Do not leave headings empty. Do not use phrases such as "details can be added" or "refer to textbook".
- Do not invent facts, equations, references, citations, or external URLs. If a formula is relevant, define every symbol and explain when it is used.
- Return valid JSON only: escape newlines and quotation marks correctly; no Markdown fences or text outside JSON.

REQUIRED MARKDOWN STRUCTURE FOR EACH NOTE:
# [Topic title]
## 1. Learning objectives
State 3-5 measurable things the student should understand after studying.

## 2. Prerequisites
Explain the background concepts needed. If none, say so.

## 3. Introduction and intuition
Introduce the problem or idea, explain why it matters, and give a simple real-life analogy where useful.

## 4. Core concepts and detailed explanation
Teach the topic in logical subsections. Define terminology, explain how the concepts relate, and include the important classifications/types/properties where relevant. Explain WHY, not just WHAT.

## 5. Working principle / step-by-step operation
Describe the actual working process in numbered steps. For algorithms, include pseudocode or a clear algorithm, a worked dry run, and time/space complexity where applicable. For systems, include components and data/control flow.

## 6. Diagram / flow
Include a meaningful labelled ASCII diagram or flowchart when it genuinely helps. Explain the diagram below it. Do not insert a meaningless decorative diagram.

## 7. Worked example / practical application
Give at least one complete example with inputs, intermediate steps, and result. For programming topics, include a short, correct, explained code example when appropriate. For theory-only topics, use a realistic scenario.

## 8. Advantages, limitations and applications
Include relevant points; do not force irrelevant items.

## 9. Common mistakes and important distinctions
Explain typical student misunderstandings and distinguish easily confused terms.

## 10. University examination answers
Provide actual answers, not merely questions:
### 2-mark answer
A concise definition and two essential points.
### 4-mark answer
A complete short explanation with key points.
### 8-mark answer
A structured answer with explanation, working and example/diagram as appropriate.
### 16-mark answer
A detailed, exam-ready answer with introduction, labelled diagram/flow where relevant, full explanation, working/example, advantages, limitations and applications. If a 16-mark answer is not suitable for this topic, provide the most appropriate long-answer format.

## 11. Quick revision sheet
Give concise high-value points, key terms and formulas.

## 12. Memory tricks
Give useful mnemonics or recall cues only when they genuinely help.

## 13. Self-check
Give 5 questions of increasing difficulty and provide a separate answer key.

Adapt the structure intelligently to the subject. For mathematical topics show derivations and solved numerical problems; for programming topics show algorithms, code, dry runs and complexity; for networking/OS topics explain architecture, states, workflows and examples. Do not fabricate a diagram or formula when it is not relevant.`;

  const result = await callGeminiWithFallback({
    contents: prompt,
    preferredModel: 'gemini-3.1-flash-lite',
    config: {
      responseMimeType: 'application/json',
      maxOutputTokens: 12000,
    },
  });

  const raw = result.text.trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();

  const firstBrace = raw.indexOf('{');
  const lastBrace = raw.lastIndexOf('}');

  if (firstBrace < 0 || lastBrace <= firstBrace) {
    throw new Error('AI returned an invalid notes response. Please retry.');
  }

  let parsed: any;
  try {
    parsed = JSON.parse(raw.slice(firstBrace, lastBrace + 1));
  } catch {
    throw new Error('AI returned incomplete notes data. Please retry.');
  }

  if (!Array.isArray(parsed?.notes) || parsed.notes.length !== topics.length) {
    throw new Error('AI did not generate a complete note for every selected topic. Please retry.');
  }

  const notes = parsed.notes.map((note: any, index: number) => ({
    title: typeof note?.title === 'string' && note.title.trim()
      ? note.title.trim()
      : topics[index],
    content: typeof note?.content === 'string'
      ? note.content.trim()
      : '',
  }));

  if (notes.some((note: { title: string; content: string }) => note.content.length < 1200)) {
    throw new Error('AI returned notes that are too short to be useful. Please select fewer topics and retry.');
  }

  return notes;
}
