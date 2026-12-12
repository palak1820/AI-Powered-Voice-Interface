import { useState, useEffect, useRef } from "react";
import "./App.css";

function App() {

  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [status, setStatus] = useState("");
  const [activeId, setActiveId] = useState(null);

  const [chats, setChats] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("voiceChats")) || [];
    } catch {
      return [];
    }
  });

  const chatEnd = useRef(null);
  const timer = useRef(null);
  const busy = useRef(false);

  const activeChat = chats.find(chat => chat.id === activeId);

  // Save history
  useEffect(() => {
    localStorage.setItem("voiceChats", JSON.stringify(chats));
  }, [chats]);

  // Auto scroll
  useEffect(() => {
    if (chatEnd.current) {
      chatEnd.current.scrollIntoView({
        behavior: "smooth"
      });
    }
  }, [chats, loading, activeId]);

  // Clear timer
  useEffect(() => {
    return () => clearTimeout(timer.current);
  }, []);

  function newChat() {
    stopSpeaking();
    setActiveId(null);
    setInput("");
    setStatus("");
  }

  function openChat(id) {
    stopSpeaking();
    setActiveId(id);
    setInput("");
    setStatus("");
  }

  function deleteChat(id) {
    setChats(prev => prev.filter(chat => chat.id !== id));

    if (activeId === id) {
      newChat();
    }
  }

  function pinChat(id) {
    setChats(prev => prev.map(chat => {
      if (chat.id === id) {
        return {
          ...chat,
          pinned: !chat.pinned
        };
      }
      return chat;
    }));
  }

  // Stop voice
  function stopSpeaking() {
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  }

  // Text to speech
  function speak(text) {

    if (!window.speechSynthesis) {
      return;
    }

    stopSpeaking();

    const voice = new SpeechSynthesisUtterance(text);

    voice.lang = "en-IN";
    voice.rate = 1;

    voice.onstart = function () {
      setSpeaking(true);
    };

    voice.onend = function () {
      setSpeaking(false);
    };

    voice.onerror = function () {
      setSpeaking(false);
    };

    window.speechSynthesis.speak(voice);
  }


  function startListening() {

    const SpeechRecognition =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setStatus("Please use Google Chrome.");
      return;
    }

    stopSpeaking();

    const recognition = new SpeechRecognition();

    recognition.lang = "en-IN";

    recognition.onstart = function () {
      setListening(true);
      setStatus("Listening...");
    };

    recognition.onresult = function (event) {

      const text = event.results[0][0].transcript;

      setInput(text);
      setStatus("Edit your question or press Send.");
    };

    recognition.onerror = function (event) {
      setStatus("Microphone error: " + event.error);
      setListening(false);
    };

    recognition.onend = function () {
      setListening(false);
      setStatus(prev => prev === "Listening..." ? "" : prev);
    };

    try {
      recognition.start();
    } catch {
      setStatus("Unable to start microphone.");
    }
  }

  // Query parsing and API
  async function findAnswer(question) {

    const text = question.toLowerCase().trim()
      .replace(/[?!.]+$/, "");

    if (text === "hello" || text === "hi") {
      return "Hello! How can I help you?";
    }

    if (text === "how are you") {
      return "I am fine. Thank you for asking!";
    }

    if (text === "what is your name") {
      return "I am your Voice Assistant.";
    }

    if (text === "time" || text === "what is the time") {
      return "Current time is " +
        new Date().toLocaleTimeString();
    }

    if (text === "date" || text === "what is today's date") {
      return "Today's date is " +
        new Date().toLocaleDateString("en-IN");
    }

    if (text === "what is java") {
      return "Java is an object-oriented programming language. It is platform independent because it runs on the JVM.";
    }

    if (text === "what is react") {
      return "React is a JavaScript library used to build interactive user interfaces.";
    }

    if (text === "what is sql") {
      return "SQL is a language used to manage and retrieve data from relational databases.";
    }

    if (text === "what is javascript") {
      return "JavaScript is a programming language used to make web pages interactive.";
    }

    let search = text;

    search = search.replace("what is ", "");
    search = search.replace("who is ", "");
    search = search.replace("tell me about ", "");
    search = search.replace("explain ", "");

    // Wikipedia search API
    const url =
      "https://en.wikipedia.org/w/api.php?action=query" +
      "&generator=search&gsrsearch=" +
      encodeURIComponent(search) +
      "&gsrlimit=1&prop=extracts" +
      "&exintro=1&explaintext=1" +
      "&format=json&origin=*";

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error("API request failed");
    }

    const data = await response.json();

    if (data.query && data.query.pages) {

      const pages = Object.values(data.query.pages);

      return pages[0].extract || "Answer not found.";
    }

    return "Sorry, I could not find an answer.";
  }

  
  function sendMessage(question = input) {

    if (question.trim() === "" || busy.current) {
      return;
    }

    clearTimeout(timer.current);

    timer.current = setTimeout(() => {
      getAnswer(question);
    }, 400);
  }

  
  async function getAnswer(question) {

    question = question.trim();

    if (question === "" || busy.current) {
      return;
    }

    busy.current = true;

    setLoading(true);
    setInput("");
    setStatus("");

    stopSpeaking();

    let id = activeId;

    const userMessage = {
      role: "user",
      text: question
    };

    if (id === null) {

      id = Date.now();

      const newConversation = {
        id: id,
        title: question,
        pinned: false,
        messages: [userMessage]
      };

      setChats(prev => [newConversation, ...prev]);
      setActiveId(id);

    } else {

      setChats(prev => prev.map(chat => {

        if (chat.id === id) {
          return {
            ...chat,
            messages: [...chat.messages, userMessage]
          };
        }

        return chat;
      }));
    }

    let answer;
    let success = true;

    try {

      answer = await findAnswer(question);

    } catch {

      answer = "Unable to get an answer. Please try again.";
      success = false;
    }

    const assistantMessage = {
      role: "assistant",
      text: answer
    };

    setChats(prev => prev.map(chat => {

      if (chat.id === id) {
        return {
          ...chat,
          messages: [...chat.messages, assistantMessage]
        };
      }

      return chat;
    }));

    setLoading(false);
    busy.current = false;

    if (success) {
      speak(answer);
    }
  }

  const sortedChats = [...chats].sort(
    (a, b) => Number(b.pinned) - Number(a.pinned)
  );

  return (

    <div className="app">

      <aside className="sidebar">

        <h2>Voice AI</h2>

        <button
          className="new-chat"
          onClick={newChat}
          disabled={loading || listening}
        >
          + New Chat
        </button>

        <h3>Chat History</h3>

        {sortedChats.map(chat => (

          <div
            className={
              activeId === chat.id
                ? "history-item active"
                : "history-item"
            }
            key={chat.id}
          >

            <button
              className="chat-title"
              onClick={() => openChat(chat.id)}
              disabled={loading || listening}
            >
              {chat.pinned && "📌 "}
              {chat.title}
            </button>

            <button
              onClick={() => pinChat(chat.id)}
              disabled={loading || listening}
              title="Pin or Unpin"
            >
              {chat.pinned ? "📍" : "📌"}
            </button>

            <button
              onClick={() => deleteChat(chat.id)}
              disabled={loading || listening}
              title="Delete Chat"
            >
              🗑️
            </button>

          </div>

        ))}

      </aside>

      <main className="main">

        <h1>AI-Powered Voice Interface</h1>

        <div className="voice-status">

          {listening ? "🎤 Listening..." :
            speaking ? "🔊 Speaking..." :
            loading ? "⏳ Processing..." :
            "● Ready"}

        </div>

        <div className="chat-box">

          {!activeChat && (

            <div className="welcome">

              <div className="voice-icon">🎙️</div>

              <h2>How can I help you?</h2>

              <p>Ask your question using text or voice.</p>

              <div className="suggestions">

                <button
                  disabled={loading || listening}
                  onClick={() => sendMessage("What is Java?")}
                >
                  What is Java?
                </button>

                <button
                  disabled={loading || listening}
                  onClick={() => sendMessage("What is React?")}
                >
                  What is React?
                </button>

                <button
                  disabled={loading || listening}
                  onClick={() => sendMessage("Tell me about India")}
                >
                  About India
                </button>

                <button
                  disabled={loading || listening}
                  onClick={() => sendMessage("Time")}
                >
                  Current Time
                </button>

              </div>

            </div>

          )}

          {activeChat && activeChat.messages.map((item, index) => (

            <div
              className={"message " + item.role}
              key={index}
            >

              <b>
                {item.role === "user" ? "You" : "Assistant"}
              </b>

              <p>{item.text}</p>

              {item.role === "assistant" && (

                <button onClick={() => speak(item.text)}>
                  🔊
                </button>

              )}

            </div>

          ))}

          {loading && <p>Thinking...</p>}

          <div ref={chatEnd}></div>

        </div>

        <p className="status">{status}</p>

        <div className="input-area">

          <input
            type="text"
            placeholder="Ask me anything..."
            value={input}
            onChange={e => setInput(e.target.value)}
            disabled={loading || listening}
            onKeyDown={e => {
              if (e.key === "Enter") {
                sendMessage();
              }
            }}
          />

          <button
            className={listening ? "mic-active" : ""}
            onClick={startListening}
            disabled={loading || listening}
            title="Microphone"
          >
            🎤
          </button>

          <button
            onClick={stopSpeaking}
            title="Stop Speaking"
          >
            🔇
          </button>

          <button
            onClick={() => sendMessage()}
            disabled={loading || listening}
          >
            Send
          </button>

        </div>

        <p className="footer">
          Voice Assistant • Text and Voice Interaction
        </p>

      </main>

    </div>
  );
}

export default App;