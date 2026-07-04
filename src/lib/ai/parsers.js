/**
 * Extracts and parses a JSON object from the LangChain model output safely.
 */
export async function parseJsonSafely(chainResponse) {
  try {
    let rawContent = typeof chainResponse === 'string' ? chainResponse : chainResponse.content;
    
    // Strip markdown json wrappers
    if (rawContent) {
        rawContent = rawContent.trim();
        if (rawContent.startsWith('```')) {
            rawContent = rawContent.replace(/^```[a-zA-Z]*[\r\n]+/, '').replace(/[\r\n]*```$/, '').trim();
        }
    }

    const parsed = JSON.parse(rawContent);
    return parsed;
  } catch (error) {
    throw new Error("Failed to parse JSON response content: " + error.message);
  }
}
