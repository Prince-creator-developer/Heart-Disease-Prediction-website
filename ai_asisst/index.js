import { GoogleGenerativeAI } from "@google/generative-ai";

// --- Configuration ---
// NOTE: For browser-based apps, it's better to use a backend proxy.
// For this example, we'll hardcode it. Replace with your key.
const apiKey = "";


// --- DOM Elements ---
const chatBox = document.getElementById('chat-box');
const userInput = document.getElementById('user-input');
const sendBtn = document.getElementById('send-btn');

// --- Initialize the Generative AI Client ---
const genAI = new GoogleGenerativeAI(apiKey);
const model = genAI.getGenerativeModel({ model: 'gemini-2.5-pro' });
const chat = model.startChat({ history: [] });

// --- Helper function to add messages to the chat box ---
function addMessage(className, text) {
  const messageDiv = document.createElement('div');
  messageDiv.className = `message ${className}`;
  messageDiv.textContent = text;
  chatBox.appendChild(messageDiv);
  chatBox.scrollTop = chatBox.scrollHeight; // Auto-scroll to the bottom
}

// --- Main Chat Function ---
async function handleUserMessage() {
  const messageText = userInput.value.trim();
  if (!messageText) return;

  // Display user's message
  addMessage('user-message', messageText);
  userInput.value = ''; // Clear the input

  // Display a thinking indicator
  const thinkingMessage = document.createElement('div');
  thinkingMessage.className = 'message gemini-message thinking';
  thinkingMessage.textContent = 'Thinking...';
  chatBox.appendChild(thinkingMessage);
  chatBox.scrollTop = chatBox.scrollHeight;

  try {
    // Send message to Gemini and get the response
    const result = await chat.sendMessage(messageText);
    const response = await result.response;
    const text = response.text();

    // Remove "Thinking..." and display the actual response
    chatBox.removeChild(thinkingMessage);
    addMessage('gemini-message', text);

  } catch (error) {
    // Remove "Thinking..." and display an error message
    chatBox.removeChild(thinkingMessage);
    addMessage('error-message', `Error: ${error.message}`);
    console.error("Gemini API Error:", error);
  }
}

// --- Event Listeners ---
sendBtn.addEventListener('click', handleUserMessage);
userInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    handleUserMessage();
  }
});