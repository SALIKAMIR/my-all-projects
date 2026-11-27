import React, { useState } from 'react';
import { MessageSquare, Send } from 'lucide-react';

interface ChatViewProps {
  chatMessages: any[];
  user: { fullName: string };
  onSendMessage: (msg: string) => void;
  connected: boolean;
}

export const ChatView: React.FC<ChatViewProps> = ({
  chatMessages,
  user,
  onSendMessage,
  connected,
}) => {
  const [input, setInput] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    onSendMessage(input);
    setInput('');
  };

  return (
    <div className="panel-elevated rounded-xl h-[640px] flex flex-col overflow-hidden">
      <div className="p-4 border-b border-[var(--border-subtle)] flex items-center justify-between bg-[var(--bg-surface-1)]">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-[var(--accent)]" />
          <span className="text-xs font-semibold text-[var(--text-primary)]">#general-workspace</span>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className={`w-2 h-2 rounded-full ${connected ? 'bg-[var(--accent)]' : 'bg-[var(--status-warning)]'}`} />
          <span className="text-[var(--text-muted)]">
            {connected ? 'Live real-time' : 'Reconnecting…'}
          </span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {chatMessages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-[var(--text-muted)] text-xs">
            <MessageSquare className="w-8 h-8 text-[var(--text-disabled)] mb-2" />
            <span>No messages yet. Start the conversation above.</span>
          </div>
        ) : (
          chatMessages.map((msg) => {
            const isMe = msg.senderName === user.fullName;
            return (
              <div key={msg.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                <div className="flex items-center gap-1.5 mb-1">
                  <span className="text-[11px] font-semibold text-[var(--text-primary)]">{msg.senderName}</span>
                  <span className="text-[10px] text-[var(--text-muted)]">
                    {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <div
                  className={`p-3 rounded-lg text-xs max-w-lg ${isMe ? 'bg-[var(--accent)] text-[#06231f] rounded-br-none' : 'bg-[var(--bg-surface-1)] text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-bl-none'}`}
                >
                  {msg.message}
                </div>
              </div>
            );
          })
        )}
      </div>

      <form onSubmit={handleSubmit} className="p-3 border-t border-[var(--border-subtle)] flex gap-2 bg-[var(--bg-surface-1)]">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type a message to the team…"
          className="flex-1 px-3 py-2 bg-[var(--bg-surface-2)] border border-[var(--border-default)] rounded-lg text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
        />
        <button type="submit" className="btn-base btn-primary">
          <Send className="w-3.5 h-3.5" />
          Send
        </button>
      </form>
    </div>
  );
};
