import { AppLayout } from "@/components/layout";
import { Link } from "wouter";
import { Users, MessageSquare, Terminal, ArrowRight, Activity, Zap } from "lucide-react";
import { useListAgents, useListSessions } from "@workspace/api-client-react";
import { motion } from "framer-motion";

export default function Dashboard() {
  const { data: agents = [], isLoading: loadingAgents } = useListAgents();
  const { data: sessions = [], isLoading: loadingSessions } = useListSessions();

  const activeSessions = sessions.filter(s => s.status === 'running');

  return (
    <AppLayout>
      <div className="max-w-5xl mx-auto p-8">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-12"
        >
          <h1 className="text-4xl font-display font-bold mb-4 text-white">System <span className="text-primary">Overview</span></h1>
          <p className="text-muted-foreground font-mono">STATUS: <span className="text-green-400">ONLINE</span> // AI Engineering Core</p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="glass-panel p-6 rounded-2xl relative overflow-hidden group"
          >
            <div className="absolute -right-6 -top-6 w-24 h-24 bg-primary/20 blur-2xl rounded-full group-hover:bg-primary/30 transition-all" />
            <div className="flex items-center gap-4 mb-4">
              <div className="p-3 bg-primary/10 rounded-xl">
                <Users className="w-6 h-6 text-primary" />
              </div>
              <div>
                <h3 className="text-sm font-medium text-muted-foreground">Total Agents</h3>
                <div className="text-3xl font-display font-bold">{loadingAgents ? "-" : agents.length}</div>
              </div>
            </div>
            <Link href="/team" className="text-sm text-primary flex items-center gap-1 hover:gap-2 transition-all w-max">
              Manage Roster <ArrowRight className="w-4 h-4" />
            </Link>
          </motion.div>

          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="glass-panel p-6 rounded-2xl relative overflow-hidden group"
          >
            <div className="absolute -right-6 -top-6 w-24 h-24 bg-accent/20 blur-2xl rounded-full group-hover:bg-accent/30 transition-all" />
            <div className="flex items-center gap-4 mb-4">
              <div className="p-3 bg-accent/10 rounded-xl">
                <Activity className="w-6 h-6 text-accent" />
              </div>
              <div>
                <h3 className="text-sm font-medium text-muted-foreground">Active Sessions</h3>
                <div className="text-3xl font-display font-bold">{loadingSessions ? "-" : activeSessions.length}</div>
              </div>
            </div>
            <Link href="/sessions" className="text-sm text-accent flex items-center gap-1 hover:gap-2 transition-all w-max">
              View Activity <ArrowRight className="w-4 h-4" />
            </Link>
          </motion.div>

          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="glass-panel p-6 rounded-2xl relative overflow-hidden group border-primary/20 bg-primary/5"
          >
            <div className="absolute inset-0 bg-[url('/images/terminal-bg.png')] opacity-30 mix-blend-overlay" />
            <div className="relative z-10 flex flex-col h-full justify-between">
              <div className="flex items-start justify-between">
                <div className="p-3 bg-white/5 rounded-xl">
                  <Zap className="w-6 h-6 text-yellow-400" />
                </div>
                <div className="px-2 py-1 bg-yellow-400/10 text-yellow-400 text-xs font-mono rounded">
                  READY
                </div>
              </div>
              <div className="mt-4">
                <h3 className="text-lg font-bold mb-1">Quick Start</h3>
                <Link href="/sessions" className="inline-flex items-center justify-center w-full py-2.5 mt-2 bg-primary text-primary-foreground font-semibold rounded-xl hover:bg-primary/90 transition-colors shadow-lg shadow-primary/20">
                  New Session
                </Link>
              </div>
            </div>
          </motion.div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="space-y-4">
            <h2 className="text-xl font-display font-bold flex items-center gap-2">
              <Terminal className="w-5 h-5 text-muted-foreground" />
              Recent System Logs
            </h2>
            <div className="glass-panel rounded-xl p-4 font-mono text-sm text-muted-foreground space-y-2 max-h-64 overflow-y-auto">
              {sessions.slice(0, 5).map(s => (
                <div key={s.id} className="flex gap-3">
                  <span className="text-primary/70">[{new Date(s.updatedAt).toLocaleTimeString()}]</span>
                  <span>Session '{s.title}' is <span className="text-white">{s.status}</span></span>
                </div>
              ))}
              {sessions.length === 0 && !loadingSessions && (
                <div className="opacity-50">No logs found. Awaiting input...</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
