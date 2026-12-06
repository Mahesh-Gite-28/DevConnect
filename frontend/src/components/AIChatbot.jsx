import { Sparkles, X } from "lucide-react";
import { useState, useRef, useEffect } from "react";
import axios from "axios";
import { BASE_URL } from "../utils/constants";

const AIChatbot = () => {
    
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState([
    {
      from: "ai",
      text: "Hi 👋 I'm DevConnect AI. Ask me anything about DevConnect!",
    },
  ]);
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const sendMessage = async () => {
    if (!input.trim() || loading) return;

    const userMsg = { from: "user", text: input };
    setMessages((prev) => [...prev, userMsg]);
    const currentInput = input;
    setInput("");
    setLoading(true);

    try {
      const res = await axios.post(
        `${BASE_URL}/ai/chat`,
        { message: currentInput },
        { withCredentials: true },
      );

      setMessages((prev) => [...prev, { from: "ai", text: res.data.reply }]);
    } catch (error) {
      console.error("Chat error:", error);
      setMessages((prev) => [
        ...prev,
        { from: "ai", text: "Something went wrong. Please try again!" },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <>
      {/* Floating Button */}
      <div className="fixed bottom-20 md:bottom-6 right-6 z-50">
        <button
          onClick={() => setOpen(!open)}
          className="btn btn-primary btn-circle size-12 shadow-lg"
          aria-label="Toggle AI Chat"
        >
          {open ? <X size={20} /> : <Sparkles size={20} />}
        </button>
      </div>

      {/* Chat Window */}
      {open && (
        <div className="panel fixed bottom-36 right-4 z-50 flex h-[min(500px,calc(100dvh-13rem))] w-80 max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-[20px] md:bottom-20 md:right-6">
          {/* Header */}
          <div className="p-4 border-b border-line bg-base-300">
            <div className="flex items-center gap-2">
              <div className="size-2 bg-success rounded-full"></div>
              <h3 className="font-semibold text-base-content">DevConnect AI</h3>
            </div>
            <p className="text-xs text-muted mt-1">
              Your DevConnect Assistant
            </p>
          </div>

          {/* Messages Area */}
          <div className="flex-1 p-4 overflow-y-auto space-y-3 text-sm bg-base-100">
            {messages.map((m, i) => (
              <div
                key={i}
                className={`flex ${m.from === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`break-words p-3 rounded-2xl max-w-[85%] ${
                    m.from === "user"
                      ? "bg-primary text-primary-content rounded-br-[4px]"
                      : "bg-base-300 text-base-content border border-line rounded-bl-[4px]"
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="bg-base-300 text-muted p-3 rounded-lg text-xs flex items-center gap-2">
                  <div className="flex gap-1">
                    <span className="w-2 h-2 bg-muted rounded-full animate-pulse"></span>
                    <span className="w-2 h-2 bg-muted rounded-full animate-pulse delay-100"></span>
                    <span className="w-2 h-2 bg-muted rounded-full animate-pulse delay-200"></span>
                  </div>
                  AI is thinking...
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input Area */}
          <div className="p-3 border-t border-line bg-base-100">
            <div className="flex gap-2">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyPress}
                disabled={loading}
                className="input min-w-0 flex-1"
                placeholder="Ask about DevConnect..."
                maxLength={300}
              />
              <button
                onClick={sendMessage}
                disabled={!input.trim() || loading}
                className="btn btn-primary"
              >
                Send
              </button>
            </div>
            <p className="text-xs text-muted mt-2 text-center">
              {input.length}/300 characters
            </p>
          </div>
        </div>
      )}
    </>
  );
};

export default AIChatbot;