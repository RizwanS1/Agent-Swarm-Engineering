import { useState } from "react";
import { AppLayout } from "@/components/layout";
import { useListAgents, useCreateAgent, useUpdateAgent, useDeleteAgent } from "@workspace/api-client-react";
import { Plus, Edit2, Trash2, KeyRound, Cpu, Shield, Box, Activity } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { cn } from "@/lib/utils";

const agentSchema = z.object({
  name: z.string().min(1, "Name is required"),
  role: z.string().min(1, "Role is required"),
  roleDescription: z.string().min(1, "Description is required"),
  model: z.string().min(1, "Model is required"),
  provider: z.string().min(1, "Provider is required"),
  apiKey: z.string().optional(),
  color: z.string().default("#3b82f6"),
  avatar: z.string().default("🤖"),
  systemPrompt: z.string().optional(),
});

type AgentFormData = z.infer<typeof agentSchema>;

export default function Team() {
  const queryClient = useQueryClient();
  const { data: agents = [], isLoading } = useListAgents();
  const createMutation = useCreateAgent();
  const updateMutation = useUpdateAgent();
  const deleteMutation = useDeleteAgent();

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const form = useForm<AgentFormData>({
    resolver: zodResolver(agentSchema),
    defaultValues: {
      color: "#06b6d4",
      avatar: "🤖",
      model: "gpt-4o",
      provider: "OpenAI"
    }
  });

  const provider = form.watch("provider");

  const PROVIDER_MODELS: Record<string, { id: string; label: string }[]> = {
    OpenAI: [
      { id: "gpt-4o", label: "GPT-4o" },
      { id: "gpt-4o-mini", label: "GPT-4o Mini" },
      { id: "gpt-4-turbo", label: "GPT-4 Turbo" },
      { id: "o1", label: "o1" },
      { id: "o1-mini", label: "o1 Mini" },
      { id: "o3-mini", label: "o3 Mini" },
    ],
    Anthropic: [
      { id: "claude-3-5-sonnet-20241022", label: "Claude 3.5 Sonnet" },
      { id: "claude-3-5-haiku-20241022", label: "Claude 3.5 Haiku" },
      { id: "claude-3-opus-20240229", label: "Claude 3 Opus" },
    ],
    Google: [
      { id: "gemini-2.0-flash-exp", label: "Gemini 2.0 Flash" },
      { id: "gemini-1.5-pro", label: "Gemini 1.5 Pro" },
      { id: "gemini-1.5-flash", label: "Gemini 1.5 Flash" },
    ],
    Mistral: [
      { id: "mistral-large-latest", label: "Mistral Large" },
      { id: "mistral-medium-latest", label: "Mistral Medium" },
      { id: "mistral-small-latest", label: "Mistral Small" },
      { id: "codestral-latest", label: "Codestral" },
    ],
  };

  const openCreate = () => {
    setEditingId(null);
    form.reset({ color: "#06b6d4", avatar: "🤖", model: "gpt-4o", provider: "OpenAI", name: "", role: "", roleDescription: "", systemPrompt: "", apiKey: "" });
    setIsDialogOpen(true);
  };

  const openEdit = (agent: any) => {
    setEditingId(agent.id);
    form.reset({
      name: agent.name,
      role: agent.role,
      roleDescription: agent.roleDescription,
      model: agent.model,
      provider: agent.provider,
      color: agent.color,
      avatar: agent.avatar,
      systemPrompt: agent.systemPrompt,
      apiKey: "" // Don't prefill API key for security, let them overwrite if needed
    });
    setIsDialogOpen(true);
  };

  const onSubmit = async (data: AgentFormData) => {
    try {
      if (editingId) {
        await updateMutation.mutateAsync({ 
          agentId: editingId, 
          data: { ...data, isActive: true } 
        });
      } else {
        await createMutation.mutateAsync({ data });
      }
      queryClient.invalidateQueries({ queryKey: ["/api/agents"] });
      setIsDialogOpen(false);
    } catch (e) {
      console.error(e);
    }
  };

  const handleDelete = async (id: string) => {
    if (confirm("Are you sure you want to delete this agent?")) {
      await deleteMutation.mutateAsync({ agentId: id });
      queryClient.invalidateQueries({ queryKey: ["/api/agents"] });
    }
  };

  return (
    <AppLayout>
      <div className="max-w-6xl mx-auto p-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-display font-bold text-white">Team Directory</h1>
            <p className="text-muted-foreground mt-1 font-mono text-sm">Manage your autonomous workforce.</p>
          </div>
          <button 
            onClick={openCreate}
            className="flex items-center gap-2 bg-primary hover:bg-primary/90 text-primary-foreground px-4 py-2.5 rounded-xl font-medium transition-all shadow-lg shadow-primary/20 hover:shadow-primary/40 hover:-translate-y-0.5 active:translate-y-0"
          >
            <Plus className="w-4 h-4" />
            Deploy Agent
          </button>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-64 glass-panel rounded-2xl animate-pulse" />
            ))}
          </div>
        ) : agents.length === 0 ? (
          <div className="text-center py-24 glass-panel rounded-2xl border-dashed border-2 border-border/50">
            <Cpu className="w-16 h-16 text-muted-foreground/30 mx-auto mb-4" />
            <h3 className="text-xl font-bold mb-2">No agents deployed</h3>
            <p className="text-muted-foreground mb-6 max-w-md mx-auto">Your roster is empty. Deploy your first AI agent to start building the team.</p>
            <button onClick={openCreate} className="text-primary hover:underline font-medium">Create Agent +</button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            <AnimatePresence>
              {agents.map((agent, i) => (
                <motion.div
                  key={agent.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ delay: i * 0.05 }}
                  className="glass-panel rounded-2xl p-6 relative group border-t-2"
                  style={{ borderTopColor: agent.color || 'var(--color-border)' }}
                >
                  <div className="absolute top-4 right-4 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button onClick={() => openEdit(agent)} className="p-2 bg-white/5 hover:bg-white/10 rounded-lg text-muted-foreground hover:text-white transition-colors">
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button onClick={() => handleDelete(agent.id)} className="p-2 bg-destructive/10 hover:bg-destructive/20 rounded-lg text-destructive transition-colors">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex items-start gap-4 mb-4">
                    <div className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl" style={{ backgroundColor: `${agent.color}15`, color: agent.color }}>
                      {agent.avatar || '🤖'}
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-white">{agent.name}</h3>
                      <div className="text-xs font-mono px-2 py-0.5 rounded bg-white/5 text-muted-foreground inline-block mt-1 border border-white/5">
                        {agent.role}
                      </div>
                    </div>
                  </div>
                  
                  <p className="text-sm text-muted-foreground mb-6 line-clamp-2 min-h-[2.5rem]">
                    {agent.roleDescription}
                  </p>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs p-2 rounded-lg bg-black/20 border border-white/5">
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Box className="w-3.5 h-3.5" /> Model
                      </div>
                      <span className="font-mono text-white/90">{agent.model}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs p-2 rounded-lg bg-black/20 border border-white/5">
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Shield className="w-3.5 h-3.5" /> Provider
                      </div>
                      <span className="text-white/90">{agent.provider}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs p-2 rounded-lg bg-black/20 border border-white/5">
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <KeyRound className="w-3.5 h-3.5" /> API Key
                      </div>
                      {agent.apiKeySet ? (
                        <span className="text-green-400 flex items-center gap-1"><Activity className="w-3 h-3" /> Configured</span>
                      ) : (
                        <span className="text-destructive">Missing</span>
                      )}
                    </div>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}

        {/* Create/Edit Dialog Overlay */}
        <AnimatePresence>
          {isDialogOpen && (
            <>
              <motion.div 
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50"
                onClick={() => setIsDialogOpen(false)}
              />
              <motion.div 
                initial={{ opacity: 0, scale: 0.95, y: 20 }} 
                animate={{ opacity: 1, scale: 1, y: 0 }} 
                exit={{ opacity: 0, scale: 0.95, y: 20 }}
                className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-2xl bg-card border border-border/50 rounded-2xl shadow-2xl z-50 max-h-[90vh] flex flex-col"
              >
                <div className="p-6 border-b border-border/50 flex justify-between items-center">
                  <h2 className="text-xl font-display font-bold">{editingId ? 'Edit Agent Configuration' : 'Deploy New Agent'}</h2>
                  <button onClick={() => setIsDialogOpen(false)} className="text-muted-foreground hover:text-white">✕</button>
                </div>
                
                <div className="p-6 overflow-y-auto">
                  <form id="agent-form" onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                    <div className="grid grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <label className="text-sm font-medium text-white/80">Agent Name</label>
                        <input {...form.register("name")} className="w-full bg-black/20 border border-border rounded-lg px-4 py-2.5 text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all" placeholder="e.g. Alice" />
                      </div>
                      <div className="space-y-2">
                        <label className="text-sm font-medium text-white/80">Role</label>
                        <input {...form.register("role")} className="w-full bg-black/20 border border-border rounded-lg px-4 py-2.5 text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all" placeholder="e.g. Lead Frontend Developer" />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="text-sm font-medium text-white/80">Role Description</label>
                      <input {...form.register("roleDescription")} className="w-full bg-black/20 border border-border rounded-lg px-4 py-2.5 text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all" placeholder="Short description of responsibilities..." />
                    </div>

                    <div className="grid grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <label className="text-sm font-medium text-white/80">Provider</label>
                        <select
                          {...form.register("provider")}
                          onChange={(e) => {
                            form.setValue("provider", e.target.value);
                            const defaults = PROVIDER_MODELS[e.target.value];
                            if (defaults && defaults.length > 0) {
                              form.setValue("model", defaults[0].id);
                            } else {
                              form.setValue("model", "");
                            }
                          }}
                          className="w-full bg-black/20 border border-border rounded-lg px-4 py-2.5 text-sm focus:border-primary outline-none appearance-none"
                        >
                          <option value="OpenAI">OpenAI</option>
                          <option value="Anthropic">Anthropic</option>
                          <option value="Google">Google</option>
                          <option value="Mistral">Mistral</option>
                          <option value="OpenRouter">OpenRouter</option>
                        </select>
                      </div>
                      <div className="space-y-2">
                        <label className="text-sm font-medium text-white/80">Model</label>
                        {PROVIDER_MODELS[provider] ? (
                          <select {...form.register("model")} className="w-full bg-black/20 border border-border rounded-lg px-4 py-2.5 text-sm focus:border-primary outline-none appearance-none">
                            {PROVIDER_MODELS[provider].map((m) => (
                              <option key={m.id} value={m.id}>{m.label}</option>
                            ))}
                          </select>
                        ) : (
                          <input
                            {...form.register("model")}
                            className="w-full bg-black/20 border border-border rounded-lg px-4 py-2.5 text-sm font-mono focus:border-primary outline-none"
                            placeholder="e.g. openai/gpt-4o, meta-llama/llama-3.1-70b-instruct"
                          />
                        )}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="text-sm font-medium text-white/80">API Key {editingId && <span className="text-muted-foreground font-normal">(Leave blank to keep current)</span>}</label>
                      <input type="password" {...form.register("apiKey")} className="w-full bg-black/20 border border-border rounded-lg px-4 py-2.5 text-sm font-mono focus:border-primary outline-none" placeholder="sk-..." />
                    </div>

                    <div className="grid grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <label className="text-sm font-medium text-white/80">Avatar (Emoji)</label>
                        <input {...form.register("avatar")} className="w-full bg-black/20 border border-border rounded-lg px-4 py-2.5 text-2xl text-center focus:border-primary outline-none" maxLength={2} />
                      </div>
                      <div className="space-y-2">
                        <label className="text-sm font-medium text-white/80">Theme Color</label>
                        <div className="flex gap-2">
                          <input type="color" {...form.register("color")} className="h-10 w-16 bg-transparent rounded cursor-pointer" />
                          <input type="text" {...form.register("color")} className="flex-1 bg-black/20 border border-border rounded-lg px-4 font-mono text-sm focus:border-primary outline-none" />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="text-sm font-medium text-white/80">System Prompt (Optional)</label>
                      <textarea {...form.register("systemPrompt")} className="w-full h-32 bg-black/20 border border-border rounded-lg px-4 py-2.5 text-sm font-mono focus:border-primary outline-none resize-none" placeholder="You are an expert..."></textarea>
                    </div>
                  </form>
                </div>

                <div className="p-6 border-t border-border/50 bg-black/20 flex justify-end gap-3 rounded-b-2xl">
                  <button onClick={() => setIsDialogOpen(false)} className="px-5 py-2.5 rounded-xl font-medium text-white/70 hover:bg-white/5 transition-colors">Cancel</button>
                  <button 
                    type="submit" 
                    form="agent-form"
                    disabled={createMutation.isPending || updateMutation.isPending}
                    className="bg-primary hover:bg-primary/90 text-primary-foreground px-6 py-2.5 rounded-xl font-medium shadow-lg shadow-primary/20 transition-all disabled:opacity-50"
                  >
                    {createMutation.isPending || updateMutation.isPending ? 'Deploying...' : 'Save Configuration'}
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
