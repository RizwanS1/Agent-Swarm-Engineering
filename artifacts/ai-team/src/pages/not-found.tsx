import { Link } from "wouter";
import { Terminal } from "lucide-react";
import { AppLayout } from "@/components/layout";

export default function NotFound() {
  return (
    <AppLayout>
      <div className="flex flex-col items-center justify-center min-h-[80vh] text-center px-4">
        <Terminal className="w-24 h-24 text-muted-foreground/30 mb-8" />
        <h1 className="text-6xl font-display font-bold text-white mb-4">404</h1>
        <p className="text-xl font-mono text-primary mb-8">ERR_PATH_NOT_FOUND</p>
        <p className="text-muted-foreground mb-8 max-w-md">
          The requested system route does not exist or has been deprecated. 
          Return to the main dashboard to resume operations.
        </p>
        <Link 
          href="/" 
          className="bg-primary/10 text-primary border border-primary/20 hover:bg-primary hover:text-primary-foreground px-6 py-3 rounded-xl font-medium transition-all"
        >
          Return to Dashboard
        </Link>
      </div>
    </AppLayout>
  );
}
