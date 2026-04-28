import React, { useState, useRef, useEffect } from 'react';
import { Bot, Send, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Character } from '@/poetry/characters';

interface PoetAssistantProps {
  poet: Character;
  welcomeText?: string;
}

const PoetAssistant: React.FC<PoetAssistantProps> = ({ poet, welcomeText }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [showWelcome, setShowWelcome] = useState(Boolean(welcomeText));
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'assistant'; content: string }>>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async () => {
    if (!input.trim()) return;

    const newMessages = [...messages, { role: 'user' as const, content: input }];
    setMessages(newMessages);
    setInput('');
    setIsLoading(true);

    try {
      const response = await fetch('/api/poet/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          poetId: poet.id,
          poetName: poet.name,
          dynasty: poet.dynasty,
          history: newMessages.slice(-10), // 发送最近10条消息作为上下文
          userText: input,
        }),
      });

      if (!response.ok || !response.body) {
        throw new Error('API请求失败');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let done = false;
      let fullResponse = '';
      let buffer = '';

      setMessages(prev => [...prev, { role: 'assistant', content: '' }]);

      while (!done) {
        const { value, done: streamDone } = await reader.read();
        done = streamDone;
        const chunk = decoder.decode(value, { stream: !done });
        buffer += chunk;

        // Parse SSE format: data: {...}
        const lines = buffer.split('\n');
        buffer = lines.pop() || ''; // Keep incomplete line in buffer

        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed.startsWith('data:')) {
            const payload = trimmed.slice(5).trim();
            if (payload && payload !== '[DONE]') {
              try {
                const json = JSON.parse(payload);
                const delta = json?.delta || '';
                if (delta) {
                  fullResponse += delta;
                }
                if (json?.done) {
                  done = true;
                }
              } catch {
                // If not valid JSON, treat as plain text
                fullResponse += payload;
              }
            }
          }
        }

        setMessages(prev => {
          const lastMessage = prev[prev.length - 1];
          if (lastMessage.role === 'assistant') {
            lastMessage.content = fullResponse;
            return [...prev.slice(0, -1), lastMessage];
          }
          return prev;
        });
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : '未知错误';
      setMessages(prev => [...prev, { role: 'assistant', content: `抱歉，出错了: ${errorMessage}` }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <button
        onClick={() => {
          setIsOpen(true);
          setShowWelcome(false);
        }}
        className={cn(
          'fixed bottom-8 right-8 z-50 w-16 h-16 rounded-full bg-gradient-to-br from-sky-500 to-indigo-600 text-white flex items-center justify-center shadow-2xl shadow-indigo-500/30 transition-all duration-300',
          'hover:scale-110 hover:shadow-indigo-500/50',
          isOpen && 'scale-0 opacity-0 pointer-events-none'
        )}
      >
        <Bot size={32} />
      </button>

      {welcomeText && showWelcome && !isOpen && (
        <div className="fixed bottom-28 right-8 z-50 w-[280px] rounded-2xl border border-white/15 bg-slate-900/80 px-4 py-3 text-lg leading-relaxed text-white shadow-2xl shadow-indigo-900/40 backdrop-blur-xl">
          <button
            onClick={() => setShowWelcome(false)}
            className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-slate-700 text-white/70 hover:text-white flex items-center justify-center"
          >
            <X size={14} />
          </button>
          {welcomeText}
          <div className="absolute -bottom-2 right-8 w-4 h-4 rotate-45 bg-slate-900/80 border-r border-b border-white/15" />
        </div>
      )}

      <div
        className={cn(
          'fixed bottom-8 right-8 z-50 w-[400px] h-[600px] rounded-3xl bg-slate-800/60 backdrop-blur-xl border border-white/10 shadow-2xl shadow-indigo-900/50 flex flex-col overflow-hidden transition-all duration-300',
          !isOpen && 'scale-0 opacity-0 origin-bottom-right pointer-events-none'
        )}
      >
        <div className="flex items-center justify-between p-4 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-sky-500 to-indigo-600 flex items-center justify-center">
              <Bot size={20} className="text-white" />
            </div>
            <div className="font-bold text-white text-xl">ai唐诗学习助手</div>
          </div>
          <button onClick={() => setIsOpen(false)} className="p-2 rounded-full hover:bg-white/10 text-white/70 hover:text-white">
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 p-4 space-y-4 overflow-y-auto">
          {messages.map((msg, index) => (
            <div key={index} className={cn('flex items-start gap-3', msg.role === 'user' ? 'justify-end' : 'justify-start')}>
              {msg.role === 'assistant' && <div className="w-8 h-8 rounded-full bg-indigo-500 shrink-0 mt-1" />}
              <div
                className={cn(
                  'max-w-[80%] rounded-2xl px-4 py-3 text-lg leading-relaxed',
                  msg.role === 'user' ? 'bg-sky-500 text-white rounded-br-none' : 'bg-slate-700 text-white/90 rounded-bl-none'
                )}
              >
                {msg.content}
              </div>
            </div>
          ))}
          {isLoading && (
             <div className="flex items-start gap-3 justify-start">
               <div className="w-8 h-8 rounded-full bg-indigo-500 shrink-0 mt-1" />
               <div className="bg-slate-700 text-white/90 rounded-2xl rounded-bl-none px-4 py-3 text-lg">
                 <div className="flex items-center gap-1.5">
                   <span className="h-2 w-2 bg-white/50 rounded-full animate-pulse delay-0" />
                   <span className="h-2 w-2 bg-white/50 rounded-full animate-pulse delay-150" />
                   <span className="h-2 w-2 bg-white/50 rounded-full animate-pulse delay-300" />
                 </div>
               </div>
             </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        <div className="p-4 border-t border-white/10">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSend()}
              placeholder={`问一些关于${poet.name}的事...`}
              className="w-full bg-slate-700/50 border border-white/15 rounded-full px-4 py-2.5 text-lg text-white placeholder:text-white/40 outline-none focus:ring-2 focus:ring-sky-400/50"
            />
            <button
              onClick={handleSend}
              disabled={isLoading || !input.trim()}
              className="w-10 h-10 rounded-full bg-sky-500 text-white flex items-center justify-center shrink-0 transition-opacity disabled:opacity-50"
            >
              <Send size={18} />
            </button>
          </div>
        </div>
      </div>
    </>
  );
};

export default PoetAssistant;
