import React, { useState, useEffect, useRef } from "react";
import { useParams, Link } from "wouter";
import { AppLayout } from "@/components/layout";
import { 
  useGetSession, 
  useGetSessionMessages, 
  useStartSession, 
  useAddUserMessage,
  useListSessionFiles,
  useContinueSession,
  useStopSession,
} from "@workspace/api-client-react";
import { ArrowLeft, Play, Send, Activity, Terminal, CircleDashed, CheckCircle2, Folder, PauseCircle, StopCircle, ChevronRight } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { useQueryClient } from "@tanstack/react-query";

const getFileIcon = (filename: string) => {
  if (filename.endsWith('.ts') || filename.endsWith('.tsx')) return '🔷';
  if (filename.endsWith('.js') || filename.endsWith('.jsx')) return '🟡';
  if (filename.endsWith('.py')) return '🐍';
  if (filename.endsWith('.json')) return '{ }';
  if (filename.endsWith('.md')) return '📝';
  if (filename.endsWith('.css')) return '🎨';
  if (filename.endsWith('.html')) return '🌐';
  if (filename.endsWith('.sh')) return '⚡';
  return '📄';
};

export default function SessionDetail() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  
  const isActive = (status?: string) => status === 'running' || status === 'paused';

  // Refetch every 2s while running; once more when just paused to grab final messages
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

  const { data: files = [], isLoading: loadingFiles } = useListSessionFiles(id || "", {
    query: {
      refetchInterval: () => session?.status === 'running' ? 2000 : false
    }
  });

  const startMutation = useStartSession();
  const continueMutation = useContinueSession();
  const stopMutation = useStopSession();
  const addMsgMutation = useAddUserMessage();

  const [inputMsg, setInputMsg] = useState("");
  const [isStartOpen, setIsStartOpen] = useState(false);
  const [startPrompt, setStartPrompt] = useState("");
  const [rounds, setRounds] = useState(1);
  const [guidance, setGuidance] = useState("");
  const [continueRounds, setContinueRounds] = useState(1);
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  const [lastFileCount, setLastFileCount] = useState(0);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  // Auto-select most recently updated file
  useEffect(() => {
    if (files.length > 0) {
      const sorted = [...files].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
      
      if (files.length > lastFileCount || !selectedFileId) {
        setSelectedFileId(sorted[0].id);
      }
      setLastFileCount(files.length);
    }
  }, [files, lastFileCount, selectedFileId]);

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

  const handleContinue = async () => {
    await continueMutation.mutateAsync({
      sessionId: session.id,
      data: { guidance: guidance.trim() || undefined, rounds: continueRounds },
    });
    setGuidance("");
    queryClient.invalidateQueries({ queryKey: [`/api/sessions/${session.id}`] });
    queryClient.invalidateQueries({ queryKey: [`/api/sessions/${session.id}/messages`] });
  };

  const handleStop = async () => {
    await stopMutation.mutateAsync({ sessionId: session.id });
    queryClient.invalidateQueries({ queryKey: [`/api/sessions/${session.id}`] });
  };

  const statusColors: Record<string, string> = {
    idle: "text-muted-foreground",
    running: "text-primary glow-primary-sm",
    completed: "text-green-400",
    paused: "text-yellow-400",
  };

  const statusIcons: Record<string, React.ElementType> = {
    idle: CircleDashed,
    running: Activity,
    completed: CheckCircle2,
    paused: PauseCircle,
  };

  const StatusIcon = statusIcons[session.status] ?? CircleDashed;
  const selectedFile = files.find(f => f.id === selectedFileId);

  return (
    <AppLayout>
      <div className="flex flex-col h-screen overflow-hidden">
        {/* Header */}
        <header className="flex-shrink-0 h-16 border-b border-border/50 bg-card/50 backdrop-blur-md px-6 flex items-center justify-between z-20">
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
              {Array.from(new Set(messages.filter(m => m.role === 'assistant').map(m => m.agentAvatar))).slice(0, 3).map((avatar, i) => (
                 <div key={i} className="w-8 h-8 rounded bg-background border border-border flex items-center justify-center text-sm z-10 relative">{avatar}</div>
              ))}
            </div>
            
            {session.status === 'idle' && (
              <button 
                onClick={() => setIsStartOpen(true)}
                className="flex items-center gap-2 bg-primary hover:bg-primary/90 text-primary-foreground px-4 py-2 text-sm rounded-lg font-medium transition-all shadow-lg shadow-primary/20"
              >
                <Play className="w-4 h-4" /> Start Discussion
              </button>
            )}
            {session.status === 'paused' && (
              <button 
                onClick={handleStop}
                disabled={stopMutation.isPending}
                className="flex items-center gap-2 border border-red-800/50 text-red-400 hover:bg-red-900/20 px-4 py-2 text-sm rounded-lg font-medium transition-all"
              >
                <StopCircle className="w-4 h-4" /> Stop Session
              </button>
            )}
          </div>
        </header>

        <div className="flex flex-1 overflow-hidden">
          {/* LEFT PANE: Chat */}
          <div className="flex flex-col w-[60%] border-r border-border/50 bg-background relative">
            <div className="flex-1 overflow-y-auto p-6 space-y-6 scroll-smooth">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-muted-foreground/50 font-mono text-sm">
                  <Terminal className="w-12 h-12 mb-4 opacity-50" />
                  SESSION INITIALIZED. AWAITING START COMMAND...
                </div>
              ) : (
                <div className="max-w-4xl mx-auto space-y-6">
                  {messages.map((msg) => {
                    const isSystem = msg.role === 'system';
                    const isUser = msg.role === 'user';
                    
                    if (isSystem) {
                      if (msg.content.startsWith('__FILE_OP__:')) {
                        const path = msg.content.replace('__FILE_OP__:', '').trim();
                        return (
                          <div key={msg.id} className="flex justify-center my-4">
                            <button 
                              onClick={() => {
                                const file = files.find(f => f.path === path);
                                if (file) setSelectedFileId(file.id);
                              }}
                              className="px-4 py-1.5 rounded-full bg-cyan-950/30 border border-cyan-900/50 text-xs font-mono text-cyan-400 hover:text-cyan-300 hover:bg-cyan-900/40 transition-colors flex items-center gap-2 cursor-pointer shadow-sm"
                            >
                              📄 {msg.agentName} wrote {path}
                            </button>
                          </div>
                        );
                      }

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

            {session.status === 'paused' ? (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex-shrink-0 border-t border-yellow-800/40 bg-yellow-950/20 p-4 z-10"
              >
                <div className="max-w-4xl mx-auto space-y-3">
                  <div className="flex items-center gap-2 text-yellow-400 text-sm font-medium">
                    <PauseCircle className="w-4 h-4" />
                    Round complete — guide the next round
                  </div>
                  <textarea
                    value={guidance}
                    onChange={(e) => setGuidance(e.target.value)}
                    placeholder="Optional: give the team direction, focus, or a new sub-task... (leave blank to let them continue freely)"
                    className="w-full bg-black/30 border border-yellow-800/40 rounded-xl px-4 py-3 text-sm focus:border-yellow-600 focus:ring-1 focus:ring-yellow-600/30 outline-none resize-none min-h-[72px] max-h-40 transition-all placeholder:text-muted-foreground/50"
                    rows={2}
                  />
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <span className="text-sm text-muted-foreground whitespace-nowrap">Continue for</span>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setContinueRounds(r => Math.max(1, r - 1))}
                          className="w-7 h-7 rounded-md bg-white/5 border border-border hover:bg-white/10 text-sm font-mono transition-colors"
                        >−</button>
                        <span className="w-6 text-center font-mono text-sm font-bold text-yellow-400">{continueRounds}</span>
                        <button
                          onClick={() => setContinueRounds(r => Math.min(10, r + 1))}
                          className="w-7 h-7 rounded-md bg-white/5 border border-border hover:bg-white/10 text-sm font-mono transition-colors"
                        >+</button>
                      </div>
                      <span className="text-sm text-muted-foreground">round{continueRounds !== 1 ? 's' : ''}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={handleStop}
                        disabled={stopMutation.isPending}
                        className="px-4 py-2 text-sm text-red-400 border border-red-800/40 rounded-lg hover:bg-red-900/20 transition-colors disabled:opacity-50"
                      >
                        Stop
                      </button>
                      <button
                        onClick={handleContinue}
                        disabled={continueMutation.isPending}
                        className="flex items-center gap-2 px-5 py-2 bg-yellow-600 hover:bg-yellow-500 text-black text-sm font-semibold rounded-lg transition-colors disabled:opacity-50 shadow-lg shadow-yellow-900/30"
                      >
                        {continueMutation.isPending
                          ? 'Starting...'
                          : <><ChevronRight className="w-4 h-4" /> Continue</>
                        }
                      </button>
                    </div>
                  </div>
                </div>
              </motion.div>
            ) : (
              <div className="flex-shrink-0 p-4 bg-card/80 backdrop-blur border-t border-border/50 z-10 w-full">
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
            )}
          </div>

          {/* RIGHT PANE: File Explorer */}
          <div className="flex flex-col w-[40%] bg-black/20 z-10 h-full">
            {/* File Tree */}
            <div className="flex-shrink-0 h-[40%] border-b border-border/50 flex flex-col bg-card/30">
              <div className="px-4 py-3 flex items-center gap-2 border-b border-border/50 bg-black/20">
                <Folder className="w-4 h-4 text-muted-foreground" />
                <h2 className="text-sm font-semibold font-display tracking-wide text-foreground">Workspace Files</h2>
              </div>
              <div className="flex-1 overflow-y-auto p-2 scroll-smooth">
                {files.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center p-4">
                    <p className="text-xs text-muted-foreground font-mono">No files yet. Agents will create files as they work.</p>
                  </div>
                ) : (
                  <div className="space-y-1">
                    {files.map(file => {
                      const isSelected = selectedFileId === file.id;
                      return (
                        <button
                          key={file.id}
                          onClick={() => setSelectedFileId(file.id)}
                          className={cn(
                            "w-full flex items-center justify-between px-3 py-2 rounded-md text-sm transition-all group",
                            isSelected 
                              ? "bg-primary/10 text-primary" 
                              : "text-muted-foreground hover:bg-white/5 hover:text-foreground"
                          )}
                        >
                          <div className="flex items-center gap-2 truncate">
                            <span className="opacity-80">{getFileIcon(file.path)}</span>
                            <span className="truncate font-mono text-xs">{file.path}</span>
                          </div>
                          <div className="flex-shrink-0 text-[10px] font-mono opacity-50 group-hover:opacity-100 transition-opacity flex items-center gap-1">
                            {file.createdByAgentName}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* File Viewer */}
            <div className="flex-1 overflow-hidden flex flex-col bg-[#0d1117]">
              {selectedFile ? (
                <>
                  <div className="flex items-center justify-between px-4 py-2 border-b border-border/50 bg-black/40">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono text-muted-foreground">{selectedFile.path}</span>
                      {selectedFile.language && (
                        <span className="px-1.5 py-0.5 rounded-sm bg-white/5 text-[10px] font-mono text-muted-foreground border border-white/10 uppercase">
                          {selectedFile.language}
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-muted-foreground font-mono">
                      Last edited by {selectedFile.createdByAgentName}
                    </div>
                  </div>
                  <div className="flex-1 overflow-auto text-sm font-mono leading-6">
                    <table className="border-collapse min-w-full">
                      <tbody>
                        {selectedFile.content.split('\n').map((line, i) => (
                          <tr key={i} className="hover:bg-white/[0.02] group">
                            <td className="sticky left-0 z-10 bg-[#0d1117] group-hover:bg-[#111820] text-right pr-4 pl-4 py-0 text-muted-foreground/30 select-none w-12 min-w-[3rem] text-xs align-top border-r border-white/5">
                              {i + 1}
                            </td>
                            <td className="pl-4 pr-8 py-0 whitespace-pre text-gray-300 align-top">
                              {line || ' '}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <div className="h-full flex items-center justify-center text-muted-foreground/50 font-mono text-xs p-4 text-center">
                  Select a file to view its content
                </div>
              )}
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
      </div>
    </AppLayout>
  );
}
