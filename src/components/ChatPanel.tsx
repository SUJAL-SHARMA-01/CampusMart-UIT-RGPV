import { Ban, CheckCheck, Flag, ImagePlus, Send } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { apiRequest, formatINR, formatTimeAgo } from '../lib/api.ts';
import type { ChatMessage, Conversation, User } from '../types.ts';

interface ChatPanelProps {
  user: User;
  token: string;
  socket: Socket | null;
  initialConversationId?: string;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

export function ChatPanel({ user, token, socket, initialConversationId, onToast }: ChatPanelProps) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(initialConversationId || null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadConversations = async () => {
    try {
      const res = await apiRequest<{ conversations: Conversation[] }>('/api/conversations', { token });
      setConversations(res.conversations);
      if (!selectedId && res.conversations.length > 0) {
        setSelectedId(initialConversationId || res.conversations[0].id);
      }
    } catch (err: any) {
      onToast(err.message || 'Failed to load conversations', 'error');
    }
  };

  const loadMessages = async (convId: string) => {
    try {
      setLoadingMsgs(true);
      const res = await apiRequest<{ conversation: Conversation; messages: ChatMessage[] }>(
        `/api/conversations/${convId}/messages`,
        { token }
      );
      setMessages(res.messages);
      setConversations((prev) =>
        prev.map((c) => (c.id === convId ? { ...c, unreadCount: 0 } : c))
      );
    } catch (err: any) {
      onToast(err.message || 'Failed to load messages', 'error');
    } finally {
      setLoadingMsgs(false);
    }
  };

  useEffect(() => {
    loadConversations();
  }, [token]);

  useEffect(() => {
    if (initialConversationId) {
      setSelectedId(initialConversationId);
    }
  }, [initialConversationId]);

  useEffect(() => {
    if (!selectedId) return;
    loadMessages(selectedId);
    socket?.emit('conversation:join', selectedId);
    return () => {
      socket?.emit('conversation:leave', selectedId);
    };
  }, [selectedId, socket]);

  useEffect(() => {
    if (!socket) return;

    const handleNewMessage = (msg: ChatMessage) => {
      if (msg.conversationId === selectedId) {
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      }
      loadConversations();
    };

    const handleRead = (payload: { conversationId: string; readerId: string }) => {
      if (payload.conversationId === selectedId && payload.readerId !== user.id) {
        setMessages((prev) => prev.map((m) => ({ ...m, isRead: 1 })));
      }
    };

    socket.on('message:new', handleNewMessage);
    socket.on('message:read', handleRead);
    return () => {
      socket.off('message:new', handleNewMessage);
      socket.off('message:read', handleRead);
    };
  }, [socket, selectedId, user.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const activeConv = conversations.find((c) => c.id === selectedId) || null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !text.trim()) return;
    const content = text.trim();
    setText('');
    try {
      const res = await apiRequest<{ message: ChatMessage }>(`/api/conversations/${selectedId}/messages`, {
        method: 'POST',
        token,
        body: { content },
      });
      setMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
      loadConversations();
    } catch (err: any) {
      onToast(err.message || 'Failed to send message', 'error');
    }
  };

  const handleImageShare = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedId) return;
    const formData = new FormData();
    formData.append('images', file);
    try {
      setUploadingImg(true);
      const up = await apiRequest<{ urls: string[] }>('/api/upload', {
        method: 'POST',
        token,
        body: formData,
        isFormData: true,
      });
      if (up.urls[0]) {
        const res = await apiRequest<{ message: ChatMessage }>(`/api/conversations/${selectedId}/messages`, {
          method: 'POST',
          token,
          body: { content: '', imageUrl: up.urls[0] },
        });
        setMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
      }
    } catch (err: any) {
      onToast(err.message || 'Failed to share image', 'error');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleToggleBlock = async () => {
    if (!activeConv) return;
    try {
      const res = await apiRequest<{ blockedBy: string | null }>(`/api/conversations/${activeConv.id}/block`, {
        method: 'POST',
        token,
      });
      setConversations((prev) =>
        prev.map((c) => (c.id === activeConv.id ? { ...c, blockedBy: res.blockedBy } : c))
      );
      onToast(res.blockedBy ? 'Conversation blocked.' : 'Conversation unblocked.', 'success');
    } catch (err: any) {
      onToast(err.message || 'Action failed', 'error');
    }
  };

  const handleReportUser = async () => {
    if (!activeConv) return;
    const otherId = activeConv.buyerId === user.id ? activeConv.sellerId : activeConv.buyerId;
    try {
      await apiRequest('/api/reports', {
        method: 'POST',
        token,
        body: {
          targetType: 'user',
          targetUserId: otherId,
          reason: 'Inappropriate chat behavior',
          details: `Reported from conversation on product ${activeConv.productTitle}`,
        },
      });
      onToast('User reported to CampusMart administrators.', 'success');
    } catch (err: any) {
      onToast(err.message || 'Failed to submit report', 'error');
    }
  };

  if (conversations.length === 0) {
    return (
      <div className="p-10 text-center bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl">
        <p className="text-sm font-medium text-[#0F1E36] dark:text-white mb-1">No conversations yet</p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Open any listing and click Chat with Seller to start a product-specific conversation.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] rounded-xl overflow-hidden min-h-[520px]">
      {/* Thread List */}
      <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-[#1E2D45] overflow-y-auto max-h-[520px]">
        {conversations.map((conv) => {
          const otherName = conv.buyerId === user.id ? conv.sellerName : conv.buyerName;
          const otherBranch = conv.buyerId === user.id ? conv.sellerBranch : conv.buyerBranch;
          const active = conv.id === selectedId;
          return (
            <button
              key={conv.id}
              type="button"
              onClick={() => setSelectedId(conv.id)}
              className={`w-full p-4 text-left border-b border-slate-100 dark:border-[#1E2D45] transition-colors flex items-start justify-between gap-3 ${
                active ? 'bg-emerald-50/70 dark:bg-emerald-950/30' : 'hover:bg-slate-50 dark:hover:bg-[#16233A]'
              }`}
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#0F1E36] dark:text-white truncate">{otherName}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {conv.productTitle} · {otherBranch}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 truncate mt-1">
                  {conv.lastMessage || 'Conversation started'}
                </p>
              </div>
              <div className="text-right shrink-0">
                <span className="text-[10px] font-mono text-slate-400 block">
                  {formatTimeAgo(conv.lastMessageAt)}
                </span>
                {conv.unreadCount > 0 && (
                  <span className="mt-1 inline-block px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-emerald-700 text-white rounded">
                    {conv.unreadCount}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Chat Thread */}
      <div className="lg:col-span-8 flex flex-col h-[520px]">
        {activeConv ? (
          <>
            <div className="px-4 py-3 border-b border-slate-200 dark:border-[#1E2D45] flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#0F1E36] dark:text-white truncate">
                  {activeConv.buyerId === user.id ? activeConv.sellerName : activeConv.buyerName}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {activeConv.productTitle} · <span className="font-mono">{formatINR(activeConv.productPrice)}</span>
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleToggleBlock}
                  className="px-2.5 py-1.5 text-xs border border-slate-200 dark:border-[#1E2D45] rounded-lg inline-flex items-center gap-1 hover:text-rose-600"
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>{activeConv.blockedBy === user.id ? 'Unblock' : 'Block'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleReportUser}
                  className="px-2.5 py-1.5 text-xs border border-slate-200 dark:border-[#1E2D45] rounded-lg inline-flex items-center gap-1 hover:text-rose-600"
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span>Report</span>
                </button>
              </div>
            </div>

            <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-slate-50/60 dark:bg-[#0A1220]/60">
              {loadingMsgs ? (
                <p className="text-xs text-slate-400 text-center py-8">Loading messages...</p>
              ) : messages.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8">
                  Send a message to coordinate pickup or discuss product condition.
                </p>
              ) : (
                messages.map((m) => {
                  const mine = m.senderId === user.id;
                  return (
                    <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[78%] rounded-xl px-3.5 py-2.5 text-sm ${
                          mine
                            ? 'bg-[#0F1E36] dark:bg-emerald-700 text-white'
                            : 'bg-white dark:bg-[#111C2F] border border-slate-200 dark:border-[#1E2D45] text-slate-800 dark:text-slate-100'
                        }`}
                      >
                        {m.imageUrl && (
                          <img
                            src={m.imageUrl}
                            alt="Shared attachment"
                            referrerPolicy="no-referrer"
                            className="rounded-lg mb-2 max-h-48 object-cover"
                          />
                        )}
                        {m.content && <p className="whitespace-pre-wrap break-words">{m.content}</p>}
                        <div className="mt-1 flex items-center justify-end gap-1 text-[10px] opacity-70 font-mono tabular-nums">
                          <span>
                            {new Date(m.createdAt).toLocaleTimeString('en-IN', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          {mine && <CheckCheck className={`w-3 h-3 ${m.isRead ? 'text-emerald-300' : ''}`} />}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            {activeConv.blockedBy ? (
              <div className="p-3 text-center text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/30 border-t border-slate-200 dark:border-[#1E2D45]">
                Messaging is paused because this conversation is blocked.
              </div>
            ) : (
              <form
                onSubmit={handleSend}
                className="p-3 border-t border-slate-200 dark:border-[#1E2D45] flex items-center gap-2"
              >
                <label className="p-2 rounded-lg border border-slate-200 dark:border-[#1E2D45] cursor-pointer text-slate-500 hover:text-emerald-700">
                  <ImagePlus className="w-4 h-4" />
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploadingImg}
                    onChange={handleImageShare}
                    className="hidden"
                  />
                </label>
                <input
                  type="text"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Write a message..."
                  className="flex-1 px-3 py-2 bg-slate-50 dark:bg-[#0A1220] border border-slate-200 dark:border-[#1E2D45] rounded-lg text-sm focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!text.trim()}
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium rounded-lg disabled:opacity-40 inline-flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send</span>
                </button>
              </form>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
}
