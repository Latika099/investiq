import { ChatGroq } from "@langchain/groq";

/**
 * Shared LangChain Groq model configuration for analytical reasoning.
 */
export function getAnalyticalModel() {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey || apiKey.trim() === '') {
    throw new Error('GROQ_API_KEY is missing or invalid.');
  }

  return new ChatGroq({
    apiKey: apiKey.trim(),
    model: "llama-3.3-70b-versatile",
    modelName: "llama-3.3-70b-versatile",
    temperature: 0.1,
    maxTokens: 1500,
    modelKwargs: {
      response_format: { type: "json_object" }
    }
  });
}
