import React, { useState, useRef, useEffect } from 'react';
import axios from 'axios';
import { TestRecommendationCard } from './TestRecommendationCard';

/**
 * DiagnosticChatbot Component
 * Main chat interface for symptom-to-test recommendations
 */

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  tests?: Test[];
  disclaimer?: string;
  assistantResponse?: string;
}

interface Test {
  id: string;
  test_name: string;
  category: string;
  explanation: string;
  relevance_score: number;
  price_inr: number;
  booking_link: string;
  description?: string;
  time_to_result_hours?: number;
  fasting_required?: boolean;
  sample_type?: string;
  preparation_instructions?: string;
}

interface ChatState {
  messages: Message[];
  sessionId: string | null;
  isLoading: boolean;
  error: string | null;
  inputValue: string;
  suggestions: string[];
}

export const DiagnosticChatbot: React.FC = () => {
  const [state, setState] = useState<ChatState>({
    messages: [
      {
        id: 'greeting',
        role: 'assistant',
        content: 'Hi! How can I assist you today?',
        timestamp: new Date(),
        assistantResponse: 'Hi! How can I assist you today?',
      }
    ],
    sessionId: null,
    isLoading: false,
    error: null,
    inputValue: '',
    suggestions: [],
  });

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:3001/api';

  // Auto-scroll to latest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [state.messages]);

  /**
   * Get symptom suggestions (autocomplete)
   */
  const fetchSuggestions = async (query: string) => {
    if (query.length < 2) {
      setState((prev) => ({ ...prev, suggestions: [] }));
      return;
    }

    try {
      const response = await axios.get(`${API_BASE_URL}/chat/suggestions`, {
        params: { query, limit: 5 },
      });
      setState((prev) => ({ ...prev, suggestions: response.data.suggestions }));
    } catch (error) {
      console.error('Error fetching suggestions:', error);
    }
  };

  /**
   * Send message and get recommendations
   */
  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!state.inputValue.trim()) {
      return;
    }

    // Add user message to state
    const userMessage: Message = {
      id: Math.random().toString(36),
      role: 'user',
      content: state.inputValue,
      timestamp: new Date(),
    };

    setState((prev) => ({
      ...prev,
      messages: [...prev.messages, userMessage],
      inputValue: '',
      suggestions: [],
      isLoading: true,
      error: null,
    }));

    try {
      // Use the captured userMessage content to ensure correct message is sent
      const response = await axios.post(
        `${API_BASE_URL}/chat/message`,
        {
          user_message: userMessage.content,
          session_id: state.sessionId,
          chat_history: state.messages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        },
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem('auth_token')}`,
          },
        }
      );

      const { session_id, message_id, recommendation } = response.data;

      // Update session ID if it's new
      if (!state.sessionId) {
        setState((prev) => ({ ...prev, sessionId: session_id }));
      }

      // No overall AI confidence - only per-test confidence is shown

      // Generate empathetic assistant response
      const assistantResponse = `I'm sorry to hear that you're experiencing these symptoms. To help you, I recommend the following tests based on your symptoms.`;

      // Add assistant message with recommendations
      const assistantMessage: Message = {
        id: message_id,
        role: 'assistant',
        content: assistantResponse,
        timestamp: new Date(),
        tests: recommendation.tests,
        disclaimer: recommendation.disclaimer,
        assistantResponse: assistantResponse,
      };

      setState((prev) => ({
        ...prev,
        messages: [...prev.messages, assistantMessage],
        isLoading: false,
      }));
    } catch (error: any) {
      console.error('Chat API Error:', {
        status: error.response?.status,
        data: error.response?.data,
        message: error.message,
      });
      const errorMessage = error.response?.data?.error || error.response?.data?.message || 'Failed to get recommendations';
      setState((prev) => ({
        ...prev,
        isLoading: false,
        error: errorMessage,
      }));
    }
  };

  /**
   * Handle input change and fetch suggestions
   */
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setState((prev) => ({ ...prev, inputValue: value }));
    fetchSuggestions(value);
  };

  /**
   * Select a suggestion
   */
  const selectSuggestion = (suggestion: string) => {
    setState((prev) => ({
      ...prev,
      inputValue: suggestion,
      suggestions: [],
    }));
    inputRef.current?.focus();
  };

  return (
    <div className="flex flex-col h-full bg-white overflow-hidden">
      {/* ===== PROFESSIONAL HEADER ===== */}
      <div className="bg-gradient-to-r from-blue-600 to-indigo-600 px-8 py-6 border-b border-blue-700 flex items-center justify-between shadow-sm">
        <div className="flex items-center space-x-4">
          <div className="flex items-center justify-center w-12 h-12 bg-white rounded-full shadow-md">
            <span className="text-blue-600 font-bold text-xl">⚕️</span>
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">Health Assistant</h1>
            <div className="flex items-center space-x-2 mt-1">
              <span className="inline-flex items-center space-x-1 bg-blue-500 text-blue-100 text-xs font-semibold px-3 py-1 rounded-full">
                <span className="w-2 h-2 bg-green-300 rounded-full animate-pulse"></span>
                <span>Smart Recommendations</span>
              </span>
            </div>
          </div>
        </div>
        <button className="text-blue-100 hover:text-white transition-colors p-2 hover:bg-blue-500 rounded-lg">
          ⟲
        </button>
      </div>

      {/* ===== TRUST DISCLAIMER ===== */}
      <div className="bg-blue-50 border-b border-blue-100 px-8 py-3">
        <p className="text-xs text-gray-600 text-center">
          🛡️ This AI assistant provides informational guidance only. Always consult healthcare professionals for medical advice.
        </p>
      </div>

      {/* ===== MESSAGES CONTAINER ===== */}
      <div className="flex-1 overflow-y-auto px-8 py-8 space-y-6 bg-white">
        {state.messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center space-y-6">
            <div className="text-center space-y-4">
              <div className="text-6xl">👋</div>
              <div>
                <h2 className="text-2xl font-bold text-gray-900 mb-2">Welcome to Health Assistant</h2>
                <p className="text-gray-600 text-lg">Describe your symptoms and I'll recommend the most relevant diagnostic tests</p>
              </div>
            </div>
            
            {/* Suggested Symptoms Chips */}
            <div className="grid grid-cols-3 gap-3 w-full max-w-md">
              {['Fever & Cough', 'Hair Fall', 'Fatigue'].map((symptom, idx) => (
                <button
                  key={idx}
                  onClick={() => {
                    setState(prev => ({ ...prev, inputValue: symptom }));
                    inputRef.current?.focus();
                  }}
                  className="px-4 py-3 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-full text-gray-700 font-medium text-sm transition-all hover:border-blue-400 scale-in-up"
                  style={{ animationDelay: `${idx * 100}ms` }}
                >
                  {symptom}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {state.messages.map((message, idx) => (
              <ChatMessage key={message.id} message={message} index={idx} />
            ))}
            {state.isLoading && <LoadingIndicator />}
            {state.error && <ErrorMessage error={state.error || ''} />}
            <div ref={messagesEndRef} />
          </>
        )}
      </div>

      {/* ===== INPUT SECTION ===== */}
      <div className="border-t border-gray-200 bg-white px-8 py-6 shadow-lg">
        <form onSubmit={sendMessage} className="space-y-3">
          {/* Suggestion Chips */}
          {state.suggestions.length > 0 && (
            <div className="flex flex-wrap gap-2 pb-3 border-b border-gray-100">
              {state.suggestions.slice(0, 4).map((suggestion, index) => (
                <button
                  key={index}
                  type="button"
                  onClick={() => selectSuggestion(suggestion)}
                  className="px-4 py-2 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-full text-blue-700 font-medium text-sm transition-all hover:border-blue-400 hover:shadow-sm"
                >
                  💊 {suggestion}
                </button>
              ))}
            </div>
          )}

          {/* Input Field */}
          <div className="flex items-center space-x-3">
            <input
              ref={inputRef}
              type="text"
              value={state.inputValue}
              onChange={handleInputChange}
              placeholder="Describe your symptoms…"
              className="flex-1 px-5 py-4 text-gray-900 text-base border-2 border-gray-200 rounded-full focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100 transition-all disabled:bg-gray-100 disabled:cursor-not-allowed placeholder-gray-400"
              disabled={state.isLoading}
              autoComplete="off"
            />

            <button
              type="submit"
              disabled={state.isLoading || !state.inputValue.trim()}
              className="flex-shrink-0 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 disabled:from-gray-400 disabled:to-gray-500 text-white font-bold px-8 py-4 rounded-full transition-all transform hover:shadow-lg active:scale-95 disabled:cursor-not-allowed disabled:shadow-none flex items-center justify-center text-lg"
            >
              {state.isLoading ? '⏳' : '→'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/**
 * ChatMessage Component
 * Renders individual messages with professional styling
 */
interface ChatMessageProps {
  message: Message;
  index: number;
}

const ChatMessage: React.FC<ChatMessageProps> = ({ message, index }) => {
  const isUser = message.role === 'user';

  if (isUser) {
    return (
      <div className="flex justify-end slide-up" style={{ animationDelay: `${index * 150}ms` }}>
        <div className="flex flex-col items-end max-w-xs">
          <div className="bg-gradient-to-br from-blue-600 to-indigo-600 text-white rounded-2xl rounded-tr-none px-6 py-4 shadow-md hover:shadow-lg transition-shadow">
            <p className="text-base font-medium leading-relaxed">{message.content}</p>
          </div>
          <p className="text-xs text-gray-500 mt-2 font-medium">
            {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex justify-start slide-up" style={{ animationDelay: `${index * 150}ms` }}>
      <div className="flex gap-4 w-full max-w-3xl">
        {/* Assistant Avatar */}
        <div className="flex-shrink-0">
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-teal-400 to-blue-500 flex items-center justify-center shadow-md text-white font-bold text-lg">
            🤖
          </div>
        </div>

        {/* Message Content */}
        <div className="flex-1 space-y-4">
          {/* Assistant Name and Status */}
          <div className="flex items-center gap-2">
            <span className="font-bold text-gray-900">Health Assists</span>
            <span className="inline-flex items-center gap-1 bg-teal-100 text-teal-700 text-xs font-semibold px-3 py-1 rounded-full">
              <span className="w-2 h-2 bg-teal-500 rounded-full animate-pulse"></span>
              ONLINE
            </span>
          </div>

          {/* Assistant Response Text */}
          {message.assistantResponse && (
            <div className="bg-gray-50 rounded-2xl rounded-tl-none border border-gray-200 px-6 py-4 shadow-sm">
              <p className="text-base text-gray-800 font-medium leading-relaxed">{message.assistantResponse}</p>
            </div>
          )}

          {/* Recommended Tests Section */}
          {message.tests && message.tests.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-gray-900">Recommended Diagnostic Tests</h3>
              </div>

              {/* Test Cards Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {message.tests.slice(0, 4).map((test, testIdx) => (
                  <TestRecommendationCard 
                    key={test.id} 
                    test={test} 
                    index={testIdx}
                    onBook={() => {}} 
                  />
                ))}
              </div>
            </div>
          )}

          {/* Disclaimer */}
          {message.disclaimer && (
            <div className="bg-amber-50 border-l-4 border-amber-400 rounded-lg px-5 py-4">
              <p className="text-xs text-amber-900 font-medium leading-relaxed">
                ⚠️ {message.disclaimer}
              </p>
            </div>
          )}

          <p className="text-xs text-gray-500 font-medium">
            {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </p>
        </div>
      </div>
    </div>
  );
};

/**
 * LoadingIndicator Component
 */
const LoadingIndicator: React.FC = () => {
  return (
    <div className="flex justify-start slide-up">
      <div className="bg-gray-50 rounded-2xl rounded-tl-none shadow-sm border border-gray-100 px-6 py-5">
        <div className="flex items-center space-x-4">
          <div className="flex items-center space-x-2">
            <span className="w-3 h-3 bg-blue-500 rounded-full typing-indicator"><span></span></span>
            <span className="w-3 h-3 bg-blue-500 rounded-full typing-indicator"><span></span></span>
            <span className="w-3 h-3 bg-blue-500 rounded-full typing-indicator"><span></span></span>
          </div>
          <p className="text-gray-700 font-medium">Analyzing your symptoms…</p>
        </div>
      </div>
    </div>
  );
};

/**
 * ErrorMessage Component
 */
interface ErrorMessageProps {
  error: string;
}

const ErrorMessage: React.FC<ErrorMessageProps> = ({ error }) => {
  return (
    <div className="flex justify-start slide-up">
      <div className="bg-red-50 rounded-2xl rounded-tl-none border-l-4 border-red-400 px-6 py-5 max-w-md shadow-sm">
        <div className="flex items-start space-x-4">
          <span className="text-2xl flex-shrink-0">⚠️</span>
          <div>
            <p className="text-red-900 text-sm font-bold">Something went wrong</p>
            <p className="text-red-700 text-sm mt-2 leading-relaxed">{error}</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DiagnosticChatbot;
