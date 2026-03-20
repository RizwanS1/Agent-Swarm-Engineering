import { useState, useEffect, useRef } from "react";
import { useParams, Link } from "wouter";
import { AppLayout } from "@/components/layout";
import { 
  useGetSession, 
  useGetSessionMessages, 
  useStartSession, 
  useAddUserMessage 
} from "@workspace/api-client-react";
import { ArrowLeft, Play, Send, Activity, Terminal, CircleDashed, CheckCircle2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { useQueryClient } from "@tanstack/react-query";

export default function SessionDetail() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  
  // Refetch every 2s if running
  const { data: session, isLoading: loadingSession } = useGetSession(id || "", {
    query: {
      refetchInterval: (query) => query.state.data?.status === 'running' ? 2000 : false
    }
  });

  const { data: messages = [], isLoading: loadingMessages } = useGetSessionMessages(id || "", {
    query: {
      refetchInterval: () => session?.status === 'running' ? 2000 : false
    }
  });

  const startMutation = useStartSession();
  const addMsgMutation = useAddUserMessage();

  const [inputMsg, setInputMsg] = useState("");
  const [isStartOpen, setIsStartOpen] = useState(false);
  const [startPrompt, setStartPrompt] = useState("");
  const [rounds, setRounds] = useState(3);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  if (loadingSession || loadingMessages) {
    return (
      <AppLayout>
        <div className="flex h-full items-center justify-center">
          <Activity className="w-8 h-8 text-primary animate-pulse" />
        </div>
      </AppLayout>
    );
  }

  if (!session) {
    return (
      <AppLayout>
        <div className="p-8 text-center text-muted-foreground">Session not found.</div>
      </AppLayout>
    );
  }

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputMsg.trim()) return;
    
    const msg = inputMsg;
    setInputMsg("");
    
    await addMsgMutation.mutateAsync({ sessionId: session.id, data: { content: msg } });
    queryClient.invalidateQueries({ queryKey: [`/api/sessions/${session.id}/messages`] });
  };

  const handleStart = async () => {
    if (!startPrompt.trim()) return;
    await startMutation.mutateAsync({ 
      sessionId: session.id, 
      data: { prompt: startPrompt, rounds } 
    });
    setIsStartOpen(false);
    setStartPrompt("");
    queryClient.invalidateQueries({ queryKey: [`/api/sessions/${session.id}`] });
  };

  const statusColors = {
    idle: "text-muted-foreground",
    running: "text-primary glow-primary-sm",
    completed: "text-green-400",
    paused: "text-yellow-400"
  };

  const statusIcons = {
    idle: CircleDashed,
    running: Activity,
    completed: CheckCircle2,
    paused: CircleDashed
  };

  const StatusIcon = statusIcons[session.status];

  return (
    <AppLayout>
      <div className="flex flex-col h-[calc(100vh)]">
        {/* Header */}
        <header className="flex-shrink-0 h-16 border-b border-border/50 bg-card/50 backdrop-blur-md px-6 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-4">
            <Link href="/sessions" className="p-2 -ml-2 rounded-lg hover:bg-white/5 text-muted-foreground hover:text-white transition-colors">
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div className="w-px h-6 bg-border"></div>
            <div>
              <h1 className="font-display font-bold text-white flex items-center gap-2">
                {session.title}
                <span className={cn("text-xs font-mono px-2 py-0.5 rounded border border-current flex items-center gap-1 uppercase", statusColors[session.status])}>
                  <StatusIcon className={cn("w-3 h-3", session.status === 'running' && 'animate-spin-slow')} />
                  {session.status}
                </span>
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex -space-x-2">
              {/* Agent avatars placeholder - ideally we'd fetch the specific agents but we have IDs. 
                  In a real app we'd map agentIds to the agents list. Assuming we have them in messages */}
              {Array.from(new Set(messages.filter(m => m.role === 'assistant').map(m => m.agentAvatar))).slice(0, 3).map((avatar, i) => (
                 <div key={i} className="w-8 h-8 rounded bg-background border border-border flex items-center justify-center text-sm z-10 relative">{avatar}</div>
              ))}
            </div>
            
            {session.status !== 'running' && (
              <button 
                onClick={() => setIsStartOpen(true)}
                className="flex items-center gap-2 bg-primary hover:bg-primary/90 text-primary-foreground px-4 py-2 text-sm rounded-lg font-medium transition-all shadow-lg shadow-primary/20"
              >
                <Play className="w-4 h-4" /> Start Discussion
              </button>
            )}
          </div>
        </header>

        {/* Chat Area */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-transparent relative scroll-smooth">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-muted-foreground/50 font-mono text-sm">
              <Terminal className="w-12 h-12 mb-4 opacity-50" />
              SESSION INITIALIZED. AWAITING START COMMAND...
            </div>
          ) : (
            <div className="max-w-4xl mx-auto space-y-6">
              {messages.map((msg, idx) => {
                const isSystem = msg.role === 'system';
                const isUser = msg.role === 'user';
                
                if (isSystem) {
                  return (
                    <div key={msg.id} className="flex justify-center my-8">
                      <div className="px-4 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs font-mono text-muted-foreground flex items-center gap-2">
                        <Activity className="w-3 h-3" />
                        {msg.content}
                      </div>
                    </div>
                  );
                }

                return (
                  <motion.div 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    key={msg.id} 
                    className={cn(
                      "flex gap-4",
                      isUser ? "flex-row-reverse" : ""
                    )}
                  >
                    <div className={cn(
                      "flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center text-xl shadow-lg border",
                      isUser ? "bg-secondary border-border" : "border-border/50"
                    )} style={!isUser ? { backgroundColor: `${msg.agentColor}20`, borderColor: `${msg.agentColor}40` } : {}}>
                      {isUser ? '👤' : msg.agentAvatar}
                    </div>

                    <div className={cn("flex flex-col max-w-[80%]", isUser ? "items-end" : "items-start")}>
                      <div className="flex items-center gap-2 mb-1.5 px-1">
                        <span className="text-sm font-bold" style={{ color: isUser ? '#E5E5E5' : msg.agentColor }}>
                          {isUser ? 'You' : msg.agentName}
                        </span>
                        {!isUser && (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/5 text-muted-foreground border border-white/5">
                            {msg.agentRole}
                          </span>
                        )}
                        <span className="text-[10px] text-muted-foreground/50 font-mono">
                          {format(new Date(msg.createdAt), 'HH:mm')}
                        </span>
                      </div>
                      
                      <div className={cn(
                        "p-4 rounded-2xl text-sm leading-relaxed prose prose-invert max-w-none shadow-sm",
                        isUser 
                          ? "bg-secondary border border-border text-foreground rounded-tr-sm" 
                          : "bg-card/80 border border-border/50 rounded-tl-sm backdrop-blur-sm"
                      )}>
                        {/* Super simple markdown-ish rendering for display */}
                        {msg.content.split('\n').map((line, i) => (
                          <p key={i} className="mb-2 last:mb-0 min-h-[1rem]">
                            {line.startsWith('```') ? (
                              <span className="block p-3 my-2 bg-black/40 rounded font-mono text-xs text-primary/80 overflow-x-auto border border-white/5">
                                {line}
                              </span>
                            ) : line}
                          </p>
                        ))}
                      </div>
                    </div>
                  </motion.div>
                );
              })}
              
              {session.status === 'running' && (
                <div className="flex gap-4 opacity-50 animate-pulse">
                  <div className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center">
                    <Activity className="w-5 h-5 text-muted-foreground" />
                  </div>
                  <div className="p-4 rounded-2xl bg-white/5 border border-white/10 w-48 h-12 flex items-center px-4 gap-2">
                    <div className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce" />
                    <div className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce [animation-delay:0.2s]" />
                    <div className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce [animation-delay:0.4s]" />
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Input Area */}
        <div className="flex-shrink-0 p-4 bg-card/80 backdrop-blur border-t border-border/50">
          <div className="max-w-4xl mx-auto relative">
            <form onSubmit={handleSend} className="relative flex items-end gap-2">
              <textarea
                value={inputMsg}
                onChange={(e) => setInputMsg(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend(e);
                  }
                }}
                placeholder="Send a message to guide the discussion..."
                className="w-full bg-black/30 border border-border rounded-xl pl-4 pr-14 py-4 text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none resize-none max-h-32 min-h-[56px] scrollbar-thin transition-all"
                rows={1}
              />
              <button 
                type="submit"
                disabled={!inputMsg.trim() || addMsgMutation.isPending}
                className="absolute right-2 bottom-2 p-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
            <div className="text-center mt-2 text-[10px] font-mono text-muted-foreground uppercase">
              Press Enter to send, Shift+Enter for new line
            </div>
          </div>
        </div>
      </div>

      {/* Start Session Dialog */}
      <AnimatePresence>
        {isStartOpen && (
          <motion.div 
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          >
            <motion.div 
              initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }}
              className="w-full max-w-lg bg-card border border-border/50 rounded-2xl shadow-2xl overflow-hidden"
            >
              <div className="p-6 border-b border-border/50">
                <h2 className="text-xl font-display font-bold">Start AI Discussion</h2>
                <p className="text-sm text-muted-foreground mt-1">Provide the initial prompt to kick off the collaboration.</p>
              </div>
              <div className="p-6 space-y-6">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Initial Prompt / Task</label>
                  <textarea 
                    value={startPrompt}
                    onChange={(e) => setStartPrompt(e.target.value)}
                    className="w-full h-32 bg-black/20 border border-border rounded-lg p-3 text-sm focus:border-primary outline-none resize-none"
                    placeholder="E.g. Analyze the current codebase and propose an architecture for the new payment service."
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium flex justify-between">
                    <span>Number of discussion rounds</span>
                    <span className="text-primary font-mono">{rounds}</span>
                  </label>
                  <input 
                    type="range" min="1" max="10" 
                    value={rounds} onChange={(e) => setRounds(parseInt(e.target.value))}
                    className="w-full accent-primary"
                  />
                  <div className="flex justify-between text-xs text-muted-foreground font-mono">
                    <span>1</span><span>10</span>
                  </div>
                </div>
              </div>
              <div className="p-6 border-t border-border/50 bg-black/20 flex justify-end gap-3">
                <button onClick={() => setIsStartOpen(false)} className="px-4 py-2 text-sm text-muted-foreground hover:text-white">Cancel</button>
                <button 
                  onClick={handleStart}
                  disabled={!startPrompt.trim() || startMutation.isPending}
                  className="px-6 py-2 bg-primary text-primary-foreground text-sm font-medium rounded-lg hover:bg-primary/90 disabled:opacity-50 shadow-lg shadow-primary/20 flex items-center gap-2"
                >
                  {startMutation.isPending ? 'Starting...' : <><Play className="w-4 h-4" /> Start Execution</>}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </AppLayout>
  );
}
