import { useState } from "react";
import { AppLayout } from "@/components/layout";
import { useListSessions, useCreateSession, useDeleteSession, useListAgents } from "@workspace/api-client-react";
import { Plus, MessageSquare, Trash2, ArrowRight, Activity, Clock } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { cn } from "@/lib/utils";

const sessionSchema = z.object({
  title: z.string().min(1, "Title is required"),
  description: z.string().min(1, "Description is required"),
  agentIds: z.array(z.string()).min(1, "Select at least one agent"),
});

export default function Sessions() {
  const queryClient = useQueryClient();
  const { data: sessions = [], isLoading } = useListSessions();
  const { data: agents = [] } = useListAgents();
  const createMutation = useCreateSession();
  const deleteMutation = useDeleteSession();

  const [isDialogOpen, setIsDialogOpen] = useState(false);

  const form = useForm<z.infer<typeof sessionSchema>>({
    resolver: zodResolver(sessionSchema),
    defaultValues: {
      title: "",
      description: "",
      agentIds: []
    }
  });

  const onSubmit = async (data: z.infer<typeof sessionSchema>) => {
    await createMutation.mutateAsync({ data });
    queryClient.invalidateQueries({ queryKey: ["/api/sessions"] });
    setIsDialogOpen(false);
    form.reset();
  };

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    if (confirm("Delete this session?")) {
      await deleteMutation.mutateAsync({ sessionId: id });
      queryClient.invalidateQueries({ queryKey: ["/api/sessions"] });
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'running': return 'text-primary bg-primary/10 border-primary/20 glow-primary-sm';
      case 'completed': return 'text-green-400 bg-green-400/10 border-green-400/20';
      case 'paused': return 'text-yellow-400 bg-yellow-400/10 border-yellow-400/20';
      default: return 'text-muted-foreground bg-white/5 border-white/10';
    }
  };

  return (
    <AppLayout>
      <div className="max-w-5xl mx-auto p-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-display font-bold text-white">Active Sessions</h1>
            <p className="text-muted-foreground mt-1 font-mono text-sm">Monitor collaborative AI processes.</p>
          </div>
          <button 
            onClick={() => setIsDialogOpen(true)}
            className="flex items-center gap-2 bg-primary hover:bg-primary/90 text-primary-foreground px-4 py-2.5 rounded-xl font-medium transition-all shadow-lg shadow-primary/20 hover:-translate-y-0.5"
          >
            <Plus className="w-4 h-4" />
            Init Session
          </button>
        </div>

        {isLoading ? (
          <div className="space-y-4">
            {[1, 2, 3].map(i => <div key={i} className="h-24 glass-panel rounded-xl animate-pulse" />)}
          </div>
        ) : sessions.length === 0 ? (
           <div className="text-center py-24 glass-panel rounded-2xl border-dashed border-2 border-border/50">
            <MessageSquare className="w-16 h-16 text-muted-foreground/30 mx-auto mb-4" />
            <h3 className="text-xl font-bold mb-2">No active sessions</h3>
            <p className="text-muted-foreground mb-6 max-w-md mx-auto">Start a new discussion session and assign agents to a task.</p>
            <button onClick={() => setIsDialogOpen(true)} className="text-primary hover:underline font-medium">Create Session +</button>
          </div>
        ) : (
          <div className="space-y-4">
            <AnimatePresence>
              {sessions.map((session, i) => (
                <motion.div
                  key={session.id}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ delay: i * 0.05 }}
                >
                  <Link href={`/sessions/${session.id}`} className="block glass-panel rounded-xl p-5 hover:bg-white/5 transition-all group border border-transparent hover:border-border cursor-pointer">
                    <div className="flex items-center justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                          <h3 className="text-lg font-bold text-white group-hover:text-primary transition-colors">{session.title}</h3>
                          <span className={cn("px-2.5 py-0.5 rounded-full text-xs font-mono border uppercase", getStatusColor(session.status))}>
                            {session.status}
                          </span>
                        </div>
                        <p className="text-muted-foreground text-sm line-clamp-1">{session.description}</p>
                      </div>
                      
                      <div className="flex items-center gap-6">
                        <div className="flex items-center gap-4 text-sm text-muted-foreground font-mono">
                          <span className="flex items-center gap-1.5"><Activity className="w-4 h-4" /> {session.messageCount} msgs</span>
                          <span className="flex items-center gap-1.5"><Clock className="w-4 h-4" /> {formatDistanceToNow(new Date(session.updatedAt))} ago</span>
                        </div>
                        <div className="w-px h-8 bg-border"></div>
                        <div className="flex items-center gap-3">
                          <button onClick={(e) => handleDelete(e, session.id)} className="p-2 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors">
                            <Trash2 className="w-4 h-4" />
                          </button>
                          <ArrowRight className="w-5 h-5 text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-all" />
                        </div>
                      </div>
                    </div>
                  </Link>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}

        {/* Create Dialog */}
        <AnimatePresence>
          {isDialogOpen && (
            <>
              <motion.div 
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50"
                onClick={() => setIsDialogOpen(false)}
              />
              <motion.div 
                initial={{ opacity: 0, scale: 0.95 }} 
                animate={{ opacity: 1, scale: 1 }} 
                exit={{ opacity: 0, scale: 0.95 }}
                className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-lg bg-card border border-border/50 rounded-2xl shadow-2xl z-50 flex flex-col"
              >
                <div className="p-6 border-b border-border/50">
                  <h2 className="text-xl font-display font-bold">Initialize Session</h2>
                </div>
                
                <div className="p-6">
                  <form id="session-form" onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                    <div className="space-y-2">
                      <label className="text-sm font-medium text-white/80">Session Title</label>
                      <input {...form.register("title")} className="w-full bg-black/20 border border-border rounded-lg px-4 py-2.5 text-sm focus:border-primary outline-none" placeholder="e.g. Code Review - auth module" />
                    </div>

                    <div className="space-y-2">
                      <label className="text-sm font-medium text-white/80">Objective / Description</label>
                      <textarea {...form.register("description")} className="w-full h-24 bg-black/20 border border-border rounded-lg px-4 py-2.5 text-sm focus:border-primary outline-none resize-none" placeholder="What are we solving?"></textarea>
                    </div>

                    <div className="space-y-3">
                      <label className="text-sm font-medium text-white/80 flex justify-between">
                        <span>Assign Agents</span>
                        <span className="text-xs text-muted-foreground">{form.watch('agentIds').length} selected</span>
                      </label>
                      <div className="space-y-2 max-h-48 overflow-y-auto pr-2">
                        {agents.map(agent => (
                          <label key={agent.id} className="flex items-center gap-3 p-3 rounded-lg border border-border/50 bg-black/10 hover:bg-white/5 cursor-pointer transition-colors has-[:checked]:border-primary/50 has-[:checked]:bg-primary/5">
                            <input 
                              type="checkbox" 
                              value={agent.id}
                              {...form.register("agentIds")}
                              className="w-4 h-4 rounded border-border text-primary focus:ring-primary/50 bg-black/20"
                            />
                            <div className="w-8 h-8 rounded bg-white/5 flex items-center justify-center text-lg">{agent.avatar}</div>
                            <div className="flex-1">
                              <div className="font-medium text-sm text-white">{agent.name}</div>
                              <div className="text-xs font-mono text-muted-foreground">{agent.role}</div>
                            </div>
                          </label>
                        ))}
                        {agents.length === 0 && (
                          <div className="text-sm text-muted-foreground p-4 text-center border border-dashed border-border rounded-lg">No agents available. Add them in Team Directory first.</div>
                        )}
                      </div>
                    </div>
                  </form>
                </div>

                <div className="p-6 border-t border-border/50 bg-black/20 flex justify-end gap-3 rounded-b-2xl">
                  <button onClick={() => setIsDialogOpen(false)} className="px-5 py-2.5 rounded-xl text-sm font-medium text-white/70 hover:bg-white/5 transition-colors">Cancel</button>
                  <button 
                    type="submit" 
                    form="session-form"
                    disabled={createMutation.isPending}
                    className="bg-primary hover:bg-primary/90 text-primary-foreground px-6 py-2.5 rounded-xl text-sm font-medium shadow-lg shadow-primary/20 transition-all disabled:opacity-50"
                  >
                    {createMutation.isPending ? 'Initializing...' : 'Start Session'}
                  </button>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </div>
    </AppLayout>
  );
}
