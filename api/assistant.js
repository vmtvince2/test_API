const apiKey = process.env.OPENAI_API_KEY; 
const assistantId = "asst_5jQQ3lB1NLi0YfM4WDcnhxHO"; 

if (typeof fetch === 'undefined') {
  try {
    globalThis.fetch = require('node-fetch');
  } catch (e) {
    console.warn("Could not find 'node-fetch'. If you are running in Node.js, please ensure 'node-fetch' is installed.");
  }
}

async function runAssistantWorkflow(messageContent) {
  try {
    const thread = await createThread();
    const threadId = thread.id;

    await addMessage(threadId, messageContent);
    const run = await createRun(threadId, assistantId);
    const runId = run.id;

    const runCompleted = await pollRunStatus(threadId, runId);
    if (!runCompleted) {
      throw new Error("Run failed or was cancelled.");
    }

    const messages = await retrieveMessages(threadId);
    const assistantMessage = messages.data.find(msg => msg.role === 'assistant');
    return cleanResponse(assistantMessage.content[0].text.value);

  } catch (error) {
    console.error("An error occurred during the workflow:", error);
    throw error;
  }
}

// Function to remove source information from the response
function cleanResponse(response) {
  return response.replace(/\s*\[.*?\]/g, '').trim();
}

export default async (req, res) => {
  const { message } = req.body;

  if (!message) {
    return res.status(400).json({ error: "Message content is required in the request body." });
  }

  try {
    console.log("Starting the Assistants API workflow...");
    const assistantResponse = await runAssistantWorkflow(message);
    console.log("Workflow completed. Sending response.");
    
    return res.status(200).json({ response: assistantResponse });
  } catch (error) {
    console.error("Failed to run the workflow:", error);
    return res.status(500).json({ error: error.message });
  }
}

async function createThread() {
  const response = await fetch("https://api.openai.com/v1/threads", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "OpenAI-Beta": "assistants=v2"
    }
  });
  if (!response.ok) {
    const errorText = await response.text();
    console.error(`Error creating thread: ${response.status} - ${errorText}`);
    throw new Error(`OpenAI API Error: ${response.status}`);
  }
  return response.json();
}

async function addMessage(threadId, content) {
  const response = await fetch(`https://api.openai.com/v1/threads/${threadId}/messages`, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "OpenAI-Beta": "assistants=v2"
    },
    body: JSON.stringify({ role: "user", content: content })
  });
  if (!response.ok) {
    const errorText = await response.text();
    console.error(`Error adding message: ${response.status} - ${errorText}`);
    throw new Error(`OpenAI API Error: ${response.status}`);
  }
  return response.json();
}

async function createRun(threadId, assistantId) {
  const response = await fetch(`https://api.openai.com/v1/threads/${threadId}/runs`, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "OpenAI-Beta": "assistants=v2"
    },
    body: JSON.stringify({ assistant_id: assistantId })
  });
  if (!response.ok) {
    const errorText = await response.text();
    console.error(`Error creating run: ${response.status} - ${errorText}`);
    throw new Error(`OpenAI API Error: ${response.status}`);
  }
  return response.json();
}

async function pollRunStatus(threadId, runId) {
  let runStatus;
  
  console.log("Polling run status...");

  do {
    await new Promise(resolve => setTimeout(resolve, 3000));
    const response = await fetch(`https://api.openai.com/v1/threads/${threadId}/runs/${runId}`, {
      method: "GET",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "OpenAI-Beta": "assistants=v2"
      }
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      console.error(`OpenAI API Error during polling: ${response.status} - ${errorText}`);
      throw new Error(`OpenAI API Error during polling: ${response.status}`);
    }

    const run = await response.json();
    runStatus = run.status;
    console.log(`Current run status: ${runStatus}`);

    if (runStatus === "failed" || runStatus === "cancelled") {
      console.error(`Run finished with status: ${runStatus}. Last error:`, run.last_error);
      return false;
    }
  } while (runStatus !== "completed");

  console.log("Run completed successfully!");
  return true;
}

async function retrieveMessages(threadId) {
  const response = await fetch(`https://api.openai.com/v1/threads/${threadId}/messages`, {
    method: "GET",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "OpenAI-Beta": "assistants=v2"
    }
  });
  if (!response.ok) {
    const errorText = await response.text();
    console.error(`Error retrieving messages: ${response.status} - ${errorText}`);
    throw new Error(`OpenAI API Error: ${response.status}`);
  }
  return response.json();
}

